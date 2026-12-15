import { createHash } from "node:crypto";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { MongoClient, ObjectId } from "mongodb";
import dotenv from "dotenv";
import { readLessons, root, fixtureRoot, validateRow } from "./yasashiVocabulary.js";
import { location } from "../services/vocab/scope.js";

const identity = v => JSON.stringify([v.source,v.chapter,v.lesson,v.order]);
// Same ID as yasashiEntry in vocab.crud.service.js.
export const yasashiId = v => new ObjectId(createHash("sha256").update(identity(v)).digest("hex").slice(0,24));

export function options(args) {
    const {values:v}=parseArgs({args,options:{
        dir:{type:"string"},chapter:{type:"string"},lesson:{type:"string"},
        database:{type:"string"},demo:{type:"boolean"},apply:{type:"boolean"},
        "dry-run":{type:"boolean"},all:{type:"boolean"}
    }});
    if (new Set(args.filter(a=>a.startsWith("--")).map(a=>a.split("=")[0])).size!==args.filter(a=>a.startsWith("--")).length)
        throw new Error("Repeated option");
    if (v.all && v.chapter!==undefined || v.lesson!==undefined && v.chapter===undefined)
        throw new Error("Choose --all, --chapter N, or --chapter N --lesson M");
    for (const field of ["chapter","lesson"]) {
        if (v[field]!==undefined) {
            if (!/^[1-9]$/.test(v[field])) throw new Error("Invalid "+field);
            v[field]=Number(v[field]);
        }
    }
    if (v.chapter) location({source:"yasashi",chapter:v.chapter,lesson:v.lesson??1});
    if (v.apply && (v["dry-run"] || v.demo || !v.database || !(v.all || v.chapter)))
        throw new Error("Write requires validated book, explicit scope and --database");
    if (v.demo && v.database!==undefined) throw new Error("Demo mode is offline only");
    if (v.database!==undefined && !v.database.trim()) throw new Error("Missing database name");
    return v;
}

export function selectRows(rows,{chapter,lesson}) {
    const selected=rows.filter(r=>(!chapter || r.chapter===chapter) && (!lesson || r.lesson===lesson));
    if (!selected.length) throw new Error("No records in scope");
    return selected;
}

function compare(rows, stored) {
    const wanted=new Map(rows.map(r=>[identity(r),r]));
    const seen=new Set();
    for (const doc of stored) {
        const {_id,createdAt,updatedAt,__v,...body}=doc;
        const id=identity(body);
        if (!wanted.has(id)) throw new Error("ID collision");
        if (seen.has(id)) throw new Error("Multiple existing documents at "+id);
        if (!isDeepStrictEqual(wanted.get(id),body)) throw new Error("Content conflict at "+id);
        seen.add(id);
    }
    return rows.filter(r=>!seen.has(identity(r)));
}

// Locate legacy/manual inserts by position too, even if they used random ObjectIds.
export async function importRows(db,rows,{apply=false}={}) {
    const keys=new Set();
    for (const row of rows) validateRow(row,keys);
    if (!rows.length) throw new Error("Empty batch");
    const coll=db.collection("vocabularies");
    const groups=new Map();
    for (const row of rows) {
        const k=row.chapter+"/"+row.lesson;
        if (!groups.has(k)) groups.set(k,{source:"yasashi",chapter:row.chapter,lesson:row.lesson,order:{$in:[]}});
        groups.get(k).order.$in.push(row.order);
    }
    const filter={$or:[...groups.values(),{_id:{$in:rows.map(yasashiId)}}]};
    const execute=async session=>{
        const legacy=await coll.findOne({$or:[
            {unit:{$exists:true}},{n3Order:{$exists:true}},{n3Topic:{$exists:true}},
            {lesson:{$exists:true},source:null}
        ]},{session,projection:{_id:1}});
        if (legacy && apply) throw new Error("Finish vocabulary migration before import");
        const find=()=>coll.find(filter,{session}).toArray();
        const missing=compare(rows,await find());
        if (apply && missing.length) {
            const now=new Date();
            const ops=missing.map(r=>({
                updateOne:{
                    filter:{source:r.source,chapter:r.chapter,lesson:r.lesson,order:r.order},
                    update:{$setOnInsert:{...r,_id:yasashiId(r),createdAt:now,updatedAt:now,__v:0}},
                    upsert:true
                }
            }));
            const result=await coll.bulkWrite(ops,{session,ordered:true});
            if (result.upsertedCount!==missing.length || result.modifiedCount!==0)
                throw new Error("Unexpected upsert count");
            if (compare(rows,await find()).length) throw new Error("Import post-check failed");
        }
        return {selected:rows.length,unchanged:rows.length-missing.length,
            pending:apply?0:missing.length,inserted:apply?missing.length:0,legacyDetected:!!legacy};
    };
    if (!apply) return execute(undefined);
    return db.client.withSession(session=>session.withTransaction(()=>execute(session),
        {readConcern:{level:"snapshot"},writeConcern:{w:"majority"}}));
}

async function main(args) {
    const v=options(args);
    const selected=selectRows(readLessons(v.dir??(v.demo?fixtureRoot:root),!v.demo),v);
    if (!v.database) {
        console.log({mode:"offline dry-run",selected:selected.length,inserted:0});
        return;
    }
    dotenv.config({quiet:true});
    if (!process.env.MONGO_URI) throw new Error("Missing connection configuration");
    const client=new MongoClient(process.env.MONGO_URI,{serverSelectionTimeoutMS:10000});
    try {
        const db=client.db();
        if (db.databaseName!==v.database) throw new Error("Database mismatch");
        await client.connect();
        if (!await db.listCollections({name:"vocabularies"},{nameOnly:true}).hasNext())
            throw new Error("Vocabulary collection missing");
        console.log({mode:v.apply?"apply":"database dry-run",...await importRows(db,selected,v)});
    } finally {
        await client.close();
    }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2)).catch(error=>{
        const safe=/^(Content conflict|Multiple existing|Finish vocabulary|Database mismatch|Write requires|Demo mode|Incomplete textbook|Invalid |Unexpected |Missing |ID collision|Choose |Repeated option|Vocabulary collection)/;
        console.error("Import stopped",error.constructor===Error && safe.test(error.message)?error.message:error.name);
        process.exitCode=1;
    });
}
