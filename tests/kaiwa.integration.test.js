import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import express from "express";
import mongoose from "mongoose";
import registerRoutes from "../src/routes/index.js";
import KaiwaDialogue from "../src/models/KaiwaDialogue.js";
import KaiwaQuestion from "../src/models/KaiwaQuestion.js";
import KaiwaPracticeSession from "../src/models/KaiwaPracticeSession.js";

const runFile = promisify(execFile);
const enabled = process.env.KAIWA_TEST_LOCAL_MONGO === "1";

test("Kaiwa V1 and V2 HTTP and admin integration", { skip: !enabled }, async (t) => {
  const uri = "mongodb://127.0.0.1:27017/kaiwa_test_" + randomUUID().replaceAll("-", "");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });

  await Promise.all([KaiwaDialogue.init(), KaiwaQuestion.init(), KaiwaPracticeSession.init()]);
  assert.ok((await KaiwaDialogue.listIndexes()).some(({ key, unique }) =>
    key.textbook === 1 && key.lesson === 1 && unique));
  assert.ok((await KaiwaQuestion.listIndexes()).some(({ key }) =>
    key.textbook === 1 && key.lesson === 1 && key.source === 1 && key.order === 1));
  const sessionIndexes = await KaiwaPracticeSession.listIndexes();
  const ttl = sessionIndexes.find(({ key }) => key.startedAt === 1).expireAfterSeconds;
  assert.equal(ttl, 2_592_000);
  assert.ok(sessionIndexes.some(({ key, unique }) =>
    key.sessionId === 1 && unique));

  async function withServerProcess(port, run) {
    const child = spawn(process.execPath, ["src/server.js"], {
      env: { ...process.env, MONGO_URI: uri, PORT: String(port) },
    });
    const exited = new Promise((resolve) => child.once("close", resolve));
    let output = "";
    let errors = "";
    child.stderr.on("data", (chunk) => { errors += chunk; });
    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Server startup timed out")), 8000);
        child.stdout.on("data", (chunk) => {
          output += chunk;
          if (output.includes("Server running") && output.includes("MongoDB connected")) {
            clearTimeout(timeout);
            resolve();
          }
        });
        child.once("error", (error) => {
          clearTimeout(timeout);
          reject(error);
        });
        child.once("exit", (code) => {
          clearTimeout(timeout);
          reject(new Error("Server exited during startup with code " + code));
        });
      });
      await run();
    } finally {
      child.kill();
      await exited;
    }
    return output + errors;
  }

  await withServerProcess(0, async () => {});

  const app = express();
  app.use(express.json());
  registerRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));

  const base = "http://127.0.0.1:" + server.address().port;
  async function request(path, status, { method = "GET", body, token, adminKey } = {}) {
    const headers = token ? { Authorization: "Bearer " + token } : {};
    if (adminKey !== undefined) headers["x-admin-key"] = adminKey;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(base + "/api/kaiwa" + path, {
      method, headers, body: typeof body === "string" ? body : JSON.stringify(body),
    });
    const payload = await response.json();
    assert.equal(response.status, status, JSON.stringify(payload));
    assert.equal(payload.success, status < 400);
    if (path.startsWith("/practice-sessions") && status < 400) {
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.equal(payload.data.accessKeyHash, undefined);
      if (response.status !== 201) assert.equal(payload.data.accessToken, undefined);
    }
    return payload.data;
  }

  assert.deepEqual(await request("/dialogues", 200), []);
  assert.deepEqual(await request("/questions?source=all", 200), []);
  assert.equal((await fetch(base + "/api/vocab", { method: "OPTIONS" })).status, 200);
  const legacyLessons = await fetch(base + "/api/lessons");
  assert.equal(legacyLessons.status, 200);
  assert.deepEqual(await legacyLessons.json(), []);
  await request("/questions?textbook=unknown", 400);
  await request("/questions?lesson=1.5", 400);
  await request("/questions?limit=51", 400);
  await request("/questions?source=other", 400);
  await request("/dialogues/not-an-id", 400);
  await request("/dialogues/" + new mongoose.Types.ObjectId(), 404);
  await request("/practice-sessions", 400, { method: "POST", body: "{" });
  await request("/practice-sessions", 404, {
    method: "POST", body: { textbook: "minna_2", lessons: [27] },
  });
  assert.equal(await KaiwaPracticeSession.countDocuments(), 0);

  const dialogue = {
    textbook: "minna_2", lesson: 27, source: "custom", title: "Custom test dialogue",
    speakers: [{ id: "speaker_1", name: "A" }],
    lines: [
      { id: "line_2", order: 2, speakerId: "speaker_1", jp: "はい。" },
      { id: "line_1", order: 1, speakerId: "speaker_1", jp: "明日は休みです。公園へ行きますか。" },
    ],
  };
  const fixture = await KaiwaDialogue.create(dialogue);
  await assert.rejects(KaiwaDialogue.create(dialogue), { code: 11000 });
  await assert.rejects(new KaiwaDialogue({
    ...dialogue, lines: [{ ...dialogue.lines[0], speakerId: "missing" }],
  }).validate(), { name: "ValidationError" });
  await assert.rejects(new KaiwaDialogue({
    ...dialogue, lines: [dialogue.lines[0], dialogue.lines[0]],
  }).validate(), { name: "ValidationError" });
  const [summary] = await request("/dialogues?textbook=minna_2&lesson=27", 200);
  assert.equal(summary._id, String(fixture._id));
  assert.equal(summary.lines, undefined);
  const detail = await request("/dialogues/" + fixture._id, 200);
  assert.deepEqual(detail.lines.map(({ id }) => id), ["line_1", "line_2"]);
  assert.equal(detail.lines[0].jp, dialogue.lines[1].jp);

  for (const [method, path] of [
    ["POST", "/dialogues"], ["PATCH", "/dialogues/" + fixture._id],
    ["DELETE", "/dialogues/" + fixture._id], ["POST", "/questions"],
  ]) {
    assert.equal((await fetch(base + "/api/kaiwa" + path, { method })).status, 404);
  }
  assert.equal(await KaiwaDialogue.countDocuments(), 1);

  const question = {
    textbook: "minna_2", lesson: 27, source: "custom", order: 2,
    dialogueId: String(fixture._id), sourceLineId: "line_1",
    question: { jp: "休みの日に何をしますか。", vi: "Bạn làm gì vào ngày nghỉ?" },
    suggestedAnswers: [
      { id: "answer_1", jp: "公園へ行きます。", vi: "Tôi đi công viên." },
      { id: "answer_2", jp: "家で本を読みます。", vi: "Tôi đọc sách ở nhà." },
    ],
  };
  await assert.rejects(new KaiwaQuestion({ ...question, source: "textbook" }).validate(), { name: "ValidationError" });
  await assert.rejects(new KaiwaQuestion({ ...question, sourceLineId: "missing" }).validate(), { name: "ValidationError" });
  await assert.rejects(new KaiwaQuestion({ ...question, lesson: 28 }).validate(), { name: "ValidationError" });
  const untranslated = { ...question, question: { jp: question.question.jp } };
  await new KaiwaQuestion(untranslated).validate();
  await assert.rejects(new KaiwaQuestion({ ...untranslated, source: "textbook" }).validate(),
    (error) => error.errors?.["question.vi"]?.message === "Translation is required");
  const first = await KaiwaQuestion.create({ ...question, order: 1 });
  const second = await KaiwaQuestion.create(question);
  const outside = await KaiwaQuestion.create({ ...question, lesson: 28, dialogueId: null, sourceLineId: null });
  await KaiwaQuestion.create({ ...question, isActive: false });

  assert.deepEqual(await request("/questions?source=textbook", 200), []);
  for (const source of ["custom", "all"]) {
    const questions = await request("/questions?lesson=27&source=" + source, 200);
    assert.deepEqual(questions.map(({ _id }) => _id), [String(first._id), String(second._id)]);
    assert.deepEqual(questions[0].suggestedAnswers.map(({ id }) => id), ["answer_1", "answer_2"]);
  }

  const session = await request("/practice-sessions", 201, {
    method: "POST", body: { textbook: "minna_2", lessons: [27, 27], source: "all" },
  });
  const path = "/practice-sessions/" + session.sessionId;
  const token = session.accessToken;
  assert.match(token, /^[0-9a-f]{64}$/);
  const stored = await KaiwaPracticeSession.collection.findOne({ sessionId: session.sessionId });
  assert.equal(stored.accessKeyHash, createHash("sha256").update(token).digest("hex"));
  assert.equal(JSON.stringify(stored).includes(token), false);
  assert.deepEqual(session.lessons, [27]);
  assert.deepEqual(session.questionIds, [String(first._id), String(second._id)]);
  assert.equal(session.accessKeyHash, undefined);
  await request(path, 401);
  await request(path, 404, { token: "0".repeat(64) });
  assert.equal((await request(path, 200, { token })).accessToken, undefined);
  await request(path + "/complete", 409, { method: "POST", token });

  const patch = (body, status = 200) => request(path, status, { method: "PATCH", token, body });
  await patch({ questionId: String(outside._id), selfAssessment: "known" }, 400);
  await patch({ questionId: String(first._id), selfAssessment: "known", status: "completed" }, 400);

  const answer = { questionId: String(first._id), userAnswer: "散歩します。", selfAssessment: "known" };
  const retry = { questionId: String(second._id), selfAssessment: "retry" };
  const other = await request("/practice-sessions", 201, {
    method: "POST", body: { textbook: "minna_2", lessons: [27] },
  });
  assert.notEqual(other.accessToken, token);
  for (const [target, method, body] of [
    [path, "GET"], [path, "PATCH", answer], [path + "/complete", "POST"],
  ]) {
    await request(target, 401, { method, body });
    await request(target, 404, { method, body, token: other.accessToken });
  }
  await request(path + "?accessToken=" + token, 401);

  await patch(retry);
  assert.equal((await request(path, 200, { token })).currentIndex, 0);
  await Promise.all([patch(answer), patch(answer), patch(retry)]);
  await patch(answer);
  const resumed = await request(path, 200, { token });
  assert.equal(resumed.answers.length, 2);
  assert.equal(resumed.currentIndex, 2);
  assert.equal(resumed.answers.find(({ questionId }) => questionId === answer.questionId).userAnswer, answer.userAnswer);
  assert.ok(resumed.answers.some(({ selfAssessment }) => selfAssessment === "retry"));
  await patch({ ...answer, selfAssessment: "retry" }, 409);
  const complete = () => request(path + "/complete", 200, { method: "POST", token });
  assert.deepEqual((await request(path, 200, { token })).answers, resumed.answers);
  const [completed, alsoCompleted] = await Promise.all([complete(), complete()]);
  assert.equal(alsoCompleted.completedAt, completed.completedAt);
  assert.equal(completed.status, "completed");
  assert.equal((await complete()).completedAt, completed.completedAt);

  await KaiwaQuestion.updateOne({ _id: first._id }, { $set: { order: 99, "question.vi": "Updated source" } });
  const changedBank = await request("/questions?lesson=27&source=custom", 200);
  assert.equal(changedBank.at(-1).question.vi, "Updated source");
  const afterEdit = await request(path, 200, { token });
  assert.deepEqual(afterEdit.questions, session.questions);
  assert.deepEqual(afterEdit.questionIds, session.questionIds);

  await KaiwaPracticeSession.updateOne(
    { sessionId: other.sessionId }, { $set: { startedAt: new Date(Date.now() - ttl * 1000 - 1000) } },
  );
  const expiredPath = "/practice-sessions/" + other.sessionId;
  await request(expiredPath, 404, { token: other.accessToken });
  await request(expiredPath, 404, { method: "PATCH", body: answer, token: other.accessToken });
  await request(expiredPath + "/complete", 404, { method: "POST", token: other.accessToken });

  const directory = await mkdtemp(join(tmpdir(), "kaiwa-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "question.json");
  const admin = async (...args) => {
    const { stdout } = await runFile(process.execPath, ["src/scripts/kaiwaAdmin.js", ...args], {
      env: { ...process.env, KAIWA_ADMIN_MONGO_URI: uri },
    });
    return JSON.parse(stdout);
  };
  await writeFile(file, JSON.stringify(question));
  const created = await admin("questions", "create", file);
  assert.ok((await admin("questions", "list")).some(({ _id }) => _id === created._id));
  const importedId = String(new mongoose.Types.ObjectId());
  assert.equal((await admin("questions", "import", importedId, file))._id, importedId);
  assert.equal((await admin("questions", "import", importedId, file)).skipped, true);
  assert.equal((await admin("questions", "get", importedId)).source, "custom");
  await writeFile(file, JSON.stringify({ isActive: false }));
  assert.equal((await admin("questions", "update", importedId, file)).isActive, false);
  await assert.rejects(admin("dialogues", "delete", String(fixture._id)), /invalidate/);
  assert.equal((await admin("questions", "delete", String(first._id))).deleted, true);
  assert.equal((await request(path, 200, { token })).questions[0]._id, String(first._id));

  const pending = await request("/practice-sessions", 201, {
    method: "POST", body: { textbook: "minna_2", lessons: [27], limit: 2 },
  });
  const pendingPath = "/practice-sessions/" + pending.sessionId;
  const pendingQuestionId = pending.questionIds[0];
  const race = await Promise.all(["known", "retry"].map(async (selfAssessment) => {
    const response = await fetch(base + "/api/kaiwa" + pendingPath, {
      method: "PATCH",
      headers: { Authorization: "Bearer " + pending.accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: pendingQuestionId, selfAssessment }),
    });
    return response.status;
  }));
  assert.deepEqual(race.sort(), [200, 409]);
  const beforeRestart = await request(pendingPath, 200, { token: pending.accessToken });
  assert.equal(beforeRestart.status, "in_progress");
  assert.equal(beforeRestart.answers.length, 1);
  assert.equal(beforeRestart.currentIndex, 1);

  await t.test("admin POST requires a configured admin key and validates content", async () => {
    const originalKey = process.env.ADMIN_API_KEY;
    const adminKey = randomUUID();
    const dialoguePath = "/admin/dialogues";
    const questionPath = "/admin/questions";
    const dialogueBody = { ...dialogue, lesson: 34 };
    const questionBody = { ...question, lesson: 34, dialogueId: null, sourceLineId: null };
    const post = (path, status, body, credentials = {}) =>
      request(path, status, { method: "POST", body, ...credentials });

    try {
      delete process.env.ADMIN_API_KEY;
      await post(dialoguePath, 403, dialogueBody, { adminKey });
      await post(questionPath, 403, questionBody, { adminKey });
      process.env.ADMIN_API_KEY = adminKey;
      for (const [path, body] of [[dialoguePath, dialogueBody], [questionPath, questionBody]]) {
        await post(path, 403, body);
        await post(path, 403, body, { adminKey: "wrong" });
        await post(path, 403, body, { token: pending.accessToken });
        await post(path, 400, "{", { adminKey });
      }
      assert.equal(await KaiwaDialogue.countDocuments({ lesson: 34 }), 0);
      assert.equal(await KaiwaQuestion.countDocuments({ lesson: 34 }), 0);

      await post(dialoguePath, 400, { ...dialogueBody, lesson: "34" }, { adminKey });
      const createdDialogue = await post(dialoguePath, 201, dialogueBody, { adminKey });
      assert.equal(createdDialogue.lesson, 34);
      await post(dialoguePath, 409, dialogueBody, { adminKey });
      const linkedQuestion = { ...questionBody, dialogueId: createdDialogue._id };
      await post(questionPath, 400, { ...linkedQuestion, sourceLineId: "missing" }, { adminKey });
      const createdQuestion = await post(questionPath, 201, {
        ...linkedQuestion, sourceLineId: "line_1",
      }, { adminKey });
      assert.equal(createdQuestion.source, "custom");
      assert.equal(createdQuestion.dialogueId, createdDialogue._id);
      assert.equal(await KaiwaDialogue.countDocuments({ lesson: 34 }), 1);
      assert.equal(await KaiwaQuestion.countDocuments({ lesson: 34 }), 1);
      const reading = "\u306f\u3044";
      const custom = await post(questionPath, 201, {
        textbook: "minna_2", lesson: 38, source: "custom",
        question: { jp: question.question.jp, reading },
        suggestedAnswers: [{ id: "answer-1", jp: reading, reading }],
      }, { adminKey });
      const stored = await KaiwaQuestion.findById(custom._id).lean();
      assert.equal(stored.question.reading, reading);
      assert.equal(stored.question.vi, undefined);
      assert.equal(stored.suggestedAnswers[0].reading, reading);
      assert.equal((await request("/questions?lesson=38", 200))[0]._id, custom._id);
      const stats = await request("/questions/stats?textbook=minna_2", 200);
      assert.ok(stats.lessons.some(({ lesson, total }) => lesson === 38 && total === 1));
      const practice = await request("/practice-sessions", 201, {
        method: "POST", body: { textbook: "minna_2", lessons: [38], source: "all", shuffle: true, limit: "all" },
      });
      assert.deepEqual(practice.questionIds, [custom._id]);
      assert.equal(practice.questions[0].question.reading, reading);
      const questionId = String(second._id);
      const answerPath = "/questions/" + questionId + "/suggested-answers";
      const before = await KaiwaQuestion.findById(questionId).lean();
      const questionCount = await KaiwaQuestion.countDocuments();
      const answerBody = { jp: " \u306f\u3044\u3002 ", reading: " \u306f\u3044\u3002 ", vi: " V\u00e2ng. " };
      await post(answerPath, 403, answerBody);
      await post(answerPath, 403, answerBody, { adminKey: "wrong" });
      await post("/questions/invalid/suggested-answers", 400, answerBody, { adminKey });
      await post("/questions/000000000000000000000000/suggested-answers", 404, answerBody, { adminKey });
      await post(answerPath, 400, { ...answerBody, reading: "\u30cf\u30a4" }, { adminKey });
      const requestId = randomUUID();
      async function append() {
        const response = await fetch(base + "/api/kaiwa" + answerPath, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-admin-key": adminKey, "Idempotency-Key": requestId },
          body: JSON.stringify(answerBody),
        });
        assert.match(response.headers.get("content-type") ?? "", /charset=utf-8/i);
        const payload = await response.json();
        assert.equal(response.status, 201, JSON.stringify(payload));
        return payload.data;
      }
      const results = await Promise.all([append(), append()]);
      const after = await KaiwaQuestion.findById(questionId).lean();
      assert.equal(await KaiwaQuestion.countDocuments(), questionCount);
      assert.equal(String(after._id), questionId);
      assert.deepEqual(after.question, before.question);
      assert.equal(after.suggestedAnswers.length, before.suggestedAnswers.length + 1);
      assert.deepEqual(after.suggestedAnswers.slice(0, -1), before.suggestedAnswers);
      assert.deepEqual(after.suggestedAnswers.at(-1), { id: requestId, jp: answerBody.jp.trim(),
        reading: answerBody.reading.trim(), vi: answerBody.vi.trim() });
      assert.deepEqual(results.map(({ questionId, answer }) => [questionId, answer.id]), [[questionId, requestId], [questionId, requestId]]);
      assert.deepEqual((await request("/questions/" + questionId, 200)).suggestedAnswers, after.suggestedAnswers);
      assert.deepEqual((await request("/questions?lesson=27", 200)).find(({ _id }) => _id === questionId)
        .suggestedAnswers, after.suggestedAnswers);
      console.log("MongoDB append verified: question " + questionId + ", suggestions " +
        before.suggestedAnswers.length + " -> " + after.suggestedAnswers.length + ", question count " +
        questionCount + " -> " + await KaiwaQuestion.countDocuments());
    } finally {
      if (originalKey === undefined) delete process.env.ADMIN_API_KEY;
      else process.env.ADMIN_API_KEY = originalKey;
    }
  });

  await t.test("V2 filters, stats, session options, retry snapshots and bulk inserts", async () => {
    const stats = async () => request("/questions/stats?textbook=minna_1", 200);
    assert.deepEqual(await stats(), { textbook: "minna_1", totalQuestions: 0, lessons: [] });
    for (const query of ["", "?textbook=bad", "?textbook=minna_1&source=all"]) {
      await request("/questions/stats" + query, 400);
    }
    for (const query of ["lessons=", "lessons=1,,2", "lessons=2&lessons=1", "lesson=1&lessons=2",
      "difficulty=invalid", "other=x", "limit=all"]) {
      await request("/questions?" + query, 400);
    }

    const adminKey = randomUUID();
    const previousKey = process.env.ADMIN_API_KEY;
    process.env.ADMIN_API_KEY = adminKey;
    try {
      const bulkPath = "/admin/questions/bulk";
      const custom = {
        textbook: "minna_1", lesson: 1, source: "custom", order: 1,
        question: { jp: "学生ですか。", vi: "Bạn là học sinh phải không?" },
      };
      const body = { questions: [custom] };
      const postBulk = (status, body, key = adminKey) =>
        request(bulkPath, status, { method: "POST", body, adminKey: key });
      await request(bulkPath, 403, { method: "POST", body });
      await postBulk(403, body, "wrong");
      await postBulk(400, { questions: [] });
      await postBulk(400, { questions: Array(51).fill(custom) });
      const invalid = await fetch(base + "/api/kaiwa" + bulkPath, {
        method: "POST", headers: { "Content-Type": "application/json", "x-admin-key": adminKey },
        body: JSON.stringify({ questions: [custom, { ...custom, question: { jp: "学生ですか。" } }] }),
      });
      assert.equal(invalid.status, 400);
      assert.match((await invalid.json()).message, /questions\[1\].*question.vi/);
      assert.equal((await stats()).totalQuestions, 0);

      const index = await KaiwaQuestion.collection.createIndex(
        { textbook: 1, lesson: 1, order: 1 },
        { unique: true, partialFilterExpression: { lesson: 71 } },
      );
      try {
        const duplicate = { ...custom, lesson: 71 };
        const partial = await fetch(base + "/api/kaiwa" + bulkPath, {
          method: "POST", headers: { "Content-Type": "application/json", "x-admin-key": adminKey },
          body: JSON.stringify({ questions: [duplicate, duplicate, { ...duplicate, order: 2 }] }),
        });
        assert.equal(partial.status, 409);
        const { details } = await partial.json();
        assert.equal(details.failedIndex, 1);
        assert.equal(details.insertedCount, 1);
        assert.equal(details.questionIds.length, 3);
        assert.equal(await KaiwaQuestion.countDocuments({ lesson: 71 }), 1);
      } finally {
        await KaiwaQuestion.deleteMany({ lesson: 71 });
        await KaiwaQuestion.collection.dropIndex(index);
      }

      const textbookDialogue = await KaiwaDialogue.create({
        ...dialogue, textbook: "minna_1", lesson: 2, source: "textbook",
      });
      const bulk = await postBulk(201, {
        questions: [
          ...Array.from({ length: 30 }, (_, index) => ({ ...custom, order: Math.floor(index / 2) + 1 })),
          { ...custom, lesson: 2, source: "textbook", dialogueId: String(textbookDialogue._id),
            sourceLineId: "line_1", difficulty: "hard" },
          { ...custom, lesson: 3, isActive: false },
        ],
      });
      assert.equal(bulk.insertedCount, 32);
      assert.equal(bulk.questions.length, 32);
      assert.equal(bulk.questions[0].dialogueId, null);
      assert.ok(bulk.questions[0].createdAt);
      await postBulk(201, { questions: Array(24).fill({ ...custom, lesson: 4 }) });

      assert.deepEqual(await stats(), {
        textbook: "minna_1", totalQuestions: 55, lessons: [
          { lesson: 1, total: 30, textbookCount: 0, customCount: 30 },
          { lesson: 2, total: 1, textbookCount: 1, customCount: 0 },
          { lesson: 4, total: 24, textbookCount: 0, customCount: 24 },
        ],
      });
      const ids = (questions) => questions.map(({ _id }) => _id);
      const single = await request("/questions?textbook=minna_1&lesson=1&source=custom", 200);
      const multi = await request("/questions?textbook=minna_1&lessons=2,1,2&source=all", 200);
      assert.equal(single.length, 30);
      assert.deepEqual(ids(multi), [...ids(single), bulk.questions[30]._id]);
      assert.deepEqual(ids(await request(
        "/questions?textbook=minna_1&lessons=1,2&source=textbook&difficulty=hard&limit=1", 200,
      )), [bulk.questions[30]._id]);

      const makeSession = (body, status = 201) =>
        request("/practice-sessions", status, { method: "POST", body: { textbook: "minna_1", ...body } });
      await makeSession({ lessons: [], shuffle: true }, 400);
      await makeSession({ lessons: "ALL" }, 400);
      await makeSession({ lessons: "all", shuffle: "true" }, 400);
      await makeSession({ lessons: "all", limit: 51 }, 400);
      await makeSession({ lessons: [3], limit: "all" }, 404);
      const all = await makeSession({ lessons: "all", limit: "all", shuffle: false });
      assert.deepEqual(all.lessons, [1, 2, 4]);
      assert.equal(all.questionIds.length, 55);
      assert.deepEqual(all.questions, [...all.questions].sort(
        (a, b) => a.lesson - b.lesson || a.order - b.order || a._id.localeCompare(b._id),
      ));
      assert.deepEqual(all.config, { source: "all", limit: "all", shuffle: false, lessonSelection: "all" });
      const defaultLimit = await makeSession({ lessons: "all" });
      assert.deepEqual(defaultLimit.questionIds, all.questionIds.slice(0, 50));
      for (const limit of [10, 20, 30, 50]) {
        const limited = await makeSession({ lessons: [2, 1], limit });
        assert.deepEqual(limited.questionIds, ids(multi).slice(0, limit));
      }
      const randomized = await makeSession({ lessons: "all", limit: "all", shuffle: true });
      assert.deepEqual([...randomized.questionIds].sort(), [...all.questionIds].sort());
      assert.notDeepEqual(randomized.questionIds, all.questionIds);
      const sampled = await makeSession({ lessons: "all", limit: 10, shuffle: true });
      assert.equal(new Set(sampled.questionIds).size, 10);
      assert.ok(sampled.questionIds.every((id) => all.questionIds.includes(id)));
      assert.notDeepEqual(sampled.questionIds, all.questionIds.slice(0, 10));
      const sampledPath = "/practice-sessions/" + sampled.sessionId;
      const sampledResume = await request(sampledPath, 200, { token: sampled.accessToken });
      assert.deepEqual(sampledResume.questions, sampled.questions);
      assert.deepEqual(sampledResume.config, sampled.config);

      const { accessToken } = all;
      const originalPath = "/practice-sessions/" + all.sessionId;
      const retryPath = originalPath + "/retry";
      await request(retryPath, 401, { method: "POST" });
      await request(retryPath, 404, { method: "POST", token: sampled.accessToken });
      await request(retryPath, 404, { method: "POST", token: accessToken });
      await request(retryPath, 400, { method: "POST", token: accessToken, body: { shuffle: true } });
      for (const [index, selfAssessment] of [[54, "retry"], [0, "known"], [1, "retry"]]) {
        await request(originalPath, 200, {
          method: "PATCH", token: accessToken, body: { questionId: all.questionIds[index], selfAssessment },
        });
      }
      const original = await request(originalPath, 200, { token: accessToken });
      assert.ok(original.answers.every(({ userAnswer }) => userAnswer === ""));
      await KaiwaQuestion.deleteOne({ _id: all.questionIds[1] });
      const retried = await request(retryPath, 201, { method: "POST", token: accessToken });
      assert.notEqual(retried.sessionId, all.sessionId);
      assert.notEqual(retried.accessToken, accessToken);
      assert.deepEqual(retried.config, { parentSessionId: all.sessionId });
      assert.deepEqual(retried.questions, [all.questions[1], all.questions[54]]);
      assert.deepEqual(retried.lessons, [1, 4]);
      assert.deepEqual(retried.answers, []);
      assert.equal(retried.currentIndex, 0);
      await request("/practice-sessions/" + retried.sessionId, 404, { token: accessToken });
      assert.deepEqual(await request(originalPath, 200, { token: accessToken }), original);
      await request(expiredPath + "/retry", 404, { method: "POST", token: other.accessToken });
      await KaiwaPracticeSession.collection.updateOne({ sessionId: all.sessionId }, { $unset: { config: "" } });
      const legacy = await request(originalPath, 200, { token: accessToken });
      assert.equal(legacy.config, undefined);
      assert.deepEqual(legacy.questions, all.questions);
    } finally {
      if (previousKey === undefined) delete process.env.ADMIN_API_KEY;
      else process.env.ADMIN_API_KEY = previousKey;
    }
  });

  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  const serverLog = await withServerProcess(port, async () => {
    assert.deepEqual(await request(path, 200, { token }), completed);
    assert.deepEqual(await request(pendingPath, 200, { token: pending.accessToken }), beforeRestart);
  });
  assert.equal(serverLog.includes(token), false);
  assert.equal(serverLog.includes(pending.accessToken), false);

  const deadline = Date.now() + 75_000;
  while (await KaiwaPracticeSession.exists({ sessionId: other.sessionId })) {
    assert.ok(Date.now() < deadline, "MongoDB TTL monitor did not remove the expired session");
    await delay(1000);
  }
  assert.ok(await KaiwaPracticeSession.exists({ sessionId: session.sessionId }));
});
