import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import mongoose from "mongoose";
import express from "express";
import router from "../src/routes/vocab.routes.js";
import { MongoClient } from "mongodb";
import { audit, withDatabase } from "../src/scripts/auditVocabularyCurriculum.js";
import { migrate } from "../src/scripts/migrateVocabularyCurriculum.js";
import { projectedRows, planVocabulary } from "../src/scripts/vocabularyPlan.js";

test("transactional migration on disposable replica using read-only identity projection", {
    skip: process.env.VOCAB_TEST_REPLICA !== "1",
}, async t => {
    let fixture;
    await withDatabase(async db => {
        const result = await audit(db);
        assert.ok(result.safe);
        fixture = result.rows;
    });
    assert.ok(fixture);
    const dir = mkdtempSync(join(tmpdir(), "vocab-replica-"));
    const host = "127.0.0.1:27963";
    const replica = "vocab" + randomUUID().replaceAll("-", "");
    const child = spawn(process.env.MONGOD_BIN || "mongod", [
        "--dbpath", dir, "--bind_ip", "127.0.0.1", "--port", "27963",
        "--replSet", replica, "--logpath", join(dir, "mongo.log"),
    ], { windowsHide: true, stdio: "ignore" });
    const closed = once(child, "close");
    const client = new MongoClient("mongodb://" + host, { directConnection: true, serverSelectionTimeoutMS: 8000 });
    const admin = client.db("admin");
    let server;
    t.after(async () => {
        server?.close();
        await mongoose.disconnect();
        await client.close();
        if (child.exitCode === null) child.kill();
        await closed;
        rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
    });
    await client.connect();
    const opts = await admin.command({ getCmdLineOpts: 1 });
    assert.ok(opts.argv.includes(replica) && opts.argv.includes(dir));
    await admin.command({ replSetInitiate: { _id: replica, members: [{ _id: 0, host }] } });
    for (let i = 0; i < 100 && !(await admin.command({ hello: 1 })).isWritablePrimary; i++) await delay(100);
    const db = client.db(replica);
    await mongoose.connect("mongodb://" + host + "/" + replica, {
        directConnection: true, autoIndex: false, autoCreate: false,
    });
    const app = express();
    app.use("/api/vocab", router);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    async function get(path) {
        const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/vocab" + path);
        assert.equal(res.status, 200);
        return (await res.json()).data;
    }
    const words = db.collection("vocabularies");
    await words.insertMany(fixture.map((row, i) => ({
        ...row, meaning: "fixture" + i, example: { jp: "例" }, createdAt: new Date(i), updatedAt: new Date(i + 1),
    })));
    const id = fixture[0]._id;
    await db.collection("reviewhistories").insertOne({ vocabIds: [id] });
    await db.collection("quizdistractorcaches").insertOne({ vocabId: id, candidates: [{ vocabId: id }] });
    const read = () => words.find().sort({ _id: 1 }).toArray();
    const original = await read();
    const run = (phase, mode = "apply") => migrate(db, client, { phase, mode, file: join(dir, phase + ".json") });
    await assert.rejects(run("cleanup", "dry-run"), /Audit failed/);
    await run("backfill", "dry-run");
    assert.deepEqual(await read(), original);
    await run("backfill");
    await run("backfill");
    const filled = await read();
    assert.deepEqual(filled, projectedRows(original, planVocabulary(original).changes));
    const mimi = original.filter(v => v.unit);
    assert.equal(mimi.length, 880);
    const verify = async () => {
        const old = await get("/unit?unit=11&n3Topic=" + encodeURIComponent("料理の動詞"));
        const current = await get("/curriculum?source=mimi_kara&lesson=11&section=" + encodeURIComponent("料理の動詞"));
        assert.equal(old.length, 10);
        assert.deepEqual(old.map(v => [v._id, v.unit, v.n3Order]), current.map(v => [v._id, v.lesson, v.order]));
        assert.ok(old.every(v => !("lesson" in v)));
        assert.ok(current.every(v => !("unit" in v) && !("n3Topic" in v) && !("n3Order" in v)));
        const minna = await get("/lesson/1");
        assert.equal(minna.length, original.filter(v => v.lesson === 1).length);
        assert.ok(minna.every(v => v.source === "minna"));
        const rows = await words.find({ source: "mimi_kara" }).sort({ order: 1 }).toArray();
        assert.deepEqual(rows.map(v => [v._id, v.lesson, v.order, v.section, v.topic]),
            mimi.sort((a,b) => a.n3Order - b.n3Order).map(v => [v._id, v.unit, v.n3Order, v.n3Topic, v.topic]));
    };
    await verify();
    await run("cleanup", "dry-run");
    await run("cleanup");
    await run("cleanup");
    await verify();
    assert.deepEqual(await read(), filled.map(({ unit, n3Order, n3Topic, ...row }) => row));
    await assert.rejects(run("backfill", "rollback"), /Identity drift/);
    await run("cleanup", "rollback");
    assert.deepEqual(await read(), filled);
    await run("backfill", "rollback");
    assert.deepEqual(await read(), original);
    assert.equal(await db.collection("reviewhistories").countDocuments({ vocabIds: id }), 1);
    assert.equal(await db.collection("quizdistractorcaches").countDocuments({ vocabId: id }), 1);
});
