import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Vocabulary from "../src/models/Vocabulary.js";
import { location } from "../src/services/vocab/scope.js";

const load = name => JSON.parse(readFileSync(new URL(
    "../data/imports/yasashi/pos/" + name + ".json", import.meta.url), "utf8"));
const rows = load("classification");
const valid = new Set(Vocabulary.schema.path("partOfSpeech").enumValues);
const sizes = [87,75,83,78,73,76,74,77,73,73,68,73,73,76,81,83,71,83,79,76,88,90,83,88,78,74];

test("exactly one metadata row per printed position, no copied word or example", () => {
    let index = 0;
    sizes.forEach((size,i) => {
        for (let j=1; j<=size; j++) {
            const record = rows[index++];
            const {source,chapter,lesson,order,pdfPage} = record;
            assert.deepEqual([source,chapter,lesson,order],["yasashi",1+Math.floor(i/3),1+i%3,j]);
            location({source,chapter,lesson});
            assert.ok(Number.isInteger(pdfPage) && pdfPage>=3 && pdfPage<=208);
            for (const key of ["kanji","hiragana","katakana","meaning","example","partOfSpeech","_id"]) {
                assert.ok(!(key in record));
            }
        }
    });
    assert.equal(index,2033);
    assert.equal(rows.length,index);
});

test("current schema enum, review queue, alternatives and confidence", () => {
    assert.deepEqual(load("review"),rows.filter(x => x.needsReview));
    for (const x of rows) {
        const pos = x.resolvedPartOfSpeech;
        assert.ok(x.classificationReason && x.classificationMethod && x.originalPartOfSpeech);
        assert.ok(["high","medium","low"].includes(x.confidence));
        assert.equal(typeof x.needsReview,"boolean");
        if (!pos) {
            assert.equal(pos,null);
            assert.ok(["126/81","208/74"].includes(x.pdfPage+"/"+x.order));
            assert.equal(x.evidence.dictionaryPOS,"連体詞");
            assert.equal(x.needsReview,false);
            assert.ok(!("suggestedPartOfSpeech" in x));
        } else {
            assert.ok(valid.has(pos));
            assert.equal(new Vocabulary({meaning:"test",partOfSpeech:pos}).validateSync(),undefined);
        }
        assert.equal(new Set(x.alternativePartsOfSpeech).size,x.alternativePartsOfSpeech.length);
        assert.ok(x.alternativePartsOfSpeech.every(v => valid.has(v) && v!==pos));
        if (x.originalPartOfSpeech!=="V") assert.ok(!x.alternativePartsOfSpeech.includes("verb_g_3"));
    }
});

test("conjugation evidence and contextual distinctions", () => {
    const verbs = rows.filter(x => x.originalPartOfSpeech==="V");
    assert.equal(verbs.length,477);
    for (const x of verbs) {
        const cls = x.evidence.conjugation;
        const expected = /^五段/.test(cls) ? 1 : /^[上下]一段/.test(cls) ? 2 : /^[サカ]行変格/.test(cls) ? 3 : null;
        assert.ok(expected);
        assert.equal(x.resolvedPartOfSpeech,"verb_g_"+expected);
    }
    const contextual = rows.filter(x => x.evidence.sahenContext);
    assert.equal(contextual.length,222);
    assert.equal(contextual.filter(x=>x.resolvedPartOfSpeech==="noun").length,206);
    assert.equal(contextual.filter(x=>x.resolvedPartOfSpeech==="adverb").length,15);
    assert.equal(contextual.filter(x=>x.resolvedPartOfSpeech==="adj_na").length,1);
    const group3 = rows.filter(x=>x.resolvedPartOfSpeech==="verb_g_3");
    assert.equal(group3.length,9);
    assert.ok(group3.every(x=>x.originalPartOfSpeech==="V" && !x.evidence.sahenContext));
    assert.equal(rows.filter(x=>x.needsReview).length,0);
    assert.equal(rows.filter(x=>!x.resolvedPartOfSpeech).length,2);
    const at = (page,n) => rows.find(x=>x.pdfPage===page && x.order===n).resolvedPartOfSpeech;
    assert.equal(at(180,44),"adj_na");
    assert.equal(at(180,45),"adverb");
    assert.equal(at(94,53),"verb_g_1");
    assert.equal(at(8,63),"verb_g_2");
    assert.equal(at(64,60),"noun");
    assert.equal(at(97,5),"pronoun");
    assert.equal(at(208,74),null);
    assert.equal(at(200,76),"noun");
    assert.equal(at(76,16),"noun");
    assert.equal(at(25,70),"noun");
    assert.equal(at(23,44),"adj_na");
});