import { createHash, randomInt, randomUUID } from "node:crypto";
import History from "../models/KanjiReviewHistory.js";
import { lessonEntries } from "./yasashiKanji.service.js";

const validId = id => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);
const validClient = id => typeof id === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id);
const texts = values => (Array.isArray(values) ? values : [])
  .filter(v => typeof v === "string" && v.trim());

function sample(ids, limit) {
  const pool = ids.slice();
  const count = Math.min(limit ?? ids.length, ids.length);
  for (let i = 0; i < count; i++) {
    const j = randomInt(i, pool.length);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

export function writingScope(query) {
  const { kanjiIds, directions, contentType } = query;
  if (contentType !== "kanji" || !Array.isArray(directions) || directions.length !== 1 ||
      !["meaning", "reading", "combined"].includes(directions[0]) ||
      !Array.isArray(kanjiIds) || !kanjiIds.length ||
      kanjiIds.some(id => !validId(id)) ||
      (query.limit !== null && (!Number.isSafeInteger(query.limit) || query.limit <= 0)))
    fail("Invalid writing selection");
  return { kanjiIds: [...new Set(kanjiIds.map(id => id.toLowerCase()))].sort() };
}

export async function writingSession(scope, history, clientId) {
  if (!history && !validClient(clientId)) fail("Invalid writing client");
  if (history && (history.status === "expired" || history.expiresAt <= new Date())) fail("Session expired", 410);
  const direction = scope.directions[0];
  const pool = new Map();
  for (const { kanjiId: k, vocabularyIds } of await lessonEntries(scope)) {
    if (k?.status !== "active" || !/^\p{Script=Han}$/u.test(k.kanji)) continue;
    const on = texts(k.onyomi?.map?.(r => r?.reading));
    const kun = texts(k.kunyomi?.map?.(r => r?.reading));
    const meanings = texts(k.meanings);
    if ((direction !== "meaning" && !on.length && !kun.length) ||
        (direction !== "reading" && !meanings.length)) continue;
    pool.set(String(k._id), {
      id: String(k._id), kanji: k.kanji, direction, meanings,
      hanViet: texts(k.hanViet), on, kun,
      examples: (vocabularyIds ?? []).filter(v => v?.status === "active" &&
        texts([v.word, v.hiragana, v.meaning]).length === 3).slice(0, 3)
        .map(({ word, hiragana, meaning }) => ({ word, hiragana, meaning })),
    });
  }
  if (!history) {
    if (scope.kanjiIds.some(id => !pool.has(id))) fail("Kanji outside selected lessons");
    const selectedIds = sample(scope.kanjiIds, scope.limit)
      .map(itemId => ({ itemType: "kanji", itemId, direction }));
    // Reuse the unique sessionKey index to serialize identical starts on one device.
    const sessionKey = "writing:" + createHash("sha256").update(JSON.stringify([clientId.toLowerCase(), scope])).digest("hex");
    await History.init();
    await History.updateOne({ sessionKey, expiresAt: { $lte: new Date() } },
      { $set: { status: "expired", sessionKey: sessionKey + ":" + randomUUID() } });
    try {
      history = await History.findOneAndUpdate({ sessionKey }, { $setOnInsert: {
        ...scope, selectedIds, remainingIds: selectedIds, revision: 0, results: [],
      } }, { upsert: true, new: true, runValidators: true }).lean();
    } catch (err) {
      if (err.code !== 11000) throw err;
      history = await History.findOne({ sessionKey }).lean();
      if (!history) fail("Retry writing session", 409);
    }
  }
  if (history.expiresAt <= new Date()) fail("Session expired", 410);
  const questions = history.remainingIds.map(i => pool.get(String(i.itemId)));
  if (questions.some(q => !q)) fail("Saved question unavailable", 409);
  const total = history.selectedIds.length;
  return {
    mode: "writing",
    data: { mode: "writing", questions, deck: history.selectedIds.map(i => pool.get(String(i.itemId))).filter(Boolean), results: history.results, revision: history.revision },
    meta: { ...scope, reviewId: String(history._id), expiresAt: history.expiresAt,
      progress: { total, selectedVocabs: total, reviewedVocabs: total - questions.length,
        remaining: questions.length, completed: !questions.length } },
  };
}

export async function recordWriting(history, payload) {
  const { itemId, revision, seconds, grade, order, direction, shape, action } = payload;
  if (history.status === "expired") fail("Session expired", 410);
  const legacy = action === undefined;
  const checking = legacy || action === "check";
  if (!legacy && !["check", "known", "retry"].includes(action)) fail("Invalid writing action");
  if (!validId(payload.reviewId) || !validId(itemId) || !Number.isSafeInteger(revision) || revision < 0 ||
      !Number.isSafeInteger(seconds) || seconds < 0 || seconds > 604800)
    fail("Invalid writing result");
  if (checking && (![order, direction, shape].every(v => typeof v === "boolean") ||
      !["ungraded", "failed", "improve", "good"].includes(grade) ||
      (grade === "good" && !(order && direction && shape)) ||
      (legacy && grade !== "ungraded" && grade !== (!order ? "failed" : direction && shape ? "good" : "improve"))))
    fail("Invalid writing result");

  const selected = history.selectedIds.find(i => String(i.itemId) === itemId);
  if (!selected || history.status !== "active" || revision !== history.revision ||
      (legacy && String(history.remainingIds[0]?.itemId) !== itemId))
    fail("Session changed. Reload to continue.", 409);
  const previous = history.results.find(r => r.kanjiId === itemId);
  const memory = checking ? previous?.memory : action;
  const done = legacy ? grade === "good" || grade === "ungraded" :
    checking ? history.completedIds.some(i => String(i.itemId) === itemId) : action === "known";
  const result = {
    kanjiId: itemId,
    grade: checking ? grade : previous?.grade ?? "ungraded",
    order: checking ? order : previous?.order ?? false,
    direction: checking ? direction : previous?.direction ?? false,
    shape: checking ? shape : previous?.shape ?? false,
    attempts: (previous?.attempts ?? 0) + Number(checking && grade !== "ungraded"),
    seconds: (previous?.seconds ?? 0) + seconds,
    completions: checking ? Number(grade === "good") : previous?.completions ?? 0,
    needsPractice: legacy ? grade !== "good" : !done,
    ...(memory && !legacy && { memory }),
  };
  const fields = { results: [...history.results.filter(r => r.kanjiId !== itemId), result] };
  if (!checking || legacy && done) {
    const completed = new Set(history.completedIds.map(i => String(i.itemId)));
    if (done) completed.add(itemId);
    else completed.delete(itemId);
    fields.completedIds = history.selectedIds.filter(i => completed.has(String(i.itemId)));
    fields.remainingIds = history.selectedIds.filter(i => !completed.has(String(i.itemId)));
    if (!fields.remainingIds.length) {
      fields.status = "completed";
      fields.sessionKey = String(history._id);
    }
  }
  const saved = await History.updateOne(
    { _id: history._id, revision, status: "active", expiresAt: { $gt: new Date() } },
    { $set: fields, $inc: { revision: 1 } }, { runValidators: true });
  if (!saved.modifiedCount) {
    // TTL deletion or expiry can race the conditional write.
    const current = await History.findById(history._id).select("status expiresAt").lean();
    if (!current) fail("Review session not found", 404);
    if (current.status === "expired" || current.expiresAt <= new Date()) fail("Session expired", 410);
    fail("Session changed. Reload to continue.", 409);
  }
  return { message: "Writing saved", data: { reviewId: String(history._id),
    revision: revision + 1, result, completed: done } };
}
