import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Kanji from "../models/Kanji.js";
import Word from "../models/KanjiVocabulary.js";
import Entry from "../models/KanjiCurriculumEntry.js";
import { extractKanjiFromWord } from "../services/kanjiSync.service.js";
import { YASASHI } from "../services/yasashiKanji.service.js";

const root = new URL("../../data/imports/yasashi-kanji/", import.meta.url);
const key = v => JSON.stringify([v.word, v.hiragana, v.meaning]);
// Manually compared chapter 3 glosses. Only reuse an exact existing sense.
const chapter3Glosses = new Map([
  ["箱","はこ","hộp, thùng","cái hộp"],
  ["常識","じょうしき","lẽ thường, kiến thức thông thường","kiến thức thông thường; lẽ thường"],
  ["非常に","ひじょうに","vô cùng, rất","rất, cực kỳ"],
  ["向かう","むかう","đi về phía, hướng tới","hướng đến"],
  ["表情","ひょうじょう","biểu cảm, nét mặt","nét mặt, biểu cảm"],
].map(([word,hiragana,meaning,old])=>[key({word,hiragana,meaning}),key({word,hiragana,meaning:old})]));
const text = s => typeof s === "string" && s.trim() && !s.includes("�");
const position = n => Number.isInteger(n) && n > 0 && n < 100;

export function validateLesson(book) {
  const { curriculum, chapter, lesson, groups, pages, differences } = book;
  assert(curriculum === YASASHI && position(chapter) && chapter <= 9 && position(lesson));
  assert(groups.length && !differences.length && pages > 2);
  const chars = new Set(), words = [];
  for (const [i,g] of groups.entries()) {
    assert(g.number === i+1 && position(g.number) && text(g.component) && text(g.description) && g.kanji.length);
    for (const [j,k] of g.kanji.entries()) {
      assert(k.order === j+1 && position(k.order) && /^\p{Script=Han}$/u.test(k.character) && !chars.has(k.character));
      chars.add(k.character);
      assert(position(k.strokes) && text(k.mnemonic) && k.hanViet.length && k.meanings.length);
      assert([k.hanViet,k.meanings,k.onyomi,k.kunyomi].every(a => Array.isArray(a) && a.every(text)));
      assert(k.vocabulary.length);
      for (const v of k.vocabulary) {
        assert([v.word,v.hiragana,v.meaning,v.hanViet].every(text) && v.word.includes(k.character));
        assert(v.examples.length && v.examples.every(e => text(e.jp) && text(e.vi)));
        words.push(v);
      }
    }
  }
  return { chapter,lesson,pages,groups:groups.length,kanji:chars.size,words:words.length,
    hiragana:words.filter(v=>v.hiragana).length, meanings:words.filter(v=>v.meaning).length,
    examples:words.filter(v=>v.examples.length).length, translations:words.flatMap(v=>v.examples).filter(e=>e.vi).length };
}

export function readLessons({chapter,lesson} = {}) {
  const books = readdirSync(root).filter(f=>f.endsWith(".json")).map(f=>{
    const book = JSON.parse(readFileSync(new URL(f,root)));
    assert.equal(f, `yasashi_n3_kanji_chapter_${book.chapter}_lesson_${book.lesson}.json`);
    return book;
  }).filter(b=>(!chapter || b.chapter===Number(chapter)) && (!lesson || b.lesson===Number(lesson)));
  assert(books.length);
  books.forEach(validateLesson);
  return books;
}

const readings = list => list.map(reading => ({ reading, okurigana: reading.match(/\(([^)]+)\)/)?.[1] || "" }));
const identity = v => v.reading || (v.jp ? JSON.stringify([v.jp,v.vi]) : String(v));
const models = [Kanji, Word, Entry];

export async function plan(books, session = null) {
  const collections = [];
  for (const model of models) collections.push(await model.find().session(session).lean());
  const [kanjis, words, entries] = collections;
  const chars = new Map(kanjis.map(k=>[k.kanji,k]));
  const vocab = new Map(words.map(v=>[key(v),v]));
  assert(chars.size===kanjis.length && vocab.size===words.length,"Duplicate identity");
  const changes = new Map(), conflicts = new Set();
  const stats = { created:[0,0,0], updated:[0,0,0], links:0, entryLinks:0, examples:0 };
  function create(index, data) {
    const doc = new models[index](data);
    const error = doc.validateSync();
    if (error) throw error;
    const obj = doc.toObject();
    changes.set(obj,{index,insert:true});
    stats.created[index]++;
    return obj;
  }
  function set(index, obj, field, value) {
    if (!changes.has(obj)) {
      changes.set(obj,{index,fields:{}});
      stats.updated[index]++;
    }
    obj[field]=value;
    const change=changes.get(obj);
    if (!change.insert) change.fields[field]=value;
  }
  function merge(index,obj,fields) {
    for (const [field,value] of Object.entries(fields)) {
      const old=obj[field];
      if (Array.isArray(value)) {
        const token = field==="hanViet" ? v=>v.toLowerCase() : identity;
        const seen=new Set((old || []).map(token));
        const extra=value.filter(v=>!seen.has(token(v)) && seen.add(token(v)));
        if (!extra.length) continue;
        if (field==="kanjiIds") stats.links+=extra.length;
        else if (field==="examples") stats.examples+=extra.length;
        else if (field==="vocabularyIds") stats.entryLinks+=extra.length;
        else if (old?.length) conflicts.add(obj.kanji+"."+field);
        set(index,obj,field,[...(old||[]),...extra]);
      } else if (!old) set(index,obj,field,value);
      else if (String(old).toLowerCase()!==String(value).toLowerCase())
        conflicts.add((obj.kanji || obj.word)+"."+field);
    }
  }
  function ensureChar(kanji) {
    if (!chars.has(kanji)) chars.set(kanji,create(0,{kanji}));
    return chars.get(kanji);
  }
  const touched=new Set();
  for (const book of books) {
    validateLesson(book);
    const {curriculum,chapter,lesson}=book;
    for (const {kanji,number,component,description} of book.groups) for (const k of kanji) {
      const char=ensureChar(k.character);
      merge(0,char,{hanViet:k.hanViet,meanings:k.meanings,onyomi:readings(k.onyomi),
        kunyomi:readings(k.kunyomi),mnemonic:k.mnemonic,strokes:k.strokes,jlpt:["N3"]});
      const vocabularyIds=[];
      for (const v of k.vocabulary) {
        const {word,hiragana,meaning,hanViet,examples}=v;
        let doc=vocab.get(key(v));
        if (!doc && chapter===3) doc=vocab.get(chapter3Glosses.get(key(v)));
        if (!doc) {
          if (words.some(w=>w.word===word)) conflicts.add(word+".reading/meaning");
          const _id=new mongoose.Types.ObjectId(createHash("sha256").update(YASASHI+key(v)).digest("hex").slice(0,24));
          doc=create(1,{_id,word,hiragana,meaning,wordType:"other",jlpt:["N3"],
            readings:[{reading:hiragana}],segments:[{text:word,furigana:hiragana}]});
          vocab.set(key(v),doc);
        }
        touched.add(doc);
        merge(1,doc,{hanViet,examples:examples.map(({jp,vi})=>({jp,vi})),
          kanjiIds:extractKanjiFromWord(word).map(c=>ensureChar(c)._id)});
        vocabularyIds.push(doc._id);
      }
      // Global position prevents collisions in the existing week/day unique index.
      const order=((chapter*100+lesson)*100+number)*100+k.order;
      const group={number,component,description,order:k.order};
      let entry=entries.find(e=>e.curriculum===curriculum && e.chapter===chapter && e.lesson===lesson &&
        (e.order===order || String(e.kanjiId)===String(char._id)));
      if (entry) {
        assert.equal(entry.order,order);
        assert.deepEqual(entry.group,group);
        assert.equal(String(entry.kanjiId),String(char._id));
      } else {
        entry=create(2,{curriculum,chapter,lesson,order,group,kanjiId:char._id});
        entries.push(entry);
      }
      merge(2,entry,{vocabularyIds});
    }
  }
  // Complete links on earlier imports when a character becomes available.
  for (const v of words) {
    const ids=extractKanjiFromWord(v.word).map(c=>chars.get(c)).filter(Boolean);
    if (ids.some(k=>changes.has(k))) merge(1,v,{kanjiIds:ids.map(k=>k._id)});
  }
  stats.reusedWords=touched.size-stats.created[1];
  stats.conflicts=[...conflicts];
  return {stats,changes};
}

export async function importBooks(books) {
  return mongoose.connection.transaction(async session=>{
    const {changes,stats}=await plan(books,session);
    for (const [index,model] of models.entries()) {
      const ops=[];
      for (const [doc,change] of changes) {
        if (change.index!==index) continue;
        ops.push(change.insert ? {insertOne:{document:doc}} :
          {updateOne:{filter:{_id:doc._id},update:{$set:change.fields}}});
      }
      if (ops.length) {
        const result=await model.bulkWrite(ops,{session});
        assert.equal(result.insertedCount+result.modifiedCount,ops.length);
      }
    }
    assert.equal((await plan(books,session)).changes.size,0);
    return stats;
  },{readConcern:{level:"snapshot"},writeConcern:{w:"majority"}});
}

async function main() {
  const {values:v}=parseArgs({options:{chapter:{type:"string"},lesson:{type:"string"},
    database:{type:"string"},apply:{type:"boolean"},all:{type:"boolean"},"dry-run":{type:"boolean"}}});
  assert(!v.lesson || v.chapter);
  assert(!v.apply || (v.database && !v["dry-run"] && Boolean(v.chapter)!==Boolean(v.all)));
  const books=readLessons(v);
  console.table(books.map(validateLesson));
  if (!v.database) return;
  dotenv.config({quiet:true});
  await mongoose.connect(process.env.MONGO_URI,{autoIndex:false,autoCreate:false,serverSelectionTimeoutMS:10000});
  assert.equal(mongoose.connection.name,v.database);
  for (const model of models) assert(await model.collection.countDocuments());
  console.log("dry-run",(await plan(books)).stats);
  if (v.apply) {
    await Entry.createIndexes();
    console.log("committed",await importBooks(books));
    assert.equal((await plan(books)).changes.size,0);
    console.log("Verified",v.database);
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(e=>{
    console.error("Import stopped",e.name,e.code,e.stack?.match(/importYasashiKanji.js:\d+/)?.[0]);
    process.exitCode=1;
  }).finally(()=>mongoose.disconnect());
}
