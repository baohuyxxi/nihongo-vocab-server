import mongoose from "mongoose";

const { Schema } = mongoose;
const text = { type: String, required: true, trim: true, maxlength: 2000 };
const key = { ...text, match: /^[a-z0-9][a-z0-9.-]{0,89}$/ };
const number = { type: Number, min: 1, required: true, validate: Number.isSafeInteger };
const sub = fields => new Schema(fields, { _id: false, strict: "throw" });
const example = sub({
  jp: text, vi: text, hiragana: String, grammarHighlight: String,
  segments: { type: [sub({ text, reading: String })], default: undefined }
});
function define(name, collection, fields, indexes = []) {
  const schema = new Schema(fields, {
    timestamps: true, strict: "throw", autoCreate: false, autoIndex: false, versionKey: false
  });
  for (const [spec, unique = false] of indexes) schema.index(spec, { unique });
  return mongoose.model(name, schema, collection);
}

export const models = {
  items: define("GrammarV2", "grammar_v2", {
    key, pattern: text, groupKey: key, meaning: text, explanation: text,
    jlpt: { ...text, enum: ["N5","N4","N3","N2","N1"] },
    categories: [text], formations: [text], aliases: [text], keywords: [text],
    romaji: text, notes: [text], examples: [example], related: [key], requires: [key],
    rows: [sub({ label: text, form: text })]
  }, [[{ key: 1 }, true], [{ jlpt: 1, key: 1 }], [{ categories: 1 }], [{ groupKey: 1 }]]),
  books: define("GrammarCurriculum", "grammar_v2_books", {
    key, title: text, nodes: [sub({ key, title: text, path: [text], pages: [number] })]
  }, [[{ key: 1 }, true]]),
  entries: define("GrammarCurriculumEntry", "grammar_v2_entries", {
    book: key, node: key, grammar: key, order: number
  }, [[{ book: 1, node: 1, order: 1 }, true], [{ book: 1, node: 1, grammar: 1 }, true], [{ grammar: 1 }]]),
  comparisons: define("GrammarComparison", "grammar_v2_comparisons", {
    key, title: text, contrast: text, members: [key]
  }, [[{ key: 1 }, true]])
};
export const Revision = define("GrammarRevision", "grammar_v2_versions",
  { key, version: text }, [[{ key: 1 }, true]]);
