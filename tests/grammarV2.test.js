import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import express from "express";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { models, Revision } from "../src/models/GrammarV2.js";
import { merge, empty, groups, validate, publish } from "../src/services/grammarStore.js";
import { createGrammarRouter } from "../src/routes/grammarV2.routes.js";
import { search, buildIndex } from "../src/services/grammarSearch.js";

const data = Object.fromEntries(groups.map(n => [n, JSON.parse(readFileSync("data/grammar/" + n + ".json"))]));
const index = buildIndex(data);
test("Grammar integrity, references and idempotent merge", () => {
  const first = merge(empty(),data);
  assert.deepEqual(first.warnings,[]);
  assert.deepEqual(merge(first.next,data),first);
  assert.equal(data.books.flatMap(b => b.nodes).length,50);
  const patch = { items: [{ ...data.items[0], meaning:"Changed" }] };
  const updated = merge(first.next,patch);
  assert.notEqual(first.version,updated.version);
  assert.deepEqual(first.next.entries,updated.next.entries);
  assert.throws(() => merge(data,{ items:[data.items[0],data.items[0]] }));
  for (const change of [
    d => d.items.push(d.items[0]), d => d.items[0].jlpt = "N6",
    d => d.items[0].requires.push("absent"), d => d.items[0].examples[0].vi = "",
    d => d.items[0].examples[0].segments = [{text:"bad"}],
    d => d.books[0].nodes.pop(), d => d.entries[0].order = 2, d => d.entries[0].book = "unknown",
    d => d.items[0].key = { $gt: "" }
  ]) {
    const bad = structuredClone(data);
    change(bad);
    assert.throws(() => validate(bad));
  }
});

test("Grammar publish dry-run, scoped replay, order swap and rejected stale writes", async t => {
  // No connection or MongoDB operations. Only the five V2 models have a write adapter.
  const db = mongoose.connection;
  assert.equal(db.readyState,0);
  await assert.rejects(publish(data), /Unexpected database/);
  const oldName = db.name;
  db.name = "nihongo_vocab";
  t.after(() => { db.name = oldName; });
  const session = {};
  t.mock.method(db,"transaction",fn => fn(session));
  let version = "empty", writes = 0;
  const memory = empty();
  const query = getter => ({ session() { return this; }, lean: async () => structuredClone(getter()) });
  t.mock.method(Revision,"findOne",() => query(() => ({version})));
  t.mock.method(Revision,"updateOne",async (_, update) => { version = update.$set.version; });
  for (const name of groups) {
    t.mock.method(models[name],"find",() => query(() => memory[name]));
    t.mock.method(models[name],"bulkWrite",async (ops,opts) => {
      assert.equal(opts.session,session);
      writes++;
      for (const {updateOne:{filter,update}} of ops) {
        const found = memory[name].find(row => Object.entries(filter).every(([k,v]) => row[k] === v));
        if (found) Object.assign(found,update.$set);
        else memory[name].push(structuredClone(update.$set));
        if (name === "entries") {
          const slots = memory.entries.map(e => [e.book,e.node,e.order].join("/"));
          assert.equal(new Set(slots).size,slots.length);
        }
      }
    });
  }
  const dry = await publish(data,true);
  assert.equal(writes,0);
  assert.equal((await publish(data)).changes,dry.changes);
  assert.equal(writes,4);
  assert.equal((await publish(data)).changes,0);
  assert.equal(writes,4);
  const pair = data.entries.slice(0,2).map(e => ({ ...e, order:3-e.order }));
  assert.equal((await publish({entries:pair},false,dry.version)).changes,2);
  assert.equal(writes,6);
  await assert.rejects(publish(data,false,dry.version),/Version conflict/);
  await assert.rejects(publish({items:[{...data.items[0],requires:["missing"]}]}),/invalid relation/);
  assert.equal(writes,6);
});

test("Grammar search acceptance", () => {
  const cases = readFileSync("tests/fixtures/grammar-search.txt","utf8").trim().split(/\r?\n/);
  let hits = 0, expected = 0, first = 0, clear = 0;
  const errors = [];
  for (const line of cases) {
    const [q, keys] = line.split("|");
    const targets = keys.split(" ");
    const result = search(index,q).map(x => x.key);
    const ranks = targets.map(k => result.indexOf(k)+1);
    expected += targets.length;
    hits += ranks.filter(r => r && r <= 5).length;
    if (targets.length === 1) {
      clear++;
      if (ranks[0] === 1) first++;
      else errors.push([q,"rank",ranks[0],result.slice(0,3)]);
    }
    if (ranks.some(r => !r || r > 5)) errors.push([q,ranks]);
  }
  for (const [q,key] of [["静かなところです","tokoro.after"],["雨が降るそうです","sou.look"],
    ["雨が降りそうです","sou.report"],["行かなければなりません","condition.ba"]]) {
    assert(!search(index,q).some(x => x.key === key), q);
  }
  assert.equal(search(index,"今、宿題をしているところです。")[0].key,"tokoro.during");
  assert.equal(search(index,"Vたところです","exact")[0].type,"pattern");
  assert.deepEqual(search(index,""),[]);
  assert.deepEqual(search(index,".*()[]"),[]);
  const times = [];
  for (let i=0; i<10; i++) for (const line of cases) {
    const start = performance.now();
    search(index,line.split("|")[0]);
    times.push(performance.now()-start);
  }
  times.sort((a,b) => a-b);
  console.log({ queries: cases.length, hits, expected, first, clear, p95:times[Math.floor(times.length*.95)] });
  assert.deepEqual(errors,[]);
});

test("Grammar routes, cache and admin access", async t => {
  let reads = 0, version = "one";
  const store = {
    versionOf: async () => version, read: async () => { reads++; return data; },
    publish: async (patch,dryRun) => ({ dryRun, version:merge(data,patch).version })
  };
  const app = express();
  app.use(express.json());
  app.use("/api/grammar/v2",createGrammarRouter(store));
  const server = app.listen(0,"127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/grammar/v2";
  async function get(url, status = 200, options) {
    const response = await fetch(base+url,options);
    assert.equal(response.status,status,url);
    if (status !== 304) return response.json();
  }
  assert.equal((await get("/stats")).data.books,2);
  assert.equal((await get("/curricula")).data.length,2);
  assert.equal((await get("/curricula/minna-2")).data.nodes.length,25);
  assert.equal((await get("/items?lesson=46&book=minna-2&jlpt=N4&limit=2&page=2")).data[0].key,"tokoro.after");
  assert.equal((await get("/items?category=thời%20gian&lesson=46")).total,3);
  assert.equal((await get("/items?jlpt=N1")).total,0);
  assert.equal((await get("/items/must")).data.requires[0].key,"nai");
  assert.equal((await get("/comparisons/recent")).data.members.length,2);
  assert.equal((await get("/search?q=phai%20lam")).data[0].key,"must");
  assert.equal((await get("/suggest?q=bakari")).data[0].key,"bakari");
  for (const url of ["/search?q=","/search?q="+"a".repeat(251),"/items?page=-1","/items?limit=101","/items?jlpt=N7","/items?key[$ne]=x","/items/!"]) await get(url,400);
  await get("/items/nonexistent",404);
  const response = await fetch(base+"/index");
  await response.json();
  await get("/index",304,{cache:"force-cache",headers:{"If-None-Match":response.headers.get("etag")}});
  assert.equal(reads,1);
  version = "two";
  assert.equal((await get("/items")).version,"two");
  assert.equal(reads,2);
  const key = randomUUID();
  const old = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = key;
  t.after(() => { if (old === undefined) delete process.env.ADMIN_API_KEY; else process.env.ADMIN_API_KEY = old; });
  const post = { method:"POST", headers:{"Content-Type":"application/json"},body:'{"items":[{}]}' };
  await get("/admin/upsert",403,post);
  post.headers["x-admin-key"] = key;
  await get("/admin/validate",422,post);
  await get("/admin/upsert",428,post);
  post.body = JSON.stringify({items:[data.items[0]]});
  assert.equal((await get("/admin/validate",200,post)).data.dryRun,true);
  post.headers["x-dataset-version"] = version;
  assert.equal((await get("/admin/upsert",200,post)).data.dryRun,false);
});

test("Main router keeps V1 and V2 isolated and bounds JSON bodies", async t => {
  const { default: mount } = await import("../src/routes/index.js");
  const { default: Legacy } = await import("../src/models/Grammar.js");
  t.mock.method(Legacy, "findById", async () => ({key:"legacy"}));
  t.mock.method(Revision, "findOne", () => ({
    session() { return this; }, lean: async () => ({version:"fixture"})
  }));
  const app = express();
  app.use(express.json());
  mount(app);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server,"listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/grammar";
  assert.equal((await (await fetch(base + "/v2/version")).json()).data.version,"fixture");
  assert.equal((await (await fetch(base + "/legacy")).json()).data.key,"legacy");
  assert.equal((await fetch(base + "/v2")).status,404);
  for (const [body,status] of [["{",400],[JSON.stringify({bad:"x".repeat(110000)}),413]]) {
    const response = await fetch(base + "/v2/admin/upsert",{
      method:"POST", headers:{"Content-Type":"application/json"},body
    });
    assert.equal(response.status,status);
    assert.equal((await response.json()).success,false);
  }
});
