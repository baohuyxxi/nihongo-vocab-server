import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import mongoose from "mongoose";
import kanji from "../src/routes/kanjiReview.routes.js";
import vocab from "../src/routes/vocab.routes.js";
import History from "../src/models/KanjiReviewHistory.js";
import Review from "../src/models/ReviewHistory.js";
import Entry from "../src/models/KanjiCurriculumEntry.js";
import Word from "../src/models/KanjiVocabulary.js";
import Vocabulary from "../src/models/Vocabulary.js";
import { parseReviewScope } from "../src/services/kanjiReview.service.js";

const oid = () => new mongoose.Types.ObjectId();
const scope = { curriculum: "yasashi-n3-kanji", chapter: 1, lesson: 1,
  mode: "typing", directions: ["kanji"], limit: 2 };
const path = "/api/kanji/review-session";

// Exercise HTTP, controllers, service and schema validation without connecting to MongoDB.
function memoryHistory(t, Model) {
  const rows = new Map();
  t.mock.method(Model.prototype, "save", async function () {
    await this.validate();
    const id = String(this._id);
    if (this.isNew) assert(!rows.has(id));
    if (this.sessionKey) {
      assert(![...rows.values()].some(r => r.sessionKey === this.sessionKey && String(r._id) !== id));
    }
    rows.set(id, this.toObject());
    this.$isNew = false;
    return this;
  });
  t.mock.method(Model, "create", data => new Model(data).save());
  t.mock.method(Model, "findById", id => {
    const row = rows.get(String(id));
    const result = Promise.resolve(row ? Model.hydrate(row) : null);
    result.lean = async () => row || null;
    return result;
  });
  t.mock.method(Model, "findOne", async ({ sessionKey }) => {
    const row = [...rows.values()].find(r => r.sessionKey === sessionKey);
    return row ? Model.hydrate(row) : null;
  });
  return rows;
}

test("review HTTP with isolated persistence", async t => {
  const rows = memoryHistory(t, History);
  memoryHistory(t, Review);
  const words = ["山","川","木","火","水"].map((word,i) => ({
    _id: oid(), word, hiragana: ["やま","かわ","き","ひ","みず"][i],
    meaning: ["núi","sông","cây","lửa","nước"][i], image: "photo" + i
  }));
  t.mock.method(Entry, "distinct", async () => [oid()]);
  t.mock.method(Word, "find", () => ({ lean: async () => words }));
  t.mock.method(Entry, "find", filter => ({
    populate() { return this; }, sort() { return this; },
    lean: async () => filter.week.$in.includes(1) && filter.day.$in.includes(2)
      ? [{ vocabularyIds: words }] : []
  }));
  t.mock.method(Vocabulary, "find", filter => ({
    select() { return this; },
    lean: async () => filter._id ? words.filter(w => filter._id.$in.includes(w._id)) : words
  }));

  const app = express();
  app.use(express.json());
  app.use("/api/kanji", kanji);
  app.use("/api/vocab", vocab);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  async function request(body, url = path, status = 200) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + url,
      body ? { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body) } : {});
    const data = await res.json();
    assert.equal(res.status, status, JSON.stringify(data).slice(0, 180));
    return data;
  }
  const resume = ({ reviewId }) => request({ reviewId });
  const mark = ({ reviewId }, { itemType, itemId, direction }, status) =>
    request({ reviewId, itemType, itemId, direction }, path + "/complete", status);

  await t.test("1. same scope after completion starts fresh", async () => {
    const a = await request(scope);
    for (const q of a.data.questions) await mark(a, q);
    const b = await request(scope);
    assert.notEqual(a.reviewId, b.reviewId);
    assert.equal(b.data.total, 2);
    assert.equal(b.progress.reviewedVocabs, 0);
    assert.equal(b.progress.completed, false);
    assert.equal(rows.get(a.reviewId).status, "completed");
  });

  await t.test("2. five consecutive and five concurrent local flashcard starts", async () => {
    const start = () => request({ ...scope, mode: "flashcard", limit: 36 });
    const sessions = [];
    for (let i = 0; i < 5; i++) sessions.push(await start());
    sessions.push(...await Promise.all(Array.from({ length: 5 }, start)));
    assert.equal(new Set(sessions.map(s => s.reviewId)).size, 10);
    for (const s of sessions) {
      assert.equal(s.data.cards.length, words.length);
      assert.equal(s.progress.remaining, words.length);
      assert.deepEqual(rows.get(s.reviewId).completedIds, []);
    }
  });

  await t.test("3. quiz direction, original order and legacy config key", async () => {
    const config = { ...scope, mode: "quiz", directions: ["jp_vi","vi_jp"] };
    const a = await request(config);
    const [q, ...rest] = a.data.questions;
    assert.equal(rest.length, 3);
    await mark(a, q);
    await mark(a, q);
    const ids = rest.map(x => x.id);
    assert.deepEqual((await resume(a)).data.questions.map(x => x.id), ids);
    rows.get(a.reviewId).sessionKey = JSON.stringify(parseReviewScope(config));
    const b = await request({ ...config, reviewId: a.reviewId });
    assert.deepEqual(b.data.questions.map(x => x.id), ids);
    assert.equal(b.progress.remaining, 3);
    await request({ ...config, reviewId: a.reviewId, lesson: 2 }, path, 400);
  });

  await t.test("4. identical pools do not share progress", async () => {
    const all = { ...scope, limit: null };
    const [a,b] = await Promise.all([request(all), request(all)]);
    await mark(a, a.data.questions[0]);
    assert.equal((await resume(a)).progress.remaining, words.length - 1);
    assert.deepEqual((await resume(b)).progress, b.progress);
  });

  await t.test("5. completed resume never creates a session", async () => {
    const a = await request({ ...scope, limit: 1 });
    await mark(a, a.data.questions[0]);
    const b = await resume(a);
    assert.equal(b.reviewId, a.reviewId);
    assert.equal(b.progress.completed, true);
    assert.deepEqual(b.data.questions, []);
  });

  await t.test("6. TTL before and after cleanup", async () => {
    assert(History.schema.indexes().some(([k,v]) => k.expiresAt === 1 && v.expireAfterSeconds === 0));
    const now = Date.now();
    const a = await request(scope);
    assert(Math.abs(Date.parse(a.expiresAt) - now - 7*86400000) < 5000);
    rows.get(a.reviewId).expiresAt = new Date(0);
    await request({ reviewId: a.reviewId }, path, 410);
    await mark(a, a.data.questions[0], 410);
    assert.notEqual((await request(scope)).reviewId, a.reviewId);
    rows.delete(a.reviewId);
    await request({ reviewId: a.reviewId }, path, 404);
    assert.notEqual((await request(scope)).reviewId, a.reviewId);
  });

  await t.test("7. Sou reuses week/day and direction, ignores limit in key", async () => {
    const config = { weeks: [2,1], days: [2,3], contentType: "vocabulary" };
    const ids = new Set();
    for (const direction of ["jp_vi","vi_jp","kanji","image"]) {
      const input = { ...config, directions: [direction] };
      const a = await request(input);
      assert.equal(a.data.total, words.length);
      ids.add(a.reviewId);
      for (const card of a.data.cards) {
        assert.equal(card.direction, direction);
        await mark(a, card);
      }
      assert.equal((await request({ ...input, reviewId: a.reviewId })).progress.completed, true);
      assert.equal((await request({ ...input, limit: 1 })).reviewId, a.reviewId);
    }
    assert.equal(ids.size, 4);
    for (const mode of ["quiz", "typing"]) {
      const input = { ...config, mode, directions: ["jp_vi"], limit: 1 };
      const a = await request(input);
      assert.equal(a.data.total, 1);
      await mark(a, a.data.questions[0]);
      const b = await request({ ...input, reviewId: a.reviewId });
      assert.equal(b.progress.remaining, words.length - 1);
      assert.equal((await request(input)).reviewId, a.reviewId);
    }
    await request({ ...config, days: [4] }, path, 400);
  });

  await t.test("8. Vocabulary creates independent histories and resumes by ID", async () => {
    const url = "/api/vocab/review-session";
    for (const source of ["minna","mimi_kara","yasashi"]) {
      const pos = { source, lesson: 1, ...(source === "yasashi" && { chapter: 1 }) };
      const body = { selections: [pos], limit: 1 };
      const a = await request(body, url);
      const b = await request(body, url);
      assert.notEqual(a.reviewId, b.reviewId);
      const next = await request(null, url + "?reviewId=" + a.reviewId);
      assert.equal(next.reviewId, a.reviewId);
      assert.equal(next.progress.reviewedVocabs, 2);
      assert.equal(b.progress.reviewedVocabs, 1);
    }
  });
});
