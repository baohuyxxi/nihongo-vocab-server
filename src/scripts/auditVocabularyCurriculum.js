import { MongoClient } from "mongodb";
import dotenv from "dotenv";
import { pathToFileURL } from "node:url";
import { baseline, idHash, planVocabulary } from "./vocabularyPlan.js";

export async function withDatabase(task) {
    dotenv.config({ quiet: true });
    let client;
    try {
        client = new MongoClient(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000, retryWrites: false });
        await client.connect();
        await task(client.db(), client);
    } catch (error) {
        console.error("Curriculum operation stopped", error.name, error.code ?? "");
        process.exitCode = 1;
    } finally {
        await client?.close();
    }
}

export async function audit(db, session, mode = "audit", phase = "backfill") {
    const vocabulary = db.collection("vocabularies");
    const rows = await vocabulary.find({}, { session, projection: {
        section: 1, lesson: 1, unit: 1, source: 1, chapter: 1, topic: 1, n3Topic: 1, order: 1, n3Order: 1,
    } }).toArray();
    rows.sort((a, b) => String(a._id).localeCompare(String(b._id)));
    const ids = new Set(rows.map(v => String(v._id)));
    const links = { history: 0, questions: 0, candidates: 0, broken: 0 };
    function check(id, kind) {
        links[kind]++;
        if (!ids.has(String(id))) links.broken++;
    }
    for await (const h of db.collection("reviewhistories").find({}, { session, projection: { vocabIds: 1 } })) {
        for (const id of h.vocabIds ?? []) check(id, "history");
    }
    for await (const c of db.collection("quizdistractorcaches").find({}, { session, projection: {
        vocabId: 1, "candidates.vocabId": 1, "candidates.source": 1,
    } })) {
        check(c.vocabId, "questions");
        for (const item of c.candidates ?? []) {
            if (item.source === "database" || item.vocabId != null) check(item.vocabId, "candidates");
        }
    }
    const { changes, conflicts, unknown } = planVocabulary(rows, phase);
    const count = fn => rows.filter(fn).length;
    const mimi = v => v.unit != null || v.source === "mimi_kara";
    const matchesBaseline = rows.length === 3719 && idHash(rows) === baseline &&
        count(v => !mimi(v) && v.lesson != null) === 2175 && count(mimi) === 880 &&
        count(v => mimi(v) && v.topic != null) === 50 &&
        count(v => mimi(v) && (v.n3Topic ?? v.section) != null) === 10;
    console.log(JSON.stringify({
        mode, phase, total: rows.length, matchesBaseline, links,
        unitWithTopic: count(v => v.unit != null && v.topic != null),
        unitWithN3Topic: count(v => v.unit != null && v.n3Topic != null),
        changes: changes.length, conflicts: conflicts.length, unclassified: unknown.length,
        minna: changes.filter(x => x.patch.source === "minna").length,
        mimi_kara: changes.filter(x => x.patch.source === "mimi_kara").length,
        copySection: changes.filter(x => x.patch.section !== undefined).length,
        copyOrder: changes.filter(x => x.patch.order !== undefined).length,
    }));
    if (unknown.length || conflicts.length) {
        console.log(JSON.stringify({ unclassifiedSample: unknown.slice(0, 3), conflictIds: conflicts.slice(0, 10) }));
    }
    return { rows, changes, unknown, conflicts, safe: matchesBaseline && !conflicts.length && !links.broken };

}


if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await withDatabase(async db => {
        const result = await audit(db);
        if (process.argv.includes("--list-unclassified")) console.log(JSON.stringify(result.unknown));
        if (!result.safe) process.exitCode = 1;
    });
}
