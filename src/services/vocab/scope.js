import { escapeRegex, parseArray } from "./review.helpers.js";

export const SOURCES = ["minna", "mimi_kara", "yasashi", "custom"];

export function positive(value) {
    return (typeof value === "number" || typeof value === "string") &&
        Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function requireValid(condition, message = "Phạm vi giáo trình không hợp lệ") {
    if (!condition) throw new RangeError(message);
}

export function scopeOptions({ source, chapter } = {}) {
    requireValid(source === undefined || SOURCES.includes(source));
    if (chapter !== undefined) {
        requireValid(source === "yasashi" && positive(chapter) && +chapter <= 9, "Chương không hợp lệ");
    }
    return { source, chapter: chapter === undefined ? undefined : Number(chapter) };
}

export function sourceFilter(options, fallback) {
    const { source = fallback, chapter } = scopeOptions(options);
    if (!source) return {};
    return chapter === undefined ? { source } : { source, chapter };
}

export function adaptIdentity(input) {
    const data = { ...input };
    for (const [old, key] of [["unit", "lesson"], ["n3Topic", "section"], ["n3Order", "order"]]) {
        if (!Object.hasOwn(data, old)) continue;
        requireValid(data.source === undefined || data.source === "mimi_kara");
        const value = data[old];
        const numeric = key !== "section";
        requireValid(numeric ? positive(value) : typeof value === "string");
        if (key in data) {
            requireValid(numeric ? positive(data[key]) && +data[key] === +value : data[key] === value,
                old + " / " + key + " conflict");
        }
        data.source = "mimi_kara";
        data[key] = numeric ? +value : value;
        delete data[old];
    }
    return data;
}

export function normalizedWord(doc) {
    if (doc?.source !== "mimi_kara") return doc;
    const { unit, n3Topic, n3Order, ...word } = doc.toObject ? doc.toObject() : doc;
    return word;
}

export function legacyWord(doc) {
    if (doc?.source !== "mimi_kara") return doc;
    const { lesson, section, order, ...rest } = normalizedWord(doc);
    return { ...rest, unit: lesson, n3Topic: section, n3Order: order };
}

export function checkNumbers(value) {
    const values = parseArray(value);
    requireValid(values.length && values.every(positive), "Số bài hoặc unit không hợp lệ");
    return values.map(Number);
}

// Fixed key order makes equivalent URL and JSON selections serialize identically.
export function location(input, partial = false) {
    requireValid(input && typeof input === "object" && !Array.isArray(input));
    input = adaptIdentity(input);
    const { source, chapter } = scopeOptions(input);
    requireValid(source);
    const { lesson, section, topic } = input;
    const result = { source };
    if (source === "yasashi") {
        requireValid(partial || chapter !== undefined);
        if (chapter !== undefined) result.chapter = chapter;
    }
    if (source !== "custom") {
        if (!partial || lesson !== undefined) {
            requireValid(positive(lesson));
            if (source === "yasashi") {
                requireValid(chapter && +lesson <= (chapter === 9 ? 2 : 3), "Bài Yasashi không hợp lệ");
            }
            result.lesson = +lesson;
        }
        if (source === "mimi_kara") {
            requireValid(lesson === undefined || +lesson <= 12);
            if (section !== undefined) {
                requireValid(typeof section === "string" && section.trim());
                result.section = section;
            }
        }
    } else if (source === "custom" && (!partial || topic !== undefined)) {
        requireValid(typeof topic === "string" && topic.trim());
        result.topic = topic.trim();
    }
    requireValid(Object.keys(input).every(key => Object.hasOwn(result, key)));
    return result;
}

export function locationFilter({ source, chapter, ...fields }) {
    return { ...sourceFilter({ source, chapter }), ...fields };
}

export function normalizeSelections(items) {
    requireValid(Array.isArray(items) && items.length > 0, "Thiếu selections");
    const keys = items.map(item => JSON.stringify(location(item)));
    return [...new Set(keys)].sort().map(key => JSON.parse(key));
}

export function reviewScope(input, lessons, units, topics, n3Topics, partsOfSpeech) {
    requireValid(!units.some(n => n > 12));
    requireValid(!(units.length || n3Topics.length) || !input.source || input.source === "mimi_kara");
    if (input.source === "mimi_kara" && lessons.length && units.length) {
        requireValid(lessons.length === units.length && lessons.every(n => units.includes(n)));
    }
    const explicit = input.selections !== undefined;
    const yasashi = input.yasashiLessons !== undefined;
    const positions = [
        ...lessons.map(lesson => ({ source: "minna", lesson })),
        ...units.map(unit => ({ source: "mimi_kara", unit })),
    ];
    if (yasashi) {
        const pairs = parseArray(input.yasashiLessons);
        requireValid(pairs.length > 0);
        for (const pair of pairs) {
            requireValid(/^[1-9]-[1-3]$/.test(pair));
            const [chapter, lesson] = pair.split("-").map(Number);
            positions.push({ source: "yasashi", chapter, lesson });
        }
    }
    if (explicit) requireValid(!positions.length && !topics.length && !n3Topics.length);
    const pos = { partOfSpeech: { $in: partsOfSpeech } };
    // Only use the old union when there are legacy categories to combine.
    const modern = explicit || yasashi || (positions.length && !topics.length &&
        !n3Topics.length && !partsOfSpeech.length && !input.source);
    if (modern) {
        requireValid(!topics.length && !n3Topics.length && !input.source && !input.chapter);
        const selections = normalizeSelections(explicit ? input.selections : positions);
        const selected = { $or: selections.map(locationFilter) };
        return {
            config: { selections },
            query: partsOfSpeech.length ? { $and: [selected, pos] } : selected,
        };
    }

    const options = scopeOptions(input);
    if (options.source === "yasashi") {
        for (const lesson of lessons) location({ ...options, lesson });
    }
    const clauses = [];
    if (lessons.length) clauses.push({ ...sourceFilter(options, "minna"), lesson: { $in: lessons } });
    if (units.length) clauses.push({ source: "mimi_kara", lesson: { $in: units } });
    // Legacy GET unions categories for question selection. A POS/topic clause
    // must never expand the database distractors beyond selected lessons/units.
    const positionsOnly = [...clauses];
    const other = options.source ? sourceFilter(options) : { source: { $ne: "yasashi" } };
    if (topics.length) clauses.push({ ...other, topic: { $in: topics.map(t => new RegExp("^" + escapeRegex(t) + "$", "i")) } });
    if (n3Topics.length) clauses.push({ source: "mimi_kara", section: { $in: n3Topics } });
    if (partsOfSpeech.length) clauses.push({ ...other, ...pos });
    if (!clauses.length && options.source) clauses.push(other);
    requireValid(clauses.length, "Chưa chọn phạm vi từ vựng để ôn tập");
    return {
        config: { ...options, lessons: lessons.sort((a,b) => a-b), units: units.sort((a,b) => a-b),
            topics: topics.sort(), sections: n3Topics.sort() },
        query: { $or: clauses },
        distractorQuery: positionsOnly.length && clauses.length > positionsOnly.length
            ? { $or: positionsOnly } : undefined,
    };
}
