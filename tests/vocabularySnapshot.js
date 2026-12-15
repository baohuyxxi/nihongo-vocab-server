import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { BSON } from "mongodb";
import { audit, withDatabase } from "../src/scripts/auditVocabularyCurriculum.js";

// Ignore top-level field insertion order after rollback, retain nested data and BSON types.
export function fingerprint(rows) {
    const hash = createHash("sha256");
    for (const row of rows) {
        const sorted = Object.fromEntries(Object.keys(row).sort().map(key => [key, row[key]]));
        hash.update(BSON.serialize(sorted));
    }
    return hash.digest("hex");
}

export const readRows = collection => collection.find({}, { promoteValues: false }).sort({ _id: 1 }).toArray();

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const stage = process.argv[2];
    if (!["before", "A", "B"].includes(stage)) throw new Error("Expected before, A or B");
    const dir = process.env.VOCAB_BACKUP_DIR;
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    const archiveHash = createHash("sha256").update(readFileSync(join(dir, "vocabularies.gz"))).digest("hex");
    if (manifest.archive !== archiveHash) throw new Error("Archive mismatch");
    await withDatabase(async db => {
        const result = await audit(db);
        const rows = await readRows(db.collection("vocabularies"));
        const match = result.safe && result.unknown.length === 664 && fingerprint(rows) === manifest[stage];
        console.log("Full snapshot comparison", stage, match ? "PASS" : "FAIL");
        if (!match) process.exitCode = 1;
    });
}
