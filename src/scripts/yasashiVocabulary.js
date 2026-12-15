// Offline only. No database connection, HTTP requests or CRUD calls.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { toRomaji } from "./yasashiRomaji.js";
import Vocabulary from "../models/Vocabulary.js";
import { location } from "../services/vocab/scope.js";

export const root = fileURLToPath(new URL("../../data/imports/yasashi/", import.meta.url));
export const fixtureRoot = fileURLToPath(new URL("../../tests/fixtures/yasashi/", import.meta.url));
const read = file => JSON.parse(readFileSync(file, "utf8"));
const two = n => String(n).padStart(2, "0");
const sizes = [87,75,83,78,73,76,74,77,73,73,68,73,73,76,81,83,71,83,79,76,88,90,83,88,78,74];
export const lessons = sizes.map((size,i) => {
    const chapter = Math.floor(i/3)+1, lesson = i%3+1;
    return {chapter, lesson, size, folder:"chapter-"+two(chapter), file:"lesson-"+two(lesson)+".json"};
});
const key = x => [x.source,x.chapter,x.lesson,x.order].join("/");
const allowed = new Set(["source","chapter","lesson","order","section","kanji","hiragana","katakana",
    "defaultScript","romaji","phoneticVi","meaning","hanViet","partOfSpeech","example","audio","english","image"]);
const nonempty = v => typeof v==="string" && v.trim().length>0;
const object = v => v!==null && typeof v==="object" && !Array.isArray(v);
function check(ok, msg) {
    if (!ok) throw new Error(msg);
}

// Replace only radical code points. Do not run NFKC on the sentence.
const variants = new Map(Object.entries({"⻑":"長","⻘":"青","⻄":"西","⻝":"食","⺟":"母","⺠":"民","⻁":"虎","⻭":"歯","⻨":"麦","⻯":"竜","⿊":"黒"}));
export function normalizeRadicals(text) {
    return text.replace(/[\u2e80-\u2fdf]/gu, ch => {
        const mapped = variants.get(ch) ?? ch.normalize("NFKC");
        check(mapped!==ch && /^\p{Unified_Ideograph}$/u.test(mapped),
            "Unverified radical U+"+ch.codePointAt(0).toString(16));
        return mapped;
    });
}

export function indexPOS(records, review) {
    check(isDeepStrictEqual(records.filter(r=>r.needsReview),review), "Review list mismatch");
    check(!review.length, "Resolve pending POS decisions before conversion");
    const map = new Map();
    for (const r of records) {
        const id = key(r);
        check(!map.has(id) && r.needsReview===false, "Invalid POS key "+id);
        if (r.resolvedPartOfSpeech===null) {
            check(r.evidence.dictionaryPOS==="連体詞" && ["126/81","208/74"].includes(r.pdfPage+"/"+r.order),
                "Unknown missing POS "+id);
        } else {
            check(Vocabulary.schema.path("partOfSpeech").enumValues.includes(r.resolvedPartOfSpeech), "Invalid POS "+id);
        }
        map.set(id,r);
    }
    return map;
}
export function loadPOS() {
    const map = indexPOS(read(join(root,"pos/classification.json")),read(join(root,"pos/review.json")));
    check(map.size===2033,"Incomplete classification");
    return map;
}

export function convertRow(row, positions) {
    const {source,chapter,lesson,order,section} = row;
    const pos = positions.get(key(row));
    check(pos && pos.pdfPage===row.pdfPage && pos.originalPartOfSpeech===row.originalPartOfSpeech,
        "Mismatched source row "+key(row));
    const word = normalizeRadicals(row.word);
    const reading = normalizeRadicals(row.reading);
    const hasKanji = /\p{Script=Han}/u.test(word);
    check(!hasKanji || nonempty(reading), "Missing kana "+key(row));
    // Preserve mixed kana verb spellings and printed reading variants verbatim.
    const kana = reading || word;
    const katakana = /^\p{Script=Katakana}/u.test(kana);
    return {source,chapter,lesson,order,section,kanji:hasKanji?word:"",
        hiragana:katakana?"":kana,katakana:katakana?kana:"",
        defaultScript:katakana?"katakana":"hiragana",romaji:toRomaji(kana),
        meaning:normalizeRadicals(row.meaning),hanViet:row.hanViet==="—"?"":row.hanViet,
        ...(pos.resolvedPartOfSpeech===null?{}:{partOfSpeech:pos.resolvedPartOfSpeech}),
        example:{jp:normalizeRadicals(row.example.jp),vi:normalizeRadicals(row.example.vi)},
    };
}

export function validateRow(v, seen=new Set()) {
    check(object(v),"Expected a word object");
    const id = key(v);
    check(!seen.has(id),"Duplicate key "+id);
    for (const [field,value] of Object.entries(v)) {
        check(allowed.has(field),"Forbidden field "+field+" at "+id);
        if (["chapter","lesson","order"].includes(field)) {
            check(Number.isSafeInteger(value) && value>0,"Invalid number "+id);
        } else if (field!=="example") {
            check(typeof value==="string","Expected string "+field+" at "+id);
        }
    }
    check(v.source==="yasashi" && Number.isSafeInteger(v.order),"Invalid key "+id);
    location({source:v.source,chapter:v.chapter,lesson:v.lesson});
    check(["kanji","hiragana","katakana","hanViet"].every(k=>typeof v[k]==="string")
        && nonempty(v.romaji) && /[a-z]/i.test(v.romaji),"Missing spelling or romaji "+id);
    check(nonempty(v.section) && nonempty(v.meaning) && ["hiragana","katakana"].includes(v.defaultScript)
        && nonempty(v[v.defaultScript]),"Missing content "+id);
    check(object(v.example) && Object.keys(v.example).length===2 && nonempty(v.example.jp)
        && nonempty(v.example.vi),"Invalid example "+id);
    for (const s of [...Object.values(v),v.example.jp,v.example.vi]) {
        if (typeof s==="string") check(!/[\u2e80-\u2fdf\ufffd]/u.test(s),"Unresolved Unicode "+id);
    }
    if (v.partOfSpeech==="verb_g_3") {
        check(/(する|くる|来る)$/u.test(v.kanji || v[v.defaultScript]),"Bare stem "+id);
    }
    const error = new Vocabulary(v).validateSync();
    check(!error,"Vocabulary schema failed "+id);
    seen.add(id);
}

export function validateSet(batches, positions) {
    check(batches.length===lessons.length,"Expected 26 lesson arrays");
    const seen = new Set();
    batches.forEach((batch,i)=>{
        const {chapter,lesson,size}=lessons[i];
        check(Array.isArray(batch) && batch.length>0,"Empty or invalid lesson "+(i+1));
        if (positions) check(batch.length===size,"Incomplete textbook lesson "+(i+1));
        batch.forEach((v,j)=>{
            validateRow(v,seen);
            check(v.chapter===chapter && v.lesson===lesson && v.order===j+1,"Wrong lesson or sequence "+key(v));
            if (positions instanceof Map) {
                const meta = positions.get(key(v));
                check(meta && (v.partOfSpeech??null)===meta.resolvedPartOfSpeech,"POS mismatch "+key(v));
            }
        });
    });
    return seen.size;
}
// Canonical field order prevents whitespace and JSON key order from affecting verification.
export function contentHash(rows) {
    const hash=createHash("sha256");
    for (const row of rows) {
        const pairs=Object.keys(row).sort().map(k=>[k,k==="example"?[row.example.jp,row.example.vi]:row[k]]);
        hash.update(JSON.stringify(pairs)+"\n");
    }
    return hash.digest("hex");
}
// Pinned to the verified PDF edition and reviewed POS, not to a mutable input file.
const expectedHash = "1045817b161dddf286f3f37b0776b87696f8b85de13b3d408e8dbf696f371f74";
export function verifyEdition(rows) {
    check(contentHash(rows)===expectedHash, "Content differs from verified Yasashi source");
}
export function readLessons(dir, positions) {
    const folders = readdirSync(dir).filter(f=>f.startsWith("chapter-")).sort();
    check(isDeepStrictEqual(folders,[...new Set(lessons.map(l=>l.folder))]),"Unexpected chapter layout");
    for (const folder of folders) {
        const names = readdirSync(join(dir,folder)).filter(f=>f.endsWith(".json")).sort();
        check(isDeepStrictEqual(names,lessons.filter(l=>l.folder===folder).map(l=>l.file)),"Unexpected files in "+folder);
    }
    const batches=lessons.map(l=>read(join(dir,l.folder,l.file)));
    validateSet(batches,positions);
    const rows=batches.flat();
    if (positions) verifyEdition(rows);
    return rows;
}
export function validateFolder(dir, positions) {
    return readLessons(dir,positions).length;
}

export function verifySource(rows, dir) {
    const pos=loadPOS();
    const actual=readLessons(dir,pos);
    const byKey=new Map(rows.map(r=>[key(r),r]));
    check(rows.length===actual.length && byKey.size===actual.length,"Missing or duplicate PDF positions");
    for (const record of actual) {
        const src=byKey.get(key(record));
        check(src && isDeepStrictEqual(record,convertRow(src,pos)),"PDF mismatch at "+key(record));
    }
    return actual.length;
}

export function convertBook(rows, dest) {
    const positions = loadPOS();
    check(Array.isArray(rows) && rows.length===positions.size,"Expected a complete authorized source");
    const converted = rows.map(r=>convertRow(r,positions));
    const batches = lessons.map(l=>converted.filter(v=>v.chapter===l.chapter && v.lesson===l.lesson)
        .sort((a,b)=>a.order-b.order));
    check(validateSet(batches,positions)===rows.length,"Unmatched source rows");
    verifyEdition(batches.flat());
    if (resolve(dest)!==resolve(root)) mkdirSync(dest);
    for (const {folder} of lessons) {
        check(!readdirSync(dest).includes(folder),"EEXIST: chapter folder "+folder);
    }
    lessons.forEach(({folder,file},i)=>{
        mkdirSync(join(dest,folder),{recursive:true});
        writeFileSync(join(dest,folder,file),JSON.stringify(batches[i],null,2)+"\n",{flag:"wx"});
    });
    return verifySource(rows,dest);
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
    const [mode,dir] = process.argv.slice(2);
    if (mode==="--verify-source" && dir) {
        console.log("Matched PDF positions",verifySource(JSON.parse(readFileSync(0,"utf8")),resolve(dir)));
    } else if (mode==="--convert-authorized" && dir) {
        console.log("Validated textbook records",convertBook(JSON.parse(readFileSync(0,"utf8")),resolve(dir)));
    } else if (mode==="--demo" || mode==="--book") {
        const rows=readLessons(dir?resolve(dir):mode==="--book"?root:fixtureRoot,mode==="--book"?true:undefined);
        const count=rows.length;
        for (const {chapter,lesson,folder,file} of lessons) {
            console.log(folder+"/"+file,rows.filter(v=>v.chapter===chapter && v.lesson===lesson).length);
        }
        console.log(mode, "26 lessons,", count, "validated records");
    } else throw new Error("Use --demo [dir] or --book [dir]");
}
