import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import mongoose from "mongoose";
import registerRoutes from "../src/routes/index.js";
import Kanji from "../src/models/Kanji.js";
import Word from "../src/models/KanjiVocabulary.js";
import Entry from "../src/models/KanjiCurriculumEntry.js";
import History from "../src/models/KanjiReviewHistory.js";
import { plan, readLessons } from "../src/scripts/importYasashiKanji.js";
import { YASASHI as curriculum } from "../src/services/yasashiKanji.service.js";
import { parseReviewScope } from "../src/services/kanjiReview.service.js";

const selections = [{ chapter: 1, lesson: 3 }, { chapter: 2, lesson: 1 }];
const scope = { curriculum, selections, mode: "writing", contentType: "kanji",
  directions: ["combined"], limit: null, clientId: randomUUID() };

test("Writing validates scope without coercing malformed inputs", () => {
  const id = new mongoose.Types.ObjectId().toString();
  const input = { ...scope, kanjiIds: [id, id] };
  assert.deepEqual(parseReviewScope(input).kanjiIds, [id]);
  for (const invalid of [{ limit: true }, { limit: 0 }, { limit: 1.2 }, { limit: "2" },
    { kanjiIds: [[id]] }, { directions: ["meaning", "reading"] }, { directions: ["kanji"] },
    { contentType: "both" }, { curriculum: "sou-matome-n3-kanji", week: 1, day: 1 }]) {
    assert.throws(() => parseReviewScope({ ...input, ...invalid }), { status: 400 });
  }
});

test("Writing HTTP on isolated local MongoDB", {
  skip: process.env.KANJI_WRITING_LOCAL !== "1",
}, async t => {
  const db = "writing_test_" + randomUUID().replaceAll("-", "");
  await mongoose.connect("mongodb://127.0.0.1:27017/" + db, { serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    try {
      assert.equal(mongoose.connection.name, db);
      await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  // Materialize the import plan only in this empty database, also on standalone MongoDB.
  const models = [Kanji, Word, Entry];
  await Promise.all([...models, History].map(m => m.init()));
  const { changes } = await plan(selections.flatMap(pair => readLessons(pair)));
  for (const [index, model] of models.entries()) {
    const docs = [...changes].filter(([, c]) => c.index === index && c.insert).map(([doc]) => doc);
    await model.insertMany(docs);
  }
  const indexes = await History.listIndexes();
  assert(indexes.some(i => i.unique && i.key.sessionKey));
  assert(indexes.some(i => i.key.expiresAt && i.expireAfterSeconds === 0));

  const app = express();
  app.use(express.json());
  registerRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  async function request(path, body) {
    const r = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path,
      body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
    const json = await r.json();
    assert.equal(json.success, r.ok);
    return { status: r.status, json };
  }
  const path = "kanji/review-session";
  async function call(body, status = 200, url = path) {
    const r = await request(url, body);
    assert.equal(r.status, status, r.json.message);
    return r.json;
  }
  const save = (body, status) => call(body, status, path + "/complete");
  const overview = await call(undefined, 200, "kanji-curriculum?curriculum=" + curriculum);
  assert(overview.data.length >= 2);
  const entries = (await call(undefined, 200, "kanji-curriculum/entries?curriculum=" + curriculum +
    "&selections=" + encodeURIComponent(JSON.stringify(selections)))).data;
  const ids = ["洗", "泊"].map(char => entries.find(e => e.kanjiId.kanji === char).kanjiId._id);
  const body = { ...scope, kanjiIds: ids };
  await t.test("direction, full configuration, limit, eligibility and invalid IDs", async () => {
    for (const direction of ["reading", "meaning", "combined"]) {
      const limited = await call({ ...body, directions: [direction], limit: 1 });
      assert.equal(limited.limit, 1);
      assert.deepEqual(limited.kanjiIds, [...ids].sort());
      assert.equal(limited.data.questions.length, 1);
      const q = limited.data.questions[0];
      assert.equal(q.direction, direction);
      assert(ids.includes(q.id));
      for (const k of ["meanings", "hanViet", "on", "kun", "examples"]) assert(Array.isArray(q[k]));
      assert(q.examples.length && q.examples.every(e => e.word && e.hiragana && e.meaning));
      assert.deepEqual((await call({ reviewId: limited.reviewId })).data, limited.data);
    }
    const before = await History.countDocuments();
    await call({ ...body, clientId: "-".repeat(36) }, 400);
    await call({ ...body, selections: [selections[0]] }, 400);
    await call({ ...body, reviewId: "" }, 400);
    await call({ reviewId: "bad" }, 400);
    const missing = { reviewId: new mongoose.Types.ObjectId().toString() };
    await call(missing, 404);
    await save(missing, 404);
    assert.equal(await History.countDocuments(), before);
  });
  await t.test("concurrent start, retry, concurrent save, reload and completion", async () => {
    const [a, b] = await Promise.all([call(body), call({ ...body, selections: [...selections].reverse(),
      kanjiIds: [ids[1], ids[0], ids[1]] })]);
    assert.deepEqual(a, b);
    const { reviewId, data, progress } = a;
    assert.equal(a.curriculum, curriculum);
    assert.equal(a.mode, "writing");
    assert.equal(a.contentType, "kanji");
    assert.deepEqual(a.selections, selections);
    assert.deepEqual(a.directions, body.directions);
    assert.equal(a.limit, null);
    assert.equal(data.mode, "writing");
    assert.equal(data.revision, 0);
    assert.deepEqual(data.results, []);
    assert.deepEqual(progress, { total: 2, selectedVocabs: 2, reviewedVocabs: 0, remaining: 2, completed: false });
    assert(Math.abs(Date.parse(a.expiresAt) - Date.now() - 604800000) < 30000);
    assert.notEqual((await call({ ...body, clientId: randomUUID() })).reviewId, reviewId);
    const [first, second] = data.questions;
    const good = { reviewId, itemId: first.id, revision: 0, seconds: 12, grade: "good",
      order: true, direction: true, shape: true };
    await save({ ...good, itemId: second.id }, 409);
    for (const invalid of [{ revision: null }, { seconds: -1 }, { grade: "failed" },
      { order: "true" }, { shape: false }, { direction: false }, { itemId: null }]) {
      await save({ ...good, ...invalid }, 400);
    }
    const failed = { ...good, grade: "failed", order: false, points: [1], image: "canvas", svg: "<svg/>" };
    const race = await Promise.all([request(path + "/complete", failed), request(path + "/complete", failed)]);
    assert.deepEqual(race.map(r => r.status).sort(), [200, 409]);
    const afterFail = await History.findById(reviewId).lean();
    assert.equal(afterFail.revision, 1);
    assert.deepEqual(afterFail.results, [{
      kanjiId: first.id, grade: "failed", order: false, direction: true, shape: true,
      seconds: 12, attempts: 1, completions: 0, needsPractice: true,
    }]);
    assert.doesNotMatch(JSON.stringify(afterFail), /points|image|canvas|svg/i);
    await save(good, 409);
    const retry = await save({ ...good, revision: 1, grade: "improve", direction: false });
    assert.equal(retry.data.completed, false);
    const reload = await call({ reviewId });
    assert.deepEqual(reload.data.questions, data.questions);
    assert.equal(reload.data.revision, 2);
    assert.equal(reload.data.results[0].attempts, 2);
    assert.equal((await call(body)).reviewId, reviewId);
    const passed = await save({ ...good, revision: 2 });
    assert.deepEqual(passed.data, { reviewId, revision: 3, completed: true, result: {
      kanjiId: first.id, grade: "good", order: true, direction: true, shape: true,
      seconds: 36, attempts: 3, completions: 1, needsPractice: false } });
    assert.deepEqual((await call({ reviewId })).data.questions, [second]);
    const last = { ...good, revision: 3, itemId: second.id, grade: "ungraded",
      order: false, direction: false, shape: false };
    const skipped = await save(last);
    assert.equal(skipped.data.result.attempts, 0);
    assert.equal(skipped.data.result.completions, 0);
    assert.equal(skipped.data.result.needsPractice, true);
    assert.equal(skipped.data.completed, true);
    await save(last, 409);
    const finished = await call({ reviewId });
    assert.equal(finished.progress.completed, true);
    assert.equal(finished.progress.reviewedVocabs, 2);
    assert.deepEqual(finished.data.questions, []);
    assert.deepEqual(finished.data.results, [passed.data.result, skipped.data.result]);
    const stored = await History.findById(reviewId).lean();
    assert.equal(stored.status, "completed");
    assert.doesNotMatch(JSON.stringify(stored), /points|image|canvas|svg/i);
    assert.notEqual((await call(body)).reviewId, reviewId);
  });
  await t.test("expired session cannot resume or save and releases its key", async () => {
    const { reviewId } = await call(body);
    await History.updateOne({ _id: reviewId }, { $set: { expiresAt: new Date(Date.now() - 1) } });
    await call({ reviewId }, 410);
    await save({ reviewId }, 410);
    const replacement = await call(body);
    assert.notEqual(replacement.reviewId, reviewId);
    assert.equal(replacement.data.revision, 0);
  });
  await t.test("Yasashi vocabulary sessions still resume", async () => {
    for (const mode of ["flashcard", "quiz", "typing"]) {
      const r = await call({ curriculum, selections, mode, directions: ["jp_vi"], limit: 1, contentType: "vocabulary" });
      const item = (r.data.cards ?? r.data.questions)[0];
      await save({ reviewId: r.reviewId, itemId: item.itemId, itemType: item.itemType, direction: item.direction });
      assert.equal((await call({ reviewId: r.reviewId })).progress.completed, true);
    }
  });
  await t.test("Sou week/day scope stays separate from Writing", async () => {
    // A local legacy entry referencing real words, not a restored Sou database.
    const words = await Word.find().limit(8).lean();
    const legacy = await Entry.create({ week: 1, day: 1, order: 1, vocabularyIds: words.map(w => w._id) });
    for (const mode of ["flashcard", "quiz", "typing"]) {
      const config = { week: 1, day: 1, mode, contentType: "vocabulary", limit: 1, directions: ["jp_vi"] };
      const { reviewId, data } = await call(config);
      const item = (data.cards ?? data.questions)[0];
      await save({ reviewId, itemId: item.itemId, itemType: item.itemType });
      const resumed = await call({ ...config, reviewId });
      assert.equal(resumed.progress.reviewedVocabs, 1);
      const row = await History.findById(reviewId).lean();
      assert.equal(row.curriculum, "sou-matome-n3-kanji");
      for (const key of ["kanjiIds", "results", "revision"]) assert(!Object.hasOwn(row, key));
    }
    assert.deepEqual((await Entry.findById(legacy._id).lean()).vocabularyIds, legacy.toObject().vocabularyIds);
  });
});
