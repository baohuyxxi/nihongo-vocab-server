import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { fingerprint, readRows } from './vocabularySnapshot.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import express from "express";
import mongoose from "mongoose";
import { BSON, MongoClient } from "mongodb";
import router from "../src/routes/vocab.routes.js";
import { withDatabase, audit } from "../src/scripts/auditVocabularyCurriculum.js";
import { projectedRows, planVocabulary } from "../src/scripts/vocabularyPlan.js";
import { verifyRollback } from "../src/scripts/migrateVocabularyCurriculum.js";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
async function checksum(collection) {
    const hash = createHash("sha256");
    for await (const raw of collection.find({}, { raw: true }).sort({ _id: 1 })) hash.update(raw);
    return hash.digest("hex");
}

test("restricted archive restore and post-cleanup HTTP rehearsal", {
    skip: process.env.VOCAB_PREFLIGHT !== "1",
}, async t => {
    const { VOCAB_BACKUP_DIR: dir, MONGOD_BIN: binary, MONGO_TOOLS_BIN: bin } = process.env;
    const archive = join(dir, "vocabularies.gz");
    const config = join(dir, "connection.yaml");
    const name = "check_" + randomUUID().replaceAll("-", "");
    const path = join(dir, name);
    mkdirSync(path);
    const host = "127.0.0.1:27964";
    const child = spawn(binary, ["--dbpath", path, "--bind_ip", "127.0.0.1", "--port", "27964",
        "--logpath", join(path, "test.log")], { windowsHide: true, stdio: "ignore" });
    const closed = once(child, "close");
    const local = new MongoClient("mongodb://" + host, { serverSelectionTimeoutMS: 10000 });
    let server;
    t.after(async () => {
        server?.close();
        await mongoose.disconnect();
        await local.close();
        if (child.exitCode === null) child.kill();
        await closed;
        rmSync(path, { recursive: true, maxRetries: 5 });
    });
    const admin = local.db("admin");
    const opts = await admin.command({ getCmdLineOpts: 1 });
    assert.ok(opts.argv.includes(path));
    const version = (await admin.command({ buildInfo: 1 })).version;
    console.log("Test server", version);
    function tool(exe, args) {
        const r = spawnSync(join(bin, exe + ".exe"), args, { windowsHide: true, encoding: "utf8", timeout: 120000 });
        // Never echo stdout, stderr or the connection file.
        if (r.status !== 0) {
            const reason = /authentication failed|unauthorized|not authorized|TLS handshake|server selection|connection refused|error parsing|unknown option|no such host|timeout|incompatible/i.exec(r.stderr || "");
            throw new Error(exe + " failed: " + (reason?.[0] ?? r.status));
        }
        return r.stdout + r.stderr;
    }
    let expected, namespace, sample, indexNames;
    await withDatabase(async db => {
        const result = await audit(db);
        assert.ok(result.safe && result.changes.length === 3055 && result.unknown.length === 664);
        const source = db.collection("vocabularies");
        assert.equal((await db.admin().command({ buildInfo: 1 })).version.split("-")[0], version);
        namespace = source.namespace;
        sample = result.rows;
        indexNames = (await source.indexes()).map(v => v.name).sort();
        expected = await checksum(source);
    });
    assert.ok(expected);
    assert.ok(/^[a-zA-Z0-9_-]+[.]vocabularies$/.test(namespace));
    const flags = ["--gzip", "--archive=" + archive];
    if (process.env.VOCAB_REUSE_ARCHIVE !== "1") {
        assert.ok(!existsSync(archive), "Use a fresh backup directory");
        writeFileSync(config, JSON.stringify({ uri: process.env.MONGO_URI }), { flag: "wx", mode: 0o600 });
        try {
            tool("mongodump", ["--config=" + config, "--db=" + namespace.split(".")[0], "--collection=vocabularies", ...flags]);
        } finally { unlinkSync(config); }
    }
    const bytes = readFileSync(archive);
    console.log("Archive bytes / SHA256", bytes.length, digest(bytes));
    const stream = gunzipSync(bytes);
    let offset = 4;
    function next() {
        const n = stream.readInt32LE(offset);
        assert.ok(n > 4 && n <= stream.length - offset);
        offset += n;
        return BSON.deserialize(stream.subarray(offset - n, offset));
    }
    next(); // archive header
    const namespaces = [];
    while (stream.readInt32LE(offset) !== -1) {
        const entry = next();
        namespaces.push(entry.db + "." + entry.collection);
    }
    assert.ok(namespaces.length === 1 && namespaces[0] === namespace);
    const args = ["--host=" + host, ...flags];
    const list = tool("mongorestore", [...args, "--dryRun", "--verbose"]);
    assert.ok(list.includes("vocabularies"));
    console.log("Archive list PASS: vocabularies only");
    tool("mongorestore", [...args, "--stopOnError", "--nsFrom=" + namespace, "--nsTo=" + name + ".vocabularies"]);
    const db = local.db(name);
    const collection = db.collection("vocabularies");
    assert.equal(await collection.countDocuments(), 3719);
    assert.deepEqual((await collection.indexes()).map(v => v.name).sort(), indexNames);
    assert.equal(await checksum(collection), expected);
    console.log("Restored 3719 raw BSON documents and index names match");
    const planA = planVocabulary(sample);
    const filled = projectedRows(sample, planA.changes);
    const planB = planVocabulary(filled, "cleanup");
    const cleaned = projectedRows(filled, planB.changes);
    assert.equal(planA.conflicts.length + planB.conflicts.length, 0);
    assert.equal(planB.changes.length, 880);
    assert.equal(planVocabulary(filled).changes.length + planVocabulary(cleaned, "cleanup").changes.length, 0);
    const a = { phase: "backfill", rows: sample };
    const b = { phase: "cleanup", rows: filled };
    assert.throws(() => verifyRollback(a, cleaned, a.phase));
    assert.throws(() => verifyRollback(b, [{ ...cleaned[0], lesson: -1 }, ...cleaned.slice(1)], b.phase));
    assert.equal(verifyRollback(b, cleaned, b.phase).length, 880);
    assert.equal(verifyRollback(a, filled, a.phase).length, 3055);
    // Build a separate fixture. Never invoke the migration writer.
    const typed = await readRows(collection);
    const typedA = projectedRows(typed, planA.changes);
    const typedB = projectedRows(typedA, planB.changes);
    const manifest = { archive: digest(bytes), before: fingerprint(typed), A: fingerprint(typedA), B: fingerprint(typedB) };
    assert.equal(new Set([manifest.before, manifest.A, manifest.B]).size, 3);
    const manifestFile = join(dir, "manifest.json");
    if (existsSync(manifestFile)) assert.deepEqual(JSON.parse(readFileSync(manifestFile, "utf8")), manifest);
    else writeFileSync(manifestFile, JSON.stringify(manifest), { flag: "wx", mode: 0o600 });
    const original = await collection.find().toArray();
    const fixture = projectedRows(projectedRows(original, planA.changes), planB.changes);
    for (const [i, doc] of fixture.entries()) {
        const { unit, n3Order, n3Topic, ...before } = original[i];
        if (unit) Object.assign(before, { source: "mimi_kara", lesson: unit, order: n3Order },
            n3Topic ? { section: n3Topic } : {});
        else if (before.lesson) before.source = "minna";
        assert.deepEqual(doc, before);
    }
    const apiDb = local.db(name + "_api");
    await apiDb.collection("vocabularies").insertMany(fixture);
    const typedFixture = apiDb.collection("typed_fixture");
    await typedFixture.insertMany(typedA);
    assert.equal(fingerprint(await readRows(typedFixture)), manifest.A);
    await apiDb.collection("clean_fixture").insertMany(typedB);
    assert.equal(fingerprint(await readRows(apiDb.collection("clean_fixture"))), manifest.B);
    await mongoose.connect("mongodb://" + host + "/" + apiDb.databaseName);
    const app = express();
    app.use(express.json());
    app.use("/api/vocab", router);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    async function api(url, body, method = body ? "POST" : "GET") {
        const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/vocab" + url,
            { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        assert.equal(res.status, 200, url);
        return res.json();
    }
    for (let i = 1; i <= 50; i++) {
        const group = (await api("/lesson/" + i)).data;
        assert.deepEqual(group.map(v => v._id).sort(), original.filter(v => v.lesson === i).map(v => String(v._id)).sort());
    }
    for (let i = 1; i <= 12; i++) {
        const old = (await api("/unit?unit=" + i)).data;
        const modern = (await api("/curriculum?source=mimi_kara&lesson=" + i)).data;
        const sorted = original.filter(v => v.unit === i).sort((x,y) => x.n3Order - y.n3Order);
        assert.deepEqual(old.map(v => [v._id,v.unit,v.n3Topic,v.n3Order,v.lesson]),
            sorted.map(v => [String(v._id),i,v.n3Topic,v.n3Order,undefined]));
        assert.deepEqual(modern.map(v => [v._id,v.lesson,v.section,v.order,v.unit]),
            sorted.map(v => [String(v._id),i,v.n3Topic,v.n3Order,undefined]));
    }
    console.log("PASS: 50 Minna lessons, 12 Mimi units, curriculum and rollback projections");
    const old = await api("/review-session?units=1,2&limit=2");
    assert.equal(old.progress.total, 258);
    assert.equal((await api("/review-session?reviewId=" + old.reviewId)).progress.reviewedVocabs, 4);
    const quiz = await api("/review-session", { selections: [{source:"minna", lesson:1},
        {source:"mimi_kara",lesson:2}], mode:"quiz", directions:["jp_vi"], limit:10 });
    assert.ok(quiz.data.questions.length && quiz.data.questions.every(q => q.choices.length === 4));
    const cache = await apiDb.collection("quizdistractorcaches").find().toArray();
    const pool = new Set(original.filter(v => v.lesson === 1 || v.unit === 2).map(v => String(v._id)));
    assert.ok(cache.length && cache.every(c => c.candidates.every(v => v.source !== "database" || pool.has(String(v.vocabId)))));
    const created = (await api("/", { unit: 2, meaning: "test", n3Order: 999 })).data;
    await api("/" + created._id, { n3Topic: "test" }, "PUT");
    await api("/bulk/save", [{ _id: created._id, unit: 3 }], "PUT");
    const item = await apiDb.collection("vocabularies").findOne({ _id: new BSON.ObjectId(created._id) });
    assert.ok(item.lesson === 3 && item.section === "test" && item.order === 999 && !("unit" in item));
    await api("/" + created._id, undefined, "DELETE");
    assert.equal(await checksum(collection), expected);
    console.log("PASS: review, resume, mixed quiz, cache scope, CRUD, bulk save");
});
