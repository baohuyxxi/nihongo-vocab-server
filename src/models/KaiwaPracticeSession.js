import mongoose from "mongoose";
import { assessments, boundedArray, positiveInteger, sources, textbooks } from "./kaiwaFields.js";

export const practiceSessionTtlSeconds = 30 * 24 * 60 * 60;

const objectId = mongoose.Schema.Types.ObjectId;
const answerSchema = new mongoose.Schema({
  questionId: { type: objectId, required: true },
  userAnswer: { type: String, maxlength: 1000, default: "" },
  selfAssessment: { type: String, enum: assessments, required: true },
  answeredAt: { type: Date, required: true },
}, { _id: false });

const configSchema = new mongoose.Schema({
  source: { type: String, enum: [...sources, "all"] },
  limit: mongoose.Schema.Types.Mixed,
  shuffle: Boolean,
  lessonSelection: { type: String, enum: ["selected", "all"] },
  parentSessionId: String,
}, { _id: false });

const schema = new mongoose.Schema({
  sessionId: { type: String, required: true, unique: true },
  accessKeyHash: { type: String, required: true, select: false },
  ownerId: { type: objectId, default: null },
  textbook: { type: String, enum: textbooks, required: true },
  lessons: boundedArray([positiveInteger], 1, Number.MAX_SAFE_INTEGER),
  config: configSchema,
  questionIds: boundedArray([{ type: objectId, ref: "KaiwaQuestion" }], 1, Number.MAX_SAFE_INTEGER),
  questions: boundedArray([mongoose.Schema.Types.Mixed], 1, Number.MAX_SAFE_INTEGER),
  currentIndex: { type: Number, default: 0, min: 0 },
  answers: boundedArray([answerSchema], 0, Number.MAX_SAFE_INTEGER),
  status: { type: String, enum: ["in_progress", "completed", "cancelled"], default: "in_progress" },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null },
}, { optimisticConcurrency: true });

schema.index({ startedAt: 1 }, { expireAfterSeconds: practiceSessionTtlSeconds });
export default mongoose.model("KaiwaPracticeSession", schema);
