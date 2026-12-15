import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { BSON } from "mongodb";
import { audit, withDatabase } from "./auditVocabularyCurriculum.js";
import { baseline, changeOperations, idHash, planVocabulary, projectedRows } from "./vocabularyPlan.js";

export function parseArgs(args) {
    const explicit = ["backfill", "cleanup"].includes(args[0]);
    const phase = explicit ? args.shift() : "backfill";
    if (!args.length || (args.length === 1 && args[0] === "--dry-run")) return { phase, mode: "dry-run" };
    const [confirm, action, file] = args;
    if (!explicit || args.length !== 3 || confirm !== "--apply" || !["--backup", "--rollback"].includes(action)
        || !file || file.startsWith("-")) throw new Error("Expected phase --apply (--backup|--rollback) file");
    return { phase, mode: action === "--rollback" ? "rollback" : "apply", file };
}

export function verifyRollback(snapshot, current, phase) {
    if (snapshot.phase !== phase || idHash(snapshot.rows) !== baseline) throw new Error("Invalid backup");
    const { changes, conflicts } = planVocabulary(snapshot.rows, phase);
    if (conflicts.length || !isDeepStrictEqual(current, projectedRows(snapshot.rows, changes))) {
        throw new Error("Identity drift");
    }
    return changes;
}

export async function migrate(db, client, { mode, file, phase = "backfill" }) {
    if (mode === "dry-run") {
        const result = await audit(db, undefined, mode, phase);
        if (!result.safe) throw new Error("Audit failed");
        return;
    }
    if (!["apply", "rollback"].includes(mode)) throw new Error("Invalid mode");
    const rollback = mode === "rollback";
    const snapshot = rollback ? BSON.EJSON.parse(readFileSync(file, "utf8")) : null;
    // Fail closed on standalone deployments. No nontransactional writes.
    const session = client.startSession();
    try {
        session.startTransaction({ readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
        const before = await audit(db, session, mode, phase);
        if (!before.safe) throw new Error("Audit failed");
        const rows = rollback ? snapshot.rows : before.rows;
        const changes = rollback ? verifyRollback(snapshot, before.rows, phase) : before.changes;
        if (changes.length) {
            if (!rollback) {
                writeFileSync(file, BSON.EJSON.stringify({ phase, rows }), { flag: "wx", mode: 0o600, flush: true });
            }
            const operations = changeOperations(rows, changes, rollback);
            const result = await db.collection("vocabularies").bulkWrite(operations, { session });
            const after = await audit(db, session, mode, rollback ? "backfill" : phase);
            if (!after.safe || result.modifiedCount !== changes.length ||
                !isDeepStrictEqual(after.rows, rollback ? rows : projectedRows(rows, changes)) ||
                (!rollback && after.changes.length > 0)) {
                throw new Error("Post-check failed");
            }
        }
        await session.commitTransaction();
    } catch (err) {
        if (session.inTransaction()) await session.abortTransaction();
        throw err;
    } finally {
        await session.endSession();
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const options = parseArgs(process.argv.slice(2));
    await withDatabase((db, client) => migrate(db, client, options));
}
