import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import router from "../src/routes/vocab.routes.js";
import Vocabulary from "../src/models/Vocabulary.js";
import History from "../src/models/ReviewHistory.js";
import Cache from "../src/models/QuizDistractorCache.js";
import { location, normalizeSelections, reviewScope } from "../src/services/vocab/scope.js";
import { buildQuizChoice } from "../src/services/vocab/quiz.service.js";
import { planVocabulary, changeOperations } from "../src/scripts/vocabularyPlan.js";
import { parseArgs } from "../src/scripts/migrateVocabularyCurriculum.js";

const yasashi = { source: "yasashi", chapter: 1, lesson: 1 };
const minna = { source: "minna", lesson: 1 };

test("Yasashi has 26 positions and rejects chapter 9 lesson 3", () => {
    let total = 0;
    for (let chapter = 1; chapter <= 9; chapter++) {
        for (let lesson = 1; lesson <= 3; lesson++) {
            const check = () => location({ ...yasashi, chapter, lesson });
            if (chapter === 9 && lesson === 3) assert.throws(check);
            else { check(); total++; }
        }
    }
    assert.equal(total, 26);
    for (const bad of [{ chapter: 0 }, { chapter: 10 }, { lesson: 4 }, { unit: 2 }, { source: "other" }]) {
        assert.throws(() => location({ ...yasashi, ...bad }));
    }
});

test("stable selection keys and strict filters", () => {
    assert.deepEqual(normalizeSelections([minna, yasashi, minna]), normalizeSelections([yasashi, minna]));
    assert.throws(() => normalizeSelections([]));
    assert.throws(() => reviewScope({ yasashiLessons: "9-3" }, [], [], [], [], []));
});

test("dry-run plan preserves topics, timestamps and the interleaved order", () => {
    assert.equal(parseArgs([]).mode, "dry-run");
    assert.equal(parseArgs(["--dry-run"]).mode, "dry-run");
    assert.throws(() => parseArgs(["--apply"]));
    const rows = [
        { _id: "a", lesson: 1 },
        { _id: "b", unit: 11, topic: "t", n3Topic: "n", n3Order: 754 },
        { _id: "c", unit: 10, n3Order: 784 },
        { _id: "d", topic: "t" },
    ];
    const original = structuredClone(rows);
    const { changes, unknown } = planVocabulary(rows);
    assert.deepEqual(rows, original);
    assert.deepEqual(unknown, ["d"]);
    assert.deepEqual(changes.map(x => x.patch), [
        { source: "minna" }, { source: "mimi_kara", lesson: 11, section: "n", order: 754 }, { source: "mimi_kara", lesson: 10, order: 784 },
    ]);
    const applied = rows.map(v => ({ ...v, ...changes.find(r => r._id === v._id)?.patch }));
    assert.equal(planVocabulary(applied).changes.length, 0);
    for (const op of changeOperations(rows, changes, true)) {
        const row = applied.find(r => r._id === op.updateOne.filter._id);
        assert.deepEqual(row, op.updateOne.filter);
        for (const key of Object.keys(op.updateOne.update.$unset)) delete row[key];
    }
    assert.deepEqual(applied, rows);
    assert.equal(planVocabulary([{ lesson: 1, unit: 1 }, { lesson: 1, source: "custom" },
        { unit: 1, n3Order: 1, order: 2 }]).conflicts.length, 3);
});

test("Vocabulary HTTP integration on isolated localhost", {
    skip: process.env.VOCAB_TEST_LOCAL_MONGO !== "1",
}, async t => {
    const name = "vocab_test_" + randomUUID().replaceAll("-", "");
    await mongoose.connect("mongodb://127.0.0.1:27017/" + name, {
        serverSelectionTimeoutMS: 4000, directConnection: true,
    });
    const app = express();
    app.use(express.json());
    app.use("/api/vocab", router);
    const server = app.listen(0, "127.0.0.1");
    t.after(async () => {
        server.close();
        try {
            if (mongoose.connection.name === name) await mongoose.connection.dropDatabase();
        } finally {
            await mongoose.disconnect();
        }
    });
    await Promise.all([Cache.init(), History.init(), Vocabulary.init()]);
    async function api(url, body, status = 200, method = body ? "POST" : "GET") {
        const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/vocab" + url, {
            method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
        });
        const data = await res.json();
        assert.equal(res.status, status, url + " " + JSON.stringify(data).slice(0, 160));
        return data;
    }
    const word = { meaning: "simple", hiragana: "たべます", partOfSpeech: "noun" };
    const chapterWords = ["あか", "あお", "しろ", "くろ", "みどり"].map((hiragana, i) =>
        ({ ...word, ...yasashi, hiragana, meaning: "color" + i, order: i + 1 }));
    await Vocabulary.insertMany([
        { ...word, ...minna }, { ...word, ...minna }, { ...word, lesson: 1 },
        { ...word, source: "mimi_kara", lesson: 2, order: 5, topic: "group" }, { ...word, source: "mimi_kara", lesson: 1, order: 2 },
        { ...word, source: "mimi_kara", lesson: 2, order: 3 },
        { ...word, source: "custom", topic: "group" }, { ...word, topic: "group" },
        { ...word, ...yasashi, chapter: 2, order: 1 }, { ...word, ...minna, lesson: 2, partOfSpeech: "verb_g_1" },
    ]);

    await t.test("bulk create idempotent for Yasashi only, validates before insert", async () => {
        const batch = await api("/bulk/create", chapterWords);
        assert.deepEqual((await api("/bulk/create", chapterWords)).data, batch.data);
        await api("/bulk/create", [{ ...chapterWords[0], meaning: "changed" }], 400);
        await api("/bulk/create", [{ ...word, ...yasashi, chapter: 9, lesson: 3 }], 400);
        await api("/bulk/create", [{ ...word, ...yasashi, order: 1.5 }], 400);
        assert.equal(await Vocabulary.countDocuments(yasashi), 5);
        const a = await api("/bulk/create", [{ ...word, lesson: 5 }]);
        const b = await api("/bulk/create", [{ ...word, lesson: 5 }]);
        assert.notEqual(a.data[0]._id, b.data[0]._id);
    });

    await t.test("CRUD and partial bulk edits validate the resulting chapter and lesson", async () => {
        const doc = (await api("/", { ...word, ...yasashi, lesson: 3 })).data;
        await api("/" + doc._id, { chapter: 9 }, 400, "PUT");
        await api("/bulk/save", [{ _id: doc._id, chapter: 9 }], 400, "PUT");
        await api("/bulk/save", [{ _id: doc._id, chapter: 9, lesson: 2, order: 7 }], 200, "PUT");
        assert.equal((await api("/" + doc._id, { order: 8 }, 200, "PUT")).data.order, 8);
        await api("/" + doc._id, undefined, 200, "DELETE");
        assert.equal(await Vocabulary.exists({ _id: doc._id }), null);
    });

    await t.test("curriculum, legacy, topic isolation, sort fallback and stats", async () => {
        assert.equal((await api("/lesson/1")).total, 2);
        assert.equal((await api("/curriculum?source=minna&lesson=1")).total, 2);
        assert.equal((await api("/curriculum?source=yasashi")).total, 6);
        assert.equal((await api("/curriculum?source=yasashi&chapter=1&lesson=1")).total, 5);
        await api("/curriculum?source=yasashi&chapter=9&lesson=3", undefined, 400);
        const unit = await api("/curriculum?source=mimi_kara&unit=2");
        assert.deepEqual(unit.data.map(x => x.order ?? x.n3Order), [3, 5]);
        assert.equal((await api("/unit?unit=1")).total, 1);
        assert.equal((await api("/curriculum?source=custom&topic=group")).total, 1);
        const stats = await api("/curriculum/stats");
        assert.equal(stats.data.reduce((n, g) => n + g.count, 0), await Vocabulary.countDocuments());
        assert.equal(stats.data.find(g => g.source === "yasashi" && g.chapter === 1).count, 5);
    });

    await t.test("GET and POST canonical config, POS intersection, resume", async () => {
        const a = await api("/review-session?yasashiLessons=2-1,1-1,1-1&limit=1&partsOfSpeech=noun");
        const b = await api("/review-session", {
            selections: [yasashi, { ...yasashi, chapter: 2 }], limit: 1, partsOfSpeech: ["noun"],
        });
        const key = async id => (await History.findById(id)).configKey;
        assert.equal(await key(a.reviewId), await key(b.reviewId));
        assert.equal(a.progress.total, 6);
        const resume = await api("/review-session?reviewId=" + a.reviewId + "&lessons=1");
        assert.equal(resume.progress.reviewedVocabs, 2);
        assert.notEqual(resume.data.cards[0].id, a.data.cards[0].id);
        const mixed = await api("/review-session", {
            selections: [minna, { source: "mimi_kara", unit: 2 }, yasashi, { source: "minna", lesson: 2 }],
            partsOfSpeech: ["noun"],
        });
        assert.equal(mixed.progress.total, 9);
        assert.notEqual(await key(mixed.reviewId), await key(a.reviewId));
        await api("/review-session?yasashiLessons=9-3", undefined, 400);
        await api("/review-session", { selections: [] }, 400);
    });

    await t.test("old config resumes and completes without including Yasashi", async () => {
        const old = await History.create({
            configKey: JSON.stringify({ lessons: [1], directions: ["jp_vi"], mode: "flashcard" }),
        });
        const res = await api("/review-session?reviewId=" + old._id);
        assert.equal(res.data.total, 2);
        assert.equal(res.progress.completed, true);
        assert.equal((await api("/review-session?reviewId=" + old._id)).data.total, 0);
    });

    await t.test("quiz limit=1 uses the entire chapter lesson, filters old cache and deleted IDs", async () => {
        const quiz = await api("/review-session?yasashiLessons=1-1&limit=1&mode=quiz");
        assert.equal(quiz.data.total, 1);
        const q = quiz.data.questions[0];
        assert.equal(q.choices.length, 4);
        assert.ok(q.choices.every(x => x.startsWith("color")));
        const correct = await Vocabulary.findById(q.id).lean();
        const allowed = (await Vocabulary.find(yasashi)).map(v => v._id);
        const outside = await Vocabulary.findOne({ lesson: 5 });
        const cached = await Cache.findOne({ vocabId: q.id, direction: "jp_vi" });
        assert.equal(cached.version, 3);
        assert.equal(cached.candidates.length, 4);
        const missing = new mongoose.Types.ObjectId();
        cached.candidates = [outside._id, missing, outside._id].map(vocabId =>
            ({ vocabId, answer: "simple", source: "database" }));
        await cached.save();
        const rebuilt = await buildQuizChoice([correct], ["jp_vi"], [...allowed, missing]);
        assert.equal(rebuilt.total, 1);
        const refreshed = await Cache.findById(cached._id);
        assert.equal(refreshed.candidates.length, 4);
        assert.ok(refreshed.candidates.every(c => allowed.some(id => id.equals(c.vocabId))));
        assert.ok(rebuilt.questions[0].choices.every(x => x.startsWith("color")));
        assert.equal((await buildQuizChoice([correct], ["jp_vi"], [correct._id])).total, 0);
    });

    await t.test("generated Kana still works with no database alternative, including cache hit", async () => {
        const correct = await Vocabulary.findOne({ lesson: 5 }).lean();
        for (let i = 0; i < 2; i++) {
            const quiz = await buildQuizChoice([correct], ["vi_jp"], [correct._id]);
            assert.equal(new Set(quiz.questions[0].choices).size, 4);
        }
        const cache = await Cache.findOne({ vocabId: correct._id });
        assert.ok(cache.candidates.every(x => x.source === "generated"));
    });

    await t.test("legacy GET keeps union for questions but does not widen distractors by POS", async () => {
        const words = ["いち", "に", "さん", "よん"].map((hiragana, i) => ({
            ...minna, lesson: 40, hiragana, meaning: "within" + i, partOfSpeech: "noun",
        }));
        await Vocabulary.insertMany(words);
        const result = await api("/review-session?lessons=40&partsOfSpeech=verb_g_1&mode=quiz");
        assert.equal(result.progress.total, 5);
        assert.equal(result.data.total, 5);
        for (const q of result.data.questions) {
            assert.ok(q.choices.filter(x => x !== q.correct).every(x => x.startsWith("within")));
        }
    });

    await t.test("Mimi partial migration prefers order, keeps both topic keys and exact timestamps on rollback", async () => {
        const { insertedId } = await Vocabulary.collection.insertOne({ ...word, unit: 11, n3Order: 754, topic: "g", n3Topic: "other" });
        const doc = { _id: insertedId };
        const collection = Vocabulary.collection;
        const original = await collection.findOne({ _id: doc._id });
        const rows = [{ _id: doc._id, unit: 11, n3Order: 754, topic: "g", n3Topic: "other" }];
        const { changes } = planVocabulary(rows);
        const rollbackOps = changeOperations(rows, changes, true);
        // Simulate the post-migration state on this isolated fixture only.
        await collection.updateOne({ _id: doc._id }, { $set: changes[0].patch });
        const projected = (await api("/unit?unit=11&n3Topic=other")).data[0];
        const current = (await api("/curriculum?source=mimi_kara&lesson=11")).data[0];
        assert.equal(current.section, "other");
        assert.equal(current.order, 754);
        for (const key of ["unit", "n3Topic", "n3Order"]) assert.ok(!(key in current));
        assert.equal(projected.n3Order, 754);
        assert.equal(projected.lesson, undefined);
        assert.equal(projected.topic, "g");
        assert.equal(projected.n3Topic, "other");
        assert.equal((await collection.bulkWrite(rollbackOps)).modifiedCount, 1);
        assert.deepEqual(await collection.findOne({ _id: doc._id }), original);
        assert.equal((await collection.bulkWrite(rollbackOps)).modifiedCount, 0);
    });

    await t.test("legacy CRUD, bulk, sections and resume", async () => {
        const old = { ...word, unit: 8, n3Order: 34, n3Topic: "food" };
        for (const conflict of [{ lesson: 2 }, { section: "x" }, { order: 33 }, { source: "minna" }]) {
            await api("/", { ...old, ...conflict }, 400);
        }
        const doc = (await api("/", old)).data;
        await api("/bulk/save", [{ _id: doc._id, partOfSpeech: "invalid" }], 400, "PUT");
        await api("/unit?unit=8&lesson=9", undefined, 400);
        await api("/review-session?sections=fruit&n3Topics=food", undefined, 400);
        assert.equal(doc.unit, 8);
        assert.equal(doc.lesson, undefined);
        const batch = await api("/bulk/create", [{ ...old, n3Order: 35 }]);
        assert.equal(batch.data[0].n3Order, 35);
        await api("/" + doc._id, { n3Topic: "fruit" }, 200, "PUT");
        await api("/bulk/save", [{ _id: doc._id, unit: 7, n3Order: 8 }], 200, "PUT");
        await api("/bulk/save", [{ _id: doc._id, unit: 7, lesson: 8 }], 400, "PUT");
        const raw = await Vocabulary.collection.findOne({ _id: new mongoose.Types.ObjectId(doc._id) });
        assert.deepEqual([raw.source, raw.lesson, raw.section, raw.order], ["mimi_kara", 7, "fruit", 8]);
        for (const k of ["unit", "n3Topic", "n3Order"]) assert.ok(!(k in raw));
        const modern = await api("/curriculum?source=mimi_kara&lesson=7&section=fruit");
        assert.equal(modern.data[0].lesson, 7);
        assert.equal(modern.data[0].unit, undefined);
        const history = await History.create({ configKey: JSON.stringify({
            units: [8], n3Topics: ["fruit"], directions: ["jp_vi"], mode: "flashcard",
        }) });
        const resumed = await api("/review-session?reviewId=" + history._id);
        assert.equal(resumed.reviewId, String(history._id));
        assert.equal(resumed.progress.total, 2);
        for (const position of [{ lesson: 7 }, { unit: 7 }]) {
            const result = await api("/review-session", { selections: [{ source: "mimi_kara", ...position }] });
            assert.equal(result.progress.total, 1);
        }
        assert.equal((await api("/review-session?units=7,8")).progress.total, 2);
    });

    await t.test("Yasashi no order retry and stable config for shuffled POST selections", async () => {
        const row = { ...word, ...yasashi, chapter: 3 };
        const a = await api("/bulk/create", [row, row]);
        const b = await api("/bulk/create", [row]);
        assert.equal(a.data[0]._id, a.data[1]._id);
        assert.equal(a.data[0]._id, b.data[0]._id);
        const first = await api("/review-session", { selections: [minna, yasashi, minna] });
        const second = await api("/review-session", { selections: [yasashi, minna] });
        assert.equal((await History.findById(first.reviewId)).configKey, (await History.findById(second.reviewId)).configKey);
        const typing = await api("/review-session", { selections: [yasashi], mode: "typing", directions: ["vi_jp"] });
        assert.equal(typing.data.questions.length, 5);
    });
});
