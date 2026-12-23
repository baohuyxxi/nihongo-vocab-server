import mongoose from "mongoose";

const { Schema } = mongoose;

const yasashi = function () { return this.curriculum === "yasashi-n3-kanji"; };
const legacy = function () { return !yasashi.call(this); };
const ordinal = { type: Number, min: 1, validate: Number.isInteger, required: true };

const KanjiCurriculumEntrySchema = new Schema(
  {
    curriculum: {
      type: String,
      required: true,
      trim: true,
      default: "sou-matome-n3-kanji",
      index: true,
    },
    week: {
      type: Number,
      required: legacy,
      min: 1,
      max: 6,
    },
    day: {
      type: Number,
      required: legacy,
      min: 1,
      max: 7,
    },
    chapter: { ...ordinal, max: 9, required: yasashi },
    lesson: { ...ordinal, required: yasashi },
    group: {
      type: new Schema({
        number: ordinal, component: { type: String, required: true },
        description: { type: String, required: true }, order: ordinal
      }, { _id: false }),
      required: yasashi
    },
    order: {
      type: Number,
      required: true,
      min: 1,
    },
    kanjiId: {
      type: Schema.Types.ObjectId,
      ref: "Kanji",
      required: yasashi,
      default: null,
    },
    vocabularyIds: [
      {
        type: Schema.Types.ObjectId,
        ref: "KanjiVocabulary",
      },
    ],
  },
  {
    timestamps: true,
  }
);

KanjiCurriculumEntrySchema.index(
  { curriculum: 1, week: 1, day: 1 },
  { name: "curriculum_week_day_idx" }
);

KanjiCurriculumEntrySchema.index(
  { curriculum: 1, week: 1, day: 1, order: 1 },
  { unique: true, name: "curriculum_position_unique_idx" }
);

KanjiCurriculumEntrySchema.index(
  { curriculum: 1, chapter: 1, lesson: 1, "group.number": 1, "group.order": 1 },
  { unique: true, partialFilterExpression: { curriculum: "yasashi-n3-kanji" } }
);

const KanjiCurriculumEntry = mongoose.model(
  "KanjiCurriculumEntry",
  KanjiCurriculumEntrySchema
);

export default KanjiCurriculumEntry;
