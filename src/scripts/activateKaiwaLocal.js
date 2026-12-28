import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import mongoose from "mongoose";
import Question from "../models/KaiwaQuestion.js";
import { readBank, validateRewrite } from "./validateKaiwaRewrite.js";

const sha = data => createHash("sha256").update(data).digest("hex");
const label = process.argv[2];
assert(/^[\w-]+$/.test(label ?? ""), "Pass the local backup label");
const dir = "backups/kaiwa/" + label;
const manifest = JSON.parse(await readFile(dir + "/manifest.json", "utf8"));
assert.equal(manifest.target, sha("127.0.0.1:27017/nihongo_vocab"));
assert.equal(manifest.files.kaiwaquestions.sha256, sha(await readFile(dir + "/kaiwaquestions.jsonl")));
const rows = await readBank("minna-v2-rewrite.json");
const checks = await validateRewrite(rows, await readBank("minna-v2.json"));
assert.deepEqual(checks.warnings, []);

try {
  // No dotenv, URI argument or replica-set discovery. Never follow a remote primary.
  await mongoose.connect("mongodb://127.0.0.1:27017/nihongo_vocab", {
    directConnection: true, serverSelectionTimeoutMS: 4000, autoCreate: false, autoIndex: false,
  });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert(!hello.setName && hello.msg !== "isdbgrid", "Local standalone MongoDB required");
  const docs = rows.map(row => {
    const id = sha(["minna_1", "minna", 3, row.lesson, row.order].join("/")).slice(0, 24);
    return new Question({ ...row, _id: id, version: 3, isActive: true }).toObject();
  });
  const scope = { textbook: "minna_1", lesson: { $gte: 1, $lte: 25 } };
  const ids = docs.map(d => d._id);
  const existing = await Question.find({ _id: { $in: ids } }).lean();
  for (const row of existing) {
    const doc = docs.find(d => d._id.equals(row._id));
    for (const k of Object.keys(doc)) {
      if (k !== "isActive") assert.deepEqual(row[k], doc[k], "Existing rewrite differs at " + k);
    }
  }
  const others = await Question.find({ ...scope, _id: { $nin: ids }, source: { $ne: "custom" }, isActive: true }).lean();
  if (others.length) {
    const snapshot = await readFile(dir + "/kaiwaquestions.jsonl", "utf8");
    assert(others.every(q => snapshot.includes(String(q._id))), "Back up first");
  }
  const now = new Date();
  const result = await Question.collection.bulkWrite(docs.map(({ isActive, ...doc }) => ({
    updateOne: {
      filter: { _id: doc._id, source: "minna", version: 3 },
      update: { $setOnInsert: { ...doc, createdAt: now, updatedAt: now, __v: 0 }, $set: { isActive } },
      upsert: true,
    },
  })));
  const retired = await Question.updateMany({ _id: { $in: others.map(q => q._id) },
    source: { $ne: "custom" }, isActive: true }, { $set: { isActive: false } });
  const active = await Question.countDocuments({ _id: { $in: ids }, isActive: true });
  assert.equal(active, 125);
  console.log({ inserted: result.upsertedCount, modified: result.modifiedCount, active, retired: retired.modifiedCount });
} finally {
  await mongoose.disconnect();
}
