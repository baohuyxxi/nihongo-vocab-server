import { createHash } from "node:crypto";
import { mkdir, open, readFile, writeFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { BSON } from "mongodb";
import mongoose from "mongoose";
import Question from "../models/KaiwaQuestion.js";
import Dialogue from "../models/KaiwaDialogue.js";
import Session from "../models/KaiwaPracticeSession.js";

const hash = data => createHash("sha256").update(data).digest("hex");
const models = [Question, Dialogue, Session];
const check = (ok, reason) => {
  if (!ok) throw Object.assign(new Error(reason), { safe: true });
};

async function validate(rows) {
  const seen = new Set();
  check(rows.length === 125, "Expected 125 rows");
  for (const [i, row] of rows.entries()) {
    const error = "Invalid content at row " + (i + 1);
    check(row.lesson === Math.floor(i / 5) + 1 && row.order === i % 5 + 1 &&
      row.textbook === "minna_1" && row.source === "minna" && row.version === 2 &&
      row.isActive === false && !row.dialogueId && !row.sourceLineId && !row._id, error);
    await new Question(row).validate();
    const key = t => t.reading.normalize("NFKC").replace(/[\s、。?!]/gu, "");
    check(!seen.has(key(row.question)), "Repeated question at row " + (i + 1));
    seen.add(key(row.question));
    check(new Set(row.suggestedAnswers.map(key)).size === row.suggestedAnswers.length, error);
    for (const t of [row.question, ...row.suggestedAnswers, ...row.followUps]) {
      check(/^[ぁ-ゖー、。？！・]+$/u.test(t.reading) && /[ぁ-ゖ]/u.test(t.reading) &&
        /[a-zA-ZÀ-ỹ]/u.test(t.vi) && /[ぁ-ゖァ-ヶ一-龯]/u.test(t.jp), error);
    }
  }
}

async function checksum(path) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest("hex");
}

async function backup(folder, target) {
  await mkdir("backups/kaiwa", { recursive: true });
  await mkdir(folder);
  const files = {};
  for (const model of models) {
    const name = model.collection.name;
    const path = folder + "/" + name + ".jsonl";
    const file = await open(path, "wx");
    let count = 0;
    try {
      for await (const doc of model.collection.find({}, { promoteValues: false })) {
        await file.writeFile(BSON.EJSON.stringify(doc, { relaxed: false }) + "\n");
        count++;
      }
    } finally {
      await file.close();
    }
    files[name] = { count, sha256: await checksum(path) };
  }
  await writeFile(folder + "/manifest.json", JSON.stringify({ target, files }), { flag: "wx" });
  console.log({ folder, files });
}

async function run() {
  const [action = "validate", label] = process.argv.slice(2);
  const rows = JSON.parse(await readFile(new URL("../../data/imports/kaiwa/minna-v2.json", import.meta.url), "utf8"));
  await validate(rows);
  const digest = hash(JSON.stringify(rows));
  console.log({ digest, questions: rows.length, answers: rows.flatMap(r => r.suggestedAnswers).length,
    followUps: rows.flatMap(r => r.followUps).length });
  if (action === "validate") return;
  const uri = process.env.KAIWA_ADMIN_MONGO_URI;
  check(["backup", "import"].includes(action) && uri && /^[\w-]+$/.test(label ?? ""), "Specify action, backup label and KAIWA_ADMIN_MONGO_URI");
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 8000 });
  const target = hash(mongoose.connection.host + ":" + mongoose.connection.port + "/" + mongoose.connection.name);
  const folder = "backups/kaiwa/" + label;
  if (action === "backup") return backup(folder, target);
  check(process.env.KAIWA_APPROVED_SHA256 === digest, "Review and approve this bank first");
  const manifest = JSON.parse(await readFile(folder + "/manifest.json", "utf8"));
  check(manifest.target === target, "Backup target mismatch");
  for (const model of models) {
    const name = model.collection.name;
    check(manifest.files[name]?.sha256 === await checksum(folder + "/" + name + ".jsonl"), "Invalid backup");
  }
  const scope = { textbook: "minna_1", version: 2, source: "minna" };
  const existing = await Question.find({ ...scope, lesson: { $gte: 1, $lte: 25 } }).lean();
  const docs = rows.map(row => {
    const id = hash(["minna_1", "minna", 2, row.lesson, row.order].join("/")).slice(0, 24);
    return new Question({ ...row, _id: id, isActive: true }).toObject();
  });
  for (const old of existing) {
    const doc = docs.find(d => d._id.equals(old._id));
    check(doc && Object.keys(doc).every(k => JSON.stringify(doc[k]) === JSON.stringify(old[k])),
      "Existing bank differs. Review before importing");
  }
  const now = new Date();
  const result = await Question.collection.bulkWrite(docs.map(doc => ({ updateOne: {
    filter: { _id: doc._id, ...scope, lesson: doc.lesson, order: doc.order },
    update: { $setOnInsert: { ...doc, createdAt: now, updatedAt: now, __v: 0 } }, upsert: true,
  } })));
  console.log({ inserted: result.upsertedCount, unchanged: result.matchedCount,
    lessons: await Question.aggregate([{ $match: { ...scope, isActive: true, lesson: { $lte: 25 } } },
      { $group: { _id: "$lesson", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]) });
}

try { await run(); }
catch (error) {
  console.error(error.safe ? error.message : error.name);
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }
