import { sourceFilter } from "./scope.js";
import Vocabulary from "../../models/Vocabulary.js";

export const getAllVerbs = async (options) => {
    return Vocabulary.find({
        ...sourceFilter(options),
        hiragana: { $regex: "ます$" },
    }).sort({
        lesson: 1,
        hiragana: 1,
    });
};

export const getVocabByPartOfSpeech = async (pos, options) => {
    return Vocabulary.find({ ...sourceFilter(options), partOfSpeech: pos });
};

export const countVocabByPartOfSpeech = async (pos, options) => {
    return Vocabulary.countDocuments({
        ...sourceFilter(options),
        partOfSpeech: pos,
    });
};

export const getTest = async (options) => {
    const validPartOfSpeech = [
        "noun",
        "verb_g_1",
        "verb_g_2",
        "verb_g_3",
        "adj_i",
        "adj_na",
        "adverb",
        "conjunction",
        "pronoun",
        "interjection",
        "expression",
        "counter",
        "prefix",
        "suffix",
    ];
    return Vocabulary.aggregate([
        {
            $match: {
                ...sourceFilter(options),
                partOfSpeech: {
                    $nin: validPartOfSpeech,
                },
            },
        },
        {
            $project: {
                _id: 1,
                source: 1, chapter: 1, lesson: 1, section: 1, order: 1,
                kanji: 1,
                meaning: 1,
                partOfSpeech: 1,
                hiragana: {
                    $cond: {
                        if: {
                            $eq: ["$defaultScript", "katakana"],
                        },
                        then: "$katakana",
                        else: "$hiragana",
                    },
                },
            },
        },
        {
            $sort: {
                lesson: 1,
                _id: 1,
            },
        },
        { $limit: 50 },
    ]);
};

export const getVocabWithoutImage = async (options) => {
    const filter = {
        $and: [sourceFilter(options)],
        partOfSpeech: "noun",
        $or: [
            { image: { $exists: false } },
            { image: null },
            { image: "" },
        ],
    };
    const [result] = await Vocabulary.aggregate([
        { $match: filter },
        { $sample: { size: 1 } },
    ]);
    const remaining =
        await Vocabulary.countDocuments(filter);
    return {
        result: result || null,
        remaining,
    };
};
