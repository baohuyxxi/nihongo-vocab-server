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
import { MongoClient } from "mongodb";
import { createManyVocab } from "../src/services/vocab/vocab.crud.service.js";
import { importRows, options, selectRows } from "../src/scripts/importYasashi.js";
import { loadPOS, readLessons, fixtureRoot, validateSet, lessons } from "../src/scripts/yasashiVocabulary.js";
import { toRomaji } from "../src/scripts/yasashiRomaji.js";

test("kana transcription preserves long vowels, mixed scripts, boundaries and variants",()=>{
    for (const [kana,latin] of [["かくにん","kakunin"],["きっぷ","kippu"],["しんよう","shin'you"],
        ["まっちゃ","matcha"],["カーブする","kaabusuru"],["ふぁいる","fairu"],["だく・いだく","daku・idaku"]]) {
        assert.equal(toRomaji(kana),latin);
    }
    assert.throws(()=>toRomaji("未確認"));
});

test("import CLI cannot accidentally write demo, conflicting scopes or invalid lessons",()=>{
    for(const args of ["--demo --apply","--apply --all","--database foo --apply","--chapter 9 --lesson 3",
        "--all --chapter 1","--lesson 2","--dry-run --apply --all --database foo","--chapter 1 --chapter 2"]) {
        assert.throws(()=>options(args.split(" ")));
    }
    assert.ok(!options([]).apply);
});

test("import into disposable replica only", {
    skip: process.env.YASASHI_TEST_REPLICA !== "1"
}, async t => {
    const dir = mkdtempSync(join(tmpdir(), "vocab-replica-"));
    const host = "127.0.0.1:27965";
    const replica = "vocab" + randomUUID().replaceAll("-", "");
    const child = spawn(process.env.MONGOD_BIN || "mongod", [
        "--dbpath", dir, "--bind_ip", "127.0.0.1", "--port", "27965",
        "--replSet", replica, "--logpath", join(dir, "mongo.log"),
    ], { windowsHide: true, stdio: "ignore" });
    const closed = once(child, "close");
    const client = new MongoClient("mongodb://" + host, { directConnection: true, serverSelectionTimeoutMS: 8000 });
    const admin = client.db("admin");

    t.after(async () => {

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
    const db=client.db(replica);
    await mongoose.connect("mongodb://"+host+"/"+replica,{directConnection:true,autoIndex:false,autoCreate:false});
    const coll=await db.createCollection("vocabularies");
    const sample=readLessons(fixtureRoot)[0];
    const positions=loadPOS();
    const rows=[...positions.values()].map(({source,chapter,lesson,order,resolvedPartOfSpeech:pos})=>{
        const v={...sample,source,chapter,lesson,order,partOfSpeech:pos};
        if (!pos) delete v.partOfSpeech;
        if (pos==="verb_g_3") Object.assign(v,{kanji:"練習する",hiragana:"れんしゅうする",romaji:"renshuusuru"});
        return v;
    });
    validateSet(lessons.map(l=>selectRows(rows,l)),positions);
    const one=selectRows(rows,{chapter:1,lesson:1});
    const chapter=selectRows(rows,{chapter:1});
    const write={apply:true};
    assert.equal((await importRows(db,one)).pending,87);
    assert.equal(await coll.countDocuments(),0);
    const legacy=await coll.insertOne({unit:3});
    await assert.rejects(importRows(db,one,write),/migration/);
    await coll.deleteOne({_id:legacy.insertedId});
    const [byApi]=await createManyVocab([one[0]]);
    assert.equal((await importRows(db,one,write)).inserted,86);
    const after=await createManyVocab(one);
    assert.equal(String(after[0]._id),String(byApi._id));
    assert.equal(await coll.countDocuments(),87);
    assert.equal((await importRows(db,chapter,write)).inserted,158);
    assert.equal((await importRows(db,rows,write)).inserted,1788);
    const before=await coll.find().sort({_id:1}).toArray();
    assert.equal(before.length,2033);
    assert.equal((await importRows(db,rows,write)).unchanged,2033);
    await assert.rejects(importRows(db,[{...one[0],meaning:"changed"}],write),/conflict/);
    assert.deepEqual(await coll.find().sort({_id:1}).toArray(),before);
    await coll.insertOne({...one[0]});
    await assert.rejects(importRows(db,one,write),/Multiple existing/);
});
