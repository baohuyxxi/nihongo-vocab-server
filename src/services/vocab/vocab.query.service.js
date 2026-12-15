import Vocabulary from "../../models/Vocabulary.js";
import { sourceFilter, location, locationFilter, SOURCES } from "./scope.js";

function ordered(match, prefix) {
    return Vocabulary.find(match).select("-unit -n3Topic -n3Order").sort({ ...prefix, order: 1, _id: 1 }).lean();
}

export const getAllVocab = options =>
    ordered(sourceFilter(options), { lesson: 1 });

export const getVocabByLesson = (lesson, options) => {
    if (options?.source === "yasashi") location({ ...options, lesson });
    const filter = { ...sourceFilter(options, "minna"), lesson };
    return options?.source ? ordered(filter, { chapter: 1 }) : Vocabulary.find(filter);
};

export const getVocabByLessons = (lessons, options) => {
    if (options?.source === "yasashi") lessons.forEach(lesson => location({ ...options, lesson }));
    const filter = { ...sourceFilter(options, "minna"), lesson: { $in: lessons } };
    return options?.source
        ? ordered(filter, { chapter: 1, lesson: 1 })
        : Vocabulary.find(filter).sort({ lesson: 1 });
};

export const getVocabByUnit = (unit, n3Topic = "", options) => {
    if (options?.source && options.source !== "mimi_kara") throw new RangeError("Invalid unit source");
    return ordered({ source: "mimi_kara", lesson: unit, ...(n3Topic ? { section: n3Topic } : {}) }, {});
};

export const getVocabByTopic = (topics, options) =>
    Vocabulary.find({ ...sourceFilter(options), topic: { $in: topics } }).sort({ lesson: 1 });

export function getCurriculum(params) {
    const selected = location(params, true);
    return ordered(locationFilter(selected), { chapter: 1, lesson: 1 });
}

export async function getCurriculumStats(params) {
    const selection = Object.keys(params).length ? location(params, true) : null;
    const sources = selection ? [selection.source] : SOURCES;
    const facets = {};
    for (const source of [...sources, ...(selection ? [] : [null])]) {
        const match = source ? locationFilter(selection ?? { source }) :
            { $nor: SOURCES.map(s => sourceFilter({ source: s })) };
        facets[source ?? "unclassified"] = [
            { $match: match },
            { $group: {
                _id: {
                    chapter: { $ifNull: ["$chapter", null] },
                    lesson: { $ifNull: ["$lesson", null] },
                },
                count: { $sum: 1 },
            } },
            { $sort: { "_id.chapter": 1, "_id.lesson": 1 } },
        ];
    }
    const [groups] = await Vocabulary.aggregate([{ $facet: facets }]);
    return Object.entries(groups).flatMap(([key, rows]) => rows.map(row => ({
        source: key === "unclassified" ? null : key, ...row._id, count: row.count,
    })));
}
