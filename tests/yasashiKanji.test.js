import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import express from "express";
import { once } from "node:events";
import { importBooks, plan, readLessons } from "../src/scripts/importYasashiKanji.js";
import { parseReviewScope, yasashiQuestions } from "../src/services/kanjiReview.service.js";
import { YASASHI as curriculum } from "../src/services/yasashiKanji.service.js";
import curriculumRouter from "../src/routes/kanjiCurriculum.routes.js";
import reviewRouter from "../src/routes/kanjiReview.routes.js";
import Entry from "../src/models/KanjiCurriculumEntry.js";
import History from "../src/models/KanjiReviewHistory.js";

const selections=[{chapter:1,lesson:2},{chapter:2,lesson:3}];
test("pair scope and both entry models", async()=>{
  assert.deepEqual(parseReviewScope({curriculum,selections}).selections,selections);
  assert.throws(()=>parseReviewScope({curriculum,selections:[]}));
  await new Entry({week:1,day:1,order:1}).validate();
  await assert.rejects(new Entry({curriculum,order:1}).validate());
  await new History({sessionKey:"test",curriculum,selections}).validate();
});
test("all lessons, directional keys, real kana and examples",()=>{
  const books=readLessons();
  const words=books.flatMap(b=>b.groups.flatMap(g=>g.kanji.flatMap(k=>k.vocabulary)))
    .map(v=>({...v,_id:new mongoose.Types.ObjectId()}));
  const dirs=["jp_vi","vi_jp"];
  const cards=yasashiQuestions(words,{mode:"flashcard",directions:dirs});
  assert.equal(new Set(cards.map(c=>c.id)).size,words.length*2);
  assert(cards.every(c=>c.back.examples[0].vi));
  const typing=yasashiQuestions(words,{mode:"typing",directions:["kanji"]});
  assert(typing.every(q=>q.answerCells.length && !/[～〜]/.test(q.correct)));
  assert.equal(typing.length,words.length);
});

// Opt in only on a disposable replica restored from the four collections.
test("restored MongoDB: Sou before/after, pilot, replay and HTTP", {
  skip:process.env.KANJI_RESTORE_TEST!=="1"
}, async t=>{
  await mongoose.connect("mongodb://127.0.0.1:27964/nihongo_vocab?directConnection=true",
    {autoIndex:false,autoCreate:false,serverSelectionTimeoutMS:3000});
  t.after(()=>mongoose.disconnect());
  assert.equal((await mongoose.connection.db.admin().command({hello:1})).setName,"kanjitest");
  const app=express();
  app.use(express.json());
  app.use("/curriculum",curriculumRouter);
  app.use("/kanji",reviewRouter);
  const server=app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  async function request(path,body) {
    const r=await fetch("http://127.0.0.1:"+server.address().port+path,body?{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
    }:{});
    const result=await r.json();
    assert.equal(r.status,200,result.message);
    return result;
  }
  async function sessions(scope,limit,allowed) {
    for (const mode of ["flashcard","quiz","typing"]) {
      const body={...scope,mode,limit,directions:allowed?["jp_vi","vi_jp"]:["jp_vi"],contentType:"vocabulary"};
      const path="/kanji/review-session";
      const first=await request(path,body);
      const items=r=>r.data.cards||r.data.questions;
      assert.equal(items(first).length,limit*body.directions.length);
      if (allowed) {
        assert.equal(new Set(items(first).map(q=>q.itemId)).size,limit);
        if(mode==="quiz") for (const q of items(first)){
          assert.equal(new Set(q.choices).size,4);
          assert(q.choices.every(a=>allowed.some(w=>(q.direction==="jp_vi"?w.meaning:w.word)===a)));
        }
      }
      const reviewId=first.reviewId;
      const ids=items(first).map(q=>q.id);
      if (allowed) assert.deepEqual(items(await request(path,{reviewId})).map(q=>q.id),ids);
      for (const [i,q] of items(first).entries()) {
        await request(path+"/complete",{reviewId,itemId:q.itemId,itemType:q.itemType,direction:q.direction});
        const resumed=await request(path,{...body,reviewId});
        if(allowed) assert.deepEqual(items(resumed).map(q=>q.id),ids.slice(i+1));
        else assert(!items(resumed).some(a=>a.id===q.id));
      }
    }
  }
  const old=async()=> (await request("/curriculum/entries?week=1&day=1")).data.map(e=>[e._id,e.vocabularyIds.map(v=>v._id)]);
  const before=await old();
  assert(before.length);
  const legacy={week:1,day:1};
  await sessions(legacy,1);
  const pilot=readLessons({chapter:2,lesson:2});
  await Entry.createIndexes();
  console.log("pilot",await importBooks(pilot));
  const query="/curriculum/entries?curriculum="+curriculum+"&chapter=2&lesson=2";
  const entries=(await request(query)).data;
  assert.deepEqual([...new Set(entries.filter(e=>e.group.component==="亻").map(e=>e.group.number))],[3,4]);
  const words=(await request(query.replace("entries","vocabulary"))).data;
  await sessions({curriculum,chapter:2,lesson:2},1,words);
  for(const book of readLessons()) await importBooks([book]);
  assert.equal((await plan(readLessons())).changes.size,0);
  assert.deepEqual((await importBooks(readLessons())).created,[0,0,0]);
  assert.deepEqual(await old(),before);
  await sessions(legacy,1);
  for (const mode of ["flashcard","quiz","typing"]) {
    const path="/kanji/review-session";
    const body={week:1,day:2,contentType:"vocabulary",mode,directions:["jp_vi"]};
    const r=await request(path,body);
    assert(r.data.total>0);
    for (const item of r.data.cards||r.data.questions) {
      await request(path+"/complete",{...item,reviewId:r.reviewId});
    }
    assert.equal((await request(path,{...body,reviewId:r.reviewId})).progress.completed,true);
  }
  assert.equal((await request("/curriculum?list=true")).data.length,2);
  console.log(JSON.stringify((await request("/curriculum?curriculum="+curriculum)).data));
  const multi="/curriculum/entries?curriculum="+curriculum+"&selections="+encodeURIComponent(JSON.stringify(selections));
  const selected=(await request(multi)).data;
  assert.deepEqual([...new Set(selected.map(e=>e.chapter+"."+e.lesson))],["1.2","2.3"]);
  await sessions({curriculum,selections},2,(await request(multi.replace("entries","vocabulary"))).data);
});
