import { createHash } from "node:crypto";

export const baseline = "c2db1964fa43964fa7e4a6d8e3594676657ca4746d474741beb2cbc6f552df9f";
export const idHash = rows => createHash("sha256")
    .update(rows.map(v => String(v._id)).sort().join(",")).digest("hex");

const legacy = ["unit", "n3Topic", "n3Order"];
const inRange = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;

export function planVocabulary(rows, phase = "backfill") {
    if (!["backfill", "cleanup"].includes(phase)) throw new Error("Invalid phase");
    const changes = [], conflicts = [], unknown = [];
    const orders = new Set();
    for (const v of rows) {
        const { _id, source } = v;
        const old = legacy.filter(k => k in v);
        const patch = {};
        let invalid = "chapter" in v || ("source" in v && !["minna", "mimi_kara", "custom"].includes(source));
        if (old.length || source === "mimi_kara") {
            const lesson = old.length ? v.unit : v.lesson;
            const order = old.length ? v.n3Order : v.order;
            invalid ||= !inRange(lesson, 12) || !inRange(order, 880) || orders.has(order);
            orders.add(order);
            const expected = { source: "mimi_kara", lesson, order };
            if ("n3Topic" in v) expected.section = v.n3Topic;
            if (old.length && "section" in v && !("n3Topic" in v)) invalid = true;
            for (const key of ["section", "n3Topic"]) {
                if (key in v && (typeof v[key] !== "string" || !v[key].trim())) invalid = true;
            }
            for (const [key, value] of Object.entries(expected)) {
                if (key in v) invalid ||= v[key] !== value;
                else patch[key] = value;
            }
        } else if ("lesson" in v) {
            invalid ||= !inRange(v.lesson, 50) || (source && source !== "minna");
            if (!source) patch.source = "minna";
        } else if (v.topic && (!source || source === "custom")) {
            if (!source) unknown.push(_id);
        } else invalid = true;
        if (invalid || (phase === "cleanup" && Object.keys(patch).length)) conflicts.push(_id);
        else if (phase === "cleanup" && old.length) {
            changes.push({ _id, patch: Object.fromEntries(old.map(k => [k, v[k]])), remove: true });
        } else if (Object.keys(patch).length) changes.push({ _id, patch });
    }
    return { changes, conflicts, unknown };
}

export function projectedRows(rows, changes) {
    const plan = new Map(changes.map(c => [String(c._id), c]));
    return rows.map(row => {
        const change = plan.get(String(row._id));
        if (!change) return row;
        const next = { ...row };
        if (change.remove) for (const k of Object.keys(change.patch)) delete next[k];
        else Object.assign(next, change.patch);
        return next;
    });
}

export function changeOperations(rows, changes, rollback = false) {
    const byId = new Map(rows.map(row => [String(row._id), row]));
    return changes.map(({ _id, patch, remove = false }) => {
        const filter = { ...byId.get(String(_id)) };
        const unset = remove !== rollback;
        const keys = Object.keys(patch);
        for (const key of keys) filter[key] = unset ? patch[key] : { $exists: false };
        const update = unset ? { $unset: Object.fromEntries(keys.map(k => [k, ""])) } : { $set: patch };
        return { updateOne: { filter, update, upsert: false } };
    });
}
