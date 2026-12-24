import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { BSON } from "mongodb";
import dotenv from "dotenv";
import { models, Revision } from "../models/GrammarV2.js";
import { groups, merge, empty, publish, read, validate, versionOf } from "../services/grammarStore.js";

function stats(d) {
  const counts = values => Object.fromEntries(Object.entries(Object.groupBy(values, v => v)).map(([k,v]) => [k,v.length]));
  return {
    items: d.items.length, examples: d.items.flatMap(i => i.examples).length,
    books: d.books.length, lessons: d.books.flatMap(b => b.nodes).length,
    entries: d.entries.length, comparisons: d.comparisons.length,
    levels: counts(d.items.map(i => i.jlpt)), categories: counts(d.items.flatMap(i => i.categories)),
    coverage: counts(d.entries.map(e => e.book + "/" + e.node))
  };
}

async function backup(db) {
  const old = db.collection("grammars");
  const documents = await old.find().sort({ _id: 1 }).toArray();
  assert(documents.length);
  const indexes = await old.indexes();
  const dir = "backups/grammar";
  mkdirSync(dir, { recursive: true });
  const path = dir + "/grammars-" + Date.now() + ".ejson";
  const encode = v => BSON.EJSON.stringify(v, { relaxed: false });
  const bytes = encode({ collection: "grammars", indexes, documents });
  writeFileSync(path, bytes, { flag: "wx" });
  const restored = BSON.EJSON.parse(readFileSync(path, "utf8"), { relaxed: false });
  assert.equal(encode(restored) === bytes, true);
  for (const row of restored.documents) BSON.serialize(row);
  console.log({ path, documents: documents.length, indexes: indexes.map(i => i.name) });
}

async function backupV2(db) {
  const collections = [];
  const version = await versionOf();
  for (const model of [...Object.values(models), Revision]) {
    const name = model.collection.name;
    const collection = db.collection(name);
    const documents = await collection.find().sort({ _id: 1 }).toArray();
    const indexes = await collection.indexes().catch(error => {
      if (error.code === 26) return [];
      throw error;
    });
    collections.push({ name, documents, indexes });
  }
  assert.equal(await versionOf(), version);
  mkdirSync("backups/grammar", { recursive: true });
  const path = "backups/grammar/v2-" + Date.now() + ".ejson";
  const encode = value => BSON.EJSON.stringify(value, { relaxed: false });
  const bytes = encode({ database: db.databaseName, version, collections });
  writeFileSync(path, bytes, { flag: "wx" });
  const restored = BSON.EJSON.parse(readFileSync(path, "utf8"), { relaxed: false });
  assert(encode(restored) === bytes);
  console.log({ path, version, counts: collections.map(c => c.documents.length) });
}

async function main() {
  const { values: opt } = parseArgs({ options: {
    book: { type: "string" }, lesson: { type: "string" },
    apply: { type: "boolean" }, audit: { type: "boolean" },
    "dry-run": { type: "boolean" }, backup: { type: "boolean" }, "backup-v2": { type: "boolean" }
  }});
  assert([opt.apply,opt.audit,opt["dry-run"],opt.backup,opt["backup-v2"]].filter(Boolean).length <= 1);
  const data = Object.fromEntries(groups.map(n => [n, JSON.parse(readFileSync(new URL("../../data/grammar/" + n + ".json", import.meta.url)))]));
  const { next, version, warnings } = merge(empty(), data);
  assert.deepEqual(merge(next, data).next, next);
  console.log(stats(data), { warnings, version });
  if (!(opt.apply || opt.audit || opt["dry-run"] || opt.backup || opt["backup-v2"])) return;
  dotenv.config({ quiet: true });
  await mongoose.connect(process.env.MONGO_URI, { autoIndex:false, autoCreate:false, serverSelectionTimeoutMS:10000 });
  const db = mongoose.connection.db;
  assert(db.databaseName === "nihongo_vocab");
  console.log("Database", db.databaseName);
  if (opt.backup) return backup(db);
  if (opt["backup-v2"]) return backupV2(db);
  if (!opt.audit) {
    const expected = await versionOf();
    let patch = data;
    if (opt.book || opt.lesson) {
      const entries = data.entries.filter(e => e.book === opt.book && (!opt.lesson || e.node === opt.lesson));
      assert(entries.length);
      const books = data.books.filter(b => b.key === opt.book);
      if (opt.lesson) {
        const saved = (await read()).books.find(b => b.key === opt.book);
        const lesson = books[0].nodes.find(n => n.key === opt.lesson);
        const nodes = saved?.nodes.slice() || [];
        const position = nodes.findIndex(n => n.key === opt.lesson);
        if (position >= 0) nodes[position] = lesson;
        else nodes.push(lesson);
        books[0] = { ...(saved || books[0]), nodes };
      }
      patch = { books, entries, items: data.items.filter(i => entries.some(e => e.grammar === i.key)) };
      if (!opt.lesson) {
        const keys = new Set(patch.items.map(i => i.key));
        patch.comparisons = data.comparisons.filter(c =>
          c.key.startsWith(opt.book + ".") && c.members.every(k => keys.has(k)));
      }
    }
    const preview = await publish(patch, true, expected);
    console.log(preview);
    if (!opt.apply) return;
    await backupV2(db);
    for (const model of [...Object.values(models), Revision]) await model.createIndexes();
    console.log(await publish(patch, false, expected));
  }
  const actual = await read();
  console.log("Readback", stats(actual), validate(actual));
  assert.equal(merge(empty(),actual).version, await versionOf());
  const replay = await publish(data, true);
  if (!opt.book && !opt.lesson) {
    assert.equal(replay.changes, 0);
    assert.equal(replay.version, await versionOf());
  }
  console.log("Full replay dry-run", replay);
  for (const model of [...Object.values(models), Revision]) {
    const list = await model.collection.indexes();
    for (const [key, options] of model.schema.indexes()) {
      assert(list.some(i => JSON.stringify(i.key) === JSON.stringify(key) && !!i.unique === !!options.unique));
    }
    console.log(model.collection.name, list.map(i => i.name));
  }
}

main().catch(e => {
  console.error(e.status ? e.message : [e.name, e.code, e.syscall, e.stack?.split("\n").find(l => l.includes("grammarV2.js:"))]);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
