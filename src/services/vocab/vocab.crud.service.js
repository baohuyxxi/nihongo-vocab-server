import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import Vocabulary from "../../models/Vocabulary.js";
import { adaptIdentity, positive, location, scopeOptions } from "./scope.js";

const identity = ["source", "chapter", "lesson", "order", "section"];

function checkShape(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        Object.keys(data).some(k => k.startsWith("$") || k.includes("."))) {
        throw new RangeError("Dữ liệu từ vựng không hợp lệ");
    }
}

function validateIdentity(data) {
    checkShape(data);
    scopeOptions(data);
    if ("order" in data && !positive(data.order)) throw new RangeError("order không hợp lệ");
    if (data.lesson !== undefined && !positive(data.lesson)) throw new RangeError("Invalid lesson");
    if (data.section !== undefined && typeof data.section !== "string") throw new RangeError("Invalid section");
    if (data.source && data.source !== "custom") {
        location({ source: data.source, lesson: data.lesson,
            ...(data.chapter === undefined ? {} : { chapter: data.chapter }) });
    }
}

function normalize(input, create = false) {
    checkShape(input);
    const data = adaptIdentity(input);
    if (create && data.source === undefined && "lesson" in data) data.source = "minna";
    return data;
}

async function validateEdits(rows) {
    rows.forEach(checkShape);
    const ids = rows.filter(row => identity.some(k => k in row)).map(row => row._id);
    if (!ids.length) return;
    const existing = await Vocabulary.find({ _id: { $in: ids } }).select(identity.join(" ")).lean();
    const state = new Map(existing.map(v => [String(v._id), v]));
    for (const row of rows) {
        const current = state.get(String(row._id));
        if (current?.source && row.source && current.source !== row.source) throw new RangeError("Source conflict");
        if (current && !current.source && row.lesson !== undefined && !row.source) row.source = "minna";
        if (current) validateIdentity(Object.assign(current, row));
        else validateIdentity(row);
    }
}

export const createVocab = async (data) => {
    data = normalize(data, true);
    validateIdentity(data);
    return Vocabulary.create(data);
};

export const updateVocab = async (id, data) => {
    data = normalize(data);
    data._id = id;
    await validateEdits([data]);
    delete data._id;
    return Vocabulary.findByIdAndUpdate(id, data, { new: true, runValidators: true });
};

export const deleteVocab = id => Vocabulary.findByIdAndDelete(id);

// A book position is stable across retries. Without order, only identical input
// can be recognized. Never replace an existing word on a key collision.
async function yasashiEntry(input) {
    const doc = new Vocabulary(input);
    try {
        await doc.validate();
    } catch (error) {
        throw new RangeError(error.message);
    }
    const data = doc.toObject({ versionKey: false });
    for (const key of ["_id", "createdAt", "updatedAt"]) delete data[key];
    const key = [data.source, data.chapter, data.lesson, data.order ?? data];
    const id = createHash("sha256").update(JSON.stringify(key)).digest("hex").slice(0, 24);
    return { id, data };
}

async function importYasashi(rows) {
    const entries = await Promise.all(rows.map(yasashiEntry));
    const pending = new Map();
    for (const { id, data } of entries) {
        if (pending.has(id) && !isDeepStrictEqual(pending.get(id), data)) {
            throw new RangeError("Trùng vị trí Yasashi với nội dung khác");
        }
        pending.set(id, data);
    }
    const stored = await Vocabulary.find({ _id: { $in: [...pending.keys()] } });
    const result = new Map();
    for (const doc of stored) {
        const id = String(doc._id);
        if (!isDeepStrictEqual((await yasashiEntry(doc.toObject())).data, pending.get(id))) {
            throw new RangeError("Vị trí Yasashi đã có nội dung khác");
        }
        result.set(id, doc);
        pending.delete(id);
    }
    if (pending.size) {
        const added = await Vocabulary.insertMany([...pending].map(([_id, data]) => ({ _id, ...data })));
        for (const doc of added) result.set(String(doc._id), doc);
    }
    return entries.map(({ id }) => result.get(id));
}

export const createManyVocab = async vocabs => {
    vocabs = vocabs.map(row => normalize(row, true));
    vocabs.forEach(validateIdentity);
    await Promise.all(vocabs.map(row => new Vocabulary(row).validate()));
    const yasashi = vocabs.filter(v => v.source === "yasashi");
    if (!yasashi.length) return Vocabulary.insertMany(vocabs);
    const others = vocabs.filter(v => v.source !== "yasashi");
    const imported = await importYasashi(yasashi);
    const regular = others.length ? await Vocabulary.insertMany(others) : [];
    let i = 0, j = 0;
    return vocabs.map(v => v.source === "yasashi" ? imported[i++] : regular[j++]);
};

export const bulkUpdateVocab = async (vocabs) => {
    if (!Array.isArray(vocabs)) {
        throw new Error("Dữ liệu phải là mảng từ vựng");
    }
    vocabs = vocabs.map(row => normalize(row));
    await validateEdits(vocabs);
    await Promise.all(vocabs.map(row => new Vocabulary(row).validate(Object.keys(row))));
    const allowedFields = [
        "source", "chapter", "order",
        "lesson",
        "topic",
        "section",
        "kanji",
        "hiragana",
        "katakana",
        "defaultScript",
        "romaji",
        "meaning",
        "hanViet",
        "partOfSpeech",
        "example",
        "audio",
        "phoneticVi",
        "english",
        "image",
        "video",
    ];
    const ops = vocabs.map((v) => {
        if (!v._id) {
            throw new Error("Thiếu _id của từ vựng");
        }
        const update = {};
        for (const field of allowedFields) {
            if (
                Object.prototype.hasOwnProperty.call(v, field)
            ) {
                update[field] = v[field];
            }
        }
        return {
            updateOne: {
                filter: { _id: v._id },
                update: { $set: update },
            },
        };
    });
    if (!ops.length) return null;
    return Vocabulary.bulkWrite(ops);
};
