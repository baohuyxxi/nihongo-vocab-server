import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { root, fixtureRoot, readLessons, loadPOS, validateFolder, validateRow, convertRow, verifyEdition,
    normalizeRadicals, indexPOS } from "../src/scripts/yasashiVocabulary.js";
import { getJP, getJPDisplay } from "../src/services/vocab/review.helpers.js";

const positions = loadPOS();
const [sample] = JSON.parse(readFileSync(join(fixtureRoot,"chapter-01/lesson-01.json"),"utf8"));
test("26 sample payloads are valid but never pass as the complete textbook", () => {
    assert.equal(validateFolder(fixtureRoot),26);
    assert.throws(()=>validateFolder(fixtureRoot,positions),/Incomplete/);
});
test("rejects metadata, invalid fields, invalid positions and duplicate keys before casting",()=>{
    for (const field of ["unit","n3Topic","n3Order","pdfPage","originalPartOfSpeech","resolvedPartOfSpeech",
        "alternativePartsOfSpeech","classificationReason","classificationMethod","confidence","needsReview","evidence",
        "_id","example.jp","extra","__v"]) {
        assert.throws(()=>validateRow({...sample,[field]:1}),/Forbidden/);
    }
    for (const patch of [{source:"minna"},{chapter:9,lesson:3},{order:"1"},{order:0},{lesson:1.5},
        {partOfSpeech:"verb"},{partOfSpeech:"verb_g_3"},{meaning:" "},{example:null},{example:{jp:"文"}},
        {example:{...sample.example,pdfPage:3}},{example:{jp:"",vi:"x"}},{kanji:"⽂"}]) {
        assert.throws(()=>validateRow({...sample,...patch}));
    }
    const seen=new Set();
    validateRow(sample,seen);
    assert.throws(()=>validateRow(sample,seen),/Duplicate/);
});
test("limited Unicode conversion preserves punctuation, Japanese spelling and example pairing",()=>{
    assert.equal(normalizeRadicals("⽂⻑⻭⻘⺠⻄⻨⻁⻯⿊Ａ〜！"),"文長歯青民西麦虎竜黒Ａ〜！");
    assert.throws(()=>normalizeRadicals("⺀"),/Unverified/);
    const r={...positions.values().next().value,section:"Danh từ",word:"作⽂",reading:"さくぶん",
        meaning:"bài văn",hanViet:"TÁC VĂN",example:{jp:"作⽂を読みました。面白いです！",vi:"Tôi đã đọc bài văn. Hay lắm!"}};
    const out=convertRow(r,positions);
    validateRow(out);
    assert.equal(getJPDisplay(out),"作文");
    assert.equal(getJP(out),"さくぶん");
    assert.equal(out.example.jp,"作文を読みました。面白いです！");
    assert.equal(out.example.vi,r.example.vi);
    assert.equal(out.partOfSpeech,"noun");
    assert.equal(convertRow({...r,word:"ノート",reading:""},positions).defaultScript,"katakana");
    assert.throws(()=>convertRow({...r,pdfPage:0},positions));
    assert.throws(()=>indexPOS([r,r],[]));
    assert.throws(()=>indexPOS([{...r,needsReview:true}],[]));
});
test("verified edition contains every source record and rejects swapped examples or demo rows",()=>{
    const rows=readLessons(root,positions);
    assert.equal(rows.length,2033);
    assert.equal(rows.filter(v=>!Object.hasOwn(v,"partOfSpeech")).length,2);
    const fixtureExamples=new Set(readLessons(fixtureRoot).map(v=>v.example.jp));
    assert.ok(rows.every(v=>!fixtureExamples.has(v.example.jp)));
    const replaced=rows.slice();
    replaced[0]=sample;
    assert.throws(()=>verifyEdition(replaced),/differs/);
    replaced[0]={...rows[0],example:rows[1].example};
    assert.throws(()=>verifyEdition(replaced),/differs/);
});
