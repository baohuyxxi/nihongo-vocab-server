import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import mongoose from "mongoose";
import Question from "../src/models/KaiwaQuestion.js";
import { flags, readBank, validateRewrite } from "../src/scripts/validateKaiwaRewrite.js";

const rows = await readBank("minna-v2-rewrite.json");
const old = await readBank("minna-v2.json");
test("Minna rewrite matches V2 schema and has no unreviewed flags", async () => {
  assert.deepEqual(await validateRewrite(rows, old), {
    questions: 125, answers: 265, followUps: 47, linked: 35, warnings: [],
  });
});

test("Content checks catch yes/no, repeated answers, echoes and invalid links", async () => {
  const row = structuredClone(rows[0]);
  const [a, b] = row.suggestedAnswers;
  row.question = { jp: "テレビを見ますか？", reading: "てれびをみますか？" };
  a.jp = "はい。";
  b.jp = "いいえ。";
  assert(flags(row).includes("yes/no only"));
  a.reading = "てれびをみます。";
  b.reading = "うちでてれびをみます。";
  assert(flags(row).includes("echo a"));
  assert(flags(row).includes("similar ab"));
  const broken = structuredClone(rows.find(r => r.followUps.length));
  broken.followUps[0].relatedAnswers = ["unknown"];
  await assert.rejects(new Question(broken).validate(), /Unknown answer/);
});

// Intentionally local-only. The existing production importer activates its input.
test("Two inserts of inactive drafts leave old and custom questions intact",
  { skip: process.env.KAIWA_TEST_LOCAL_MONGO !== "1" }, async t => {
    await validateRewrite(rows, old);
    const name = "kaiwa_rewrite_test_" + randomUUID().replaceAll("-", "");
    await mongoose.connect("mongodb://127.0.0.1:27017/" + name, { serverSelectionTimeoutMS: 5000 });
    t.after(async () => {
      try {
        assert.equal(mongoose.connection.name, name);
        await mongoose.connection.dropDatabase();
      } finally { await mongoose.disconnect(); }
    });
    await Question.init();
    await Question.insertMany([...old, { textbook: "minna_1", lesson: 1, order: 1,
      source: "custom", question: { jp: "お元気ですか？" } }]);
    const before = await Question.find().sort({ _id: 1 }).lean();
    const drafts = rows.map(row => {
      const seed = ["draft-rewrite", row.textbook, row.source, row.version, row.lesson, row.order].join("/");
      const _id = createHash("sha256").update(seed).digest("hex").slice(0, 24);
      return new Question({ ...row, _id }).toObject();
    });
    async function insertDrafts() {
      return Question.collection.bulkWrite(drafts.map(doc => ({ updateOne: {
        filter: { _id: doc._id, source: "minna", isActive: false },
        update: { $setOnInsert: doc }, upsert: true,
      } })));
    }
    assert.equal((await insertDrafts()).upsertedCount, 125);
    const second = await insertDrafts();
    assert.equal(second.upsertedCount, 0);
    assert.equal(second.modifiedCount, 0);
    assert.equal(second.matchedCount, 125);
    assert.equal(await Question.countDocuments(), 251);
    assert.equal(await Question.countDocuments({ source: "minna", isActive: true }), 0);
    const originals = await Question.find({ _id: { $in: before.map(d => d._id) } }).sort({ _id: 1 }).lean();
    assert.deepEqual(originals, before);
    const inserted = await Question.find({ _id: { $in: drafts.map(d => d._id) } }).sort({ lesson: 1, order: 1 }).lean();
    assert.deepEqual(inserted, drafts);
  });
