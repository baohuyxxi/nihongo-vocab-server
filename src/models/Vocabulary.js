import { SOURCES } from "../services/vocab/scope.js";
import mongoose from "mongoose";

const vocabSchema = new mongoose.Schema(
    {
        source: { type: String, enum: SOURCES },
        chapter: { type: Number, min: 1, validate: Number.isSafeInteger },
        lesson: { type: Number, min: 1, validate: Number.isSafeInteger },
        order: { type: Number, min: 1, validate: Number.isSafeInteger },
        section: { type: String },
        topic: { type: String },

        // Chữ viết
        kanji: { type: String },
        hiragana: { type: String },
        katakana: { type: String },

        // Chữ hiển thị mặc định
        defaultScript: {
            type: String,
            enum: ["hiragana", "katakana"],
            default: "hiragana",
        },

        // Romaji
        romaji: { type: String },

        phoneticVi: { type: String },

        // Nghĩa tiếng Việt
        meaning: { type: String, required: true },

        // ⭐ ÂM HÁN – HÁN VIỆT
        hanViet: { type: String }, // 人 → nhân

        // Loại từ
        partOfSpeech: {
            type: String,
            enum: [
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
            ],
        },

        // Ví dụ
        example: {
            jp: String,
            vi: String,
        },

        // Audio
        audio: { type: String },
        english: { type: String },
        image: String,

        video: {
            url: String,
            public_id: String,
        },
    },
    { timestamps: true }
);

export default mongoose.model("Vocabulary", vocabSchema);
