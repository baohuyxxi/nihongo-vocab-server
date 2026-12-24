import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { models, Revision } from "../models/GrammarV2.js";

export const groups = Object.keys(models);
export function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
const identity = (name, row) => name === "entries"
  ? JSON.stringify([row.book, row.node, row.grammar]) : row.key;

export function validate(data) {
  const warnings = [];
  const seen = new Set();
  const unique = (id) => {
    check(!seen.has(id), "Duplicate: " + id, 409);
    seen.add(id);
  };
  for (const name of groups) {
    check(Array.isArray(data[name]), "Missing " + name);
    for (const [i, raw] of data[name].entries()) {
      const label = name + "[" + i + "]";
      check(raw && Object.getPrototypeOf(raw) === Object.prototype, label);
      let model;
      try { model = new models[name](raw); } catch { check(false, label + ": invalid fields"); }
      const error = model.validateSync();
      check(!error, label + ": " + Object.keys(error?.errors || {}).join(","));
      const { _id, createdAt, updatedAt, ...value } = model.toObject();
      check(isDeepStrictEqual(value, raw), label + ": invalid types, whitespace or missing arrays");
      unique(name + ":" + identity(name, raw));
    }
  }
  const keys = new Set(data.items.map(x => x.key));
  const nodes = new Map();
  for (const book of data.books) {
    check(book.nodes.length, "Empty book");
    for (const node of book.nodes) {
      const id = book.key + "/" + node.key;
      unique(id);
      check(!node.pages.length || (node.pages.length === 2 && node.pages[0] <= node.pages[1]), id);
      nodes.set(id, []);
    }
  }
  for (const e of data.entries) {
    const id = e.book + "/" + e.node;
    check(nodes.has(id) && keys.has(e.grammar), "Unknown reference " + id + "/" + e.grammar);
    unique(id + "/" + e.order);
    nodes.get(id).push(e.order);
  }
  for (const [id, orders] of nodes) {
    check(orders.length && Math.max(...orders) === orders.length, "Empty or non-contiguous " + id);
  }
  const senses = new Set();
  for (const item of data.items) {
    const { key, examples, categories, formations, related, requires } = item;
    check(examples.length && categories.length && formations.length, key + ": incomplete");
    check(new Set(related).size === related.length && new Set(requires).size === requires.length, key + ": repeated link");
    check([...related, ...requires].every(k => keys.has(k) && k !== key), key + ": invalid relation");
    for (const e of examples) {
      if (e.segments?.length) {
        check(e.segments.map(s => s.text).join("") === e.jp, key + ": segments");
        if (e.hiragana) check(e.segments.map(s => s.reading || s.text).join("") === e.hiragana, key + ": reading");
      }
      if (e.grammarHighlight) check(e.jp.includes(e.grammarHighlight), key + ": highlight");
    }
    const sense = (item.pattern + "|" + item.meaning).normalize("NFKC").toLowerCase().replaceAll(" ", "");
    if (senses.has(sense)) warnings.push("Possible duplicate: " + key);
    senses.add(sense);
  }
  const dependencies = new Map(data.items.map(x => [x.key, x.requires]));
  const visiting = new Set(), done = new Set();
  function visit(k) {
    if (done.has(k)) return;
    check(!visiting.has(k), "Prerequisite cycle: " + k);
    visiting.add(k);
    for (const child of dependencies.get(k)) visit(child);
    visiting.delete(k);
    done.add(k);
  }
  keys.forEach(visit);
  for (const c of data.comparisons) {
    check(new Set(c.members).size === c.members.length && c.members.length >= 2 &&
      c.members.every(k => keys.has(k)), "Invalid comparison " + c.key);
  }
  return warnings;
}

export function merge(current, patch) {
  check(patch && Object.keys(patch).length && Object.keys(patch).every(n => groups.includes(n)), "Invalid dataset");
  const next = {};
  for (const name of groups) {
    const rows = new Map(current[name].map(row => [identity(name, row), row]));
    const used = new Set();
    const batch = Object.hasOwn(patch,name) ? patch[name] : [];
    check(Array.isArray(batch), "Expected array");
    for (const row of batch) {
      check(row && typeof row === "object", "Expected object");
      const id = identity(name, row);
      check(typeof id === "string" && id.length, "Invalid key in " + name);
      check(!used.has(id), "Duplicate input " + name, 409);
      used.add(id);
      rows.set(id, row);
    }
    next[name] = [...rows.values()].sort((a,b) => identity(name,a).localeCompare(identity(name,b)));
  }
  const warnings = validate(next);
  // Ignore property insertion order across JSON, BSON and API requests.
  const canonical = JSON.stringify(next, (_, value) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b)));
  });
  const version = createHash("sha256").update(canonical).digest("hex");
  return { next, version, warnings };
}

export const empty = () => Object.fromEntries(groups.map(n => [n, []]));
export async function read(session = null) {
  const data = empty();
  for (const n of groups) {
    data[n] = await models[n].find({}, { _id: 0, createdAt: 0, updatedAt: 0 }).session(session).lean();
  }
  return data;
}
export async function versionOf(session = null) {
  return (await Revision.findOne({ key: "current" }).session(session).lean())?.version || "empty";
}

export async function publish(patch, dryRun = false, expected) {
  check(mongoose.connection.name === "nihongo_vocab", "Unexpected database", 503);
  const run = async session => {
    const previous = await versionOf(session);
    if (expected) check(expected === previous, "Version conflict", 409);
    const current = await read(session);
    const { next, version, warnings } = merge(current, patch);
    let changes = 0;
    for (const n of groups) {
      const old = new Map(current[n].map(x => [identity(n,x), x]));
      const ops = next[n].filter(x => !isDeepStrictEqual(x, old.get(identity(n,x)))).map(x => {
        const { book, node, grammar, key } = x;
        return { updateOne: {
          filter: n === "entries" ? { book, node, grammar } : { key },
          update: { $set: x }, upsert: true
        }};
      });
      changes += ops.length;
      if (dryRun || !ops.length) continue;
      if (n === "entries") {
        // Free occupied slots inside this transaction before swapping two orders.
        const moves = ops.filter(op => old.has(identity(n, op.updateOne.filter)));
        if (moves.length) {
          await models.entries.bulkWrite(moves.map(({ updateOne: { filter } }, i) => ({
            updateOne: { filter, update: { $set: { order: next.entries.length + 1 + i } } }
          })), { session });
        }
      }
      await models[n].bulkWrite(ops, { session });
    }
    if (!dryRun && (changes || previous !== version)) {
      await Revision.updateOne({ key: "current" }, { $set: { version } }, { session, upsert: true });
    }
    return { version, changes, warnings, dryRun };
  };
  return dryRun ? run(null) : mongoose.connection.transaction(run);
}
