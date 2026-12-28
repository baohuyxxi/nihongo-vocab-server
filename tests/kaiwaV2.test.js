import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import mongoose from "mongoose";
import { createEvaluator } from "../src/services/kaiwaEvaluation.service.js";
import Question from "../src/models/KaiwaQuestion.js";
import { cancelSession, completeSession, createSession, getSession, listQuestions } from "../src/services/kaiwa.service.js";
import { updateCustom } from "../src/services/kaiwaAdmin.service.js";

test("No implicit evaluation without provider", async () => {
  await assert.rejects(createEvaluator()({}), { status: 503 });
});

test("V2 local backup, import twice, filters, custom and cancellation",
  { skip: process.env.KAIWA_TEST_LOCAL_MONGO !== "1" }, async t => {
    const uri = "mongodb://127.0.0.1:27017/kaiwa_test_" + randomUUID().replaceAll("-", "");
    const cwd = await mkdtemp(join(tmpdir(), "kaiwa-"));
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    t.after(async () => {
      try { await mongoose.connection.dropDatabase(); }
      finally { await mongoose.disconnect(); await rm(cwd, { recursive: true, force: true }); }
    });
    const env = { ...process.env, KAIWA_ADMIN_MONGO_URI: uri, KAIWA_APPROVED_SHA256: "" };
    const run = action => promisify(execFile)(process.execPath,
      [resolve("src/scripts/kaiwaV2.js"), action, "local"], { env, cwd });
    const textbook = "minna_1";
    const custom = await Question.create({ textbook, source: "custom", lesson: 1, order: 1, question: { jp: "だれ？" } });
    const backup = await run("backup");
    assert.match(await readFile(join(cwd, "backups/kaiwa/local/kaiwaquestions.jsonl"), "utf8"), /だれ/);
    await assert.rejects(run("import"), /approve/);
    env.KAIWA_APPROVED_SHA256 = backup.stdout.match(/digest: '([a-f0-9]+)'/)[1];
    assert.match((await run("import")).stdout, /inserted: 125/);
    assert.match((await run("import")).stdout, /unchanged: 125/);
    for (let lesson = 1; lesson <= 25; lesson++) {
      assert.equal((await listQuestions({ textbook, source: "minna", lesson })).length, 5);
    }
    assert.equal((await listQuestions({ from: 2, to: 4, version: 2 })).length, 15);
    assert.equal((await listQuestions({ q: "おなまえ" })).length, 1);
    await updateCustom(Question, custom.id, { topic: "test" });
    await updateCustom(Question, custom.id, { isActive: false });
    assert.equal((await Question.findById(custom.id)).topic, "test");
    const body = { textbook, lessons: "all", source: "all", shuffle: true, limit: "all" };
    const session = await createSession(body);
    assert.equal(session.questions.length, 125);
    const auth = "Bearer " + session.accessToken;
    await cancelSession(session.sessionId, auth);
    assert.equal((await getSession(session.sessionId, auth)).status, "cancelled");
    await assert.rejects(completeSession(session.sessionId, auth), { status: 409 });
    await Question.collection.insertOne({ textbook, lesson: 26, question: { jp: 42 }, isActive: true });
    await assert.rejects(createSession({ ...body, lessons: [26] }), { status: 422 });
  });
