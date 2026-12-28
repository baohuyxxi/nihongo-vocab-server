import { randomUUID } from "node:crypto";
import KaiwaDialogue from "../models/KaiwaDialogue.js";
import KaiwaQuestion from "../models/KaiwaQuestion.js";
import { fail, objectId } from "./kaiwa.service.js";

const dialogueFields = ["textbook", "lesson", "title", "description", "level", "source", "speakers", "lines", "rolePlay", "isActive"];
const questionFields = [
  "textbook", "lesson", "source", "dialogueId", "sourceLineId", "question",
  "suggestedAnswers", "grammarTags", "vocabularyTags", "difficulty", "explanation",
  "topic", "version", "followUps", "order", "audioUrl", "isActive",
];

export function validateKaiwaContent(model, data) {
  const fields = model === KaiwaDialogue ? dialogueFields : questionFields;
  if (!data || typeof data !== "object" || Array.isArray(data) ||
      Object.keys(data).some((key) => !fields.includes(key))) {
    fail(400, "Expected a JSON object containing only Kaiwa content fields");
  }
  if (Object.hasOwn(data, "lesson") && (!Number.isSafeInteger(data.lesson) || data.lesson < 1)) {
    fail(400, "Lesson must be a positive integer");
  }
  if (Object.hasOwn(data, "isActive") && typeof data.isActive !== "boolean") {
    fail(400, "isActive must be boolean");
  }
  if (data.dialogueId != null) objectId(data.dialogueId);
  for (const key of ["followUps", "speakers", "lines", "suggestedAnswers", "grammarTags", "vocabularyTags"]) {
    if (Object.hasOwn(data, key) && !Array.isArray(data[key])) fail(400, "Expected an array for " + key);
  }
  return data;
}

export async function createKaiwaContent(model, data) {
  const validated = validateKaiwaContent(model, data);
  await model.init();
  const content = model === KaiwaQuestion && validated.source === "custom" && validated.order === undefined
    ? { ...validated, order: Number.MAX_SAFE_INTEGER }
    : validated;
  return model.create(content);
}

const answerFields = { jp: 1000, reading: 1000, vi: 1500 };

export async function appendSuggestedAnswer(questionId, input, requestId) {
  const _id = objectId(questionId);
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some((field) => !Object.hasOwn(answerFields, field))) {
    fail(400, "Invalid suggested answer fields");
  }
  if (requestId !== undefined && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestId)) {
    fail(400, "Invalid idempotency key");
  }
  const answer = { id: requestId ?? randomUUID() };
  for (const [field, limit] of Object.entries(answerFields)) {
    const raw = input[field];
    const value = typeof raw === "string" ? raw.trim() : "";
    if ((raw !== undefined && typeof raw !== "string") || value.length > limit || (!value && field !== "vi")) {
      fail(400, "Invalid " + field);
    }
    if (value) answer[field] = value;
  }
  if (!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(answer.jp)) fail(400, "Invalid Japanese text");
  const reading = answer.reading.normalize("NFC");
  if (!/\p{Script=Hiragana}/u.test(reading) || /[^\p{Script=Hiragana}\p{P}\p{White_Space}\u30fc]/u.test(reading)) {
    fail(400, "Invalid Hiragana reading");
  }

  const scope = { _id, isActive: true };
  const minna = await KaiwaQuestion.findOne({ ...scope, source: "minna" }).select("version").lean();
  const capacity = minna?.version >= 2 ? 3 : 12;
  if (minna) {
    if (!answer.vi) fail(400, "Minna answers require a translation");
    answer.answerType = "natural";
  }
  const updated = await KaiwaQuestion.findOneAndUpdate({
    ...scope, ["suggestedAnswers." + (capacity - 1)]: { $exists: false }, "suggestedAnswers.id": { $ne: answer.id },
  }, { $push: { suggestedAnswers: answer } }, { new: true, runValidators: true })
    .select("suggestedAnswers").lean();
  if (updated) return { questionId: String(updated._id), answer, suggestedAnswers: updated.suggestedAnswers };

  const existing = await KaiwaQuestion.findOne(scope).select("suggestedAnswers").lean();
  if (!existing) fail(404, "Question not found");
  const previous = existing.suggestedAnswers.find(({ id }) => id === answer.id);
  if (!previous) fail(409, "Question already has " + capacity + " suggested answers");
  if (Object.keys(answerFields).some((field) => previous[field] !== answer[field])) {
    fail(409, "Idempotency key already used for a different answer");
  }
  return { questionId: String(existing._id), answer: previous, suggestedAnswers: existing.suggestedAnswers };
}

export async function bulkCreateKaiwaQuestions(input) {
  if (!input || !Array.isArray(input.questions) || Object.keys(input).length !== 1 ||
      input.questions.length < 1 || input.questions.length > 50) {
    fail(400, "Provide an object with 1 to 50 questions");
  }

  const questions = [];
  for (const [index, data] of input.questions.entries()) {
    try {
      const question = new KaiwaQuestion(validateKaiwaContent(KaiwaQuestion, data));
      if (question.isActive && !question.question?.vi) fail(400, "question.vi required");
      await question.validate();
      question.initializeTimestamps();
      questions.push(question.toObject());
    } catch (error) {
      if (!error.status && !["ValidationError", "CastError", "StrictModeError"].includes(error.name)) {
        throw error;
      }
      fail(400, "questions[" + index + "]: " + error.message);
    }
  }

  await KaiwaQuestion.init();
  try {
    await KaiwaQuestion.collection.insertMany(questions, { ordered: true });
  } catch (error) {
    const writeError = error.writeErrors?.[0];
    const confirmed = Number.isSafeInteger(writeError?.index) && !error.result?.getWriteConcernError();
    throw Object.assign(new Error(confirmed ? "Bulk insert stopped at questions[" + writeError.index + "]" :
      "Bulk insert outcome is uncertain. Check question IDs before retrying"), {
      status: confirmed && error.code === 11000 ? 409 : 500,
      details: {
        failedIndex: confirmed ? writeError.index : null,
        insertedCount: confirmed ? error.insertedCount : null,
        questionIds: questions.map(({ _id }) => _id),
      },
    });
  }
  return { insertedCount: questions.length, questions };
}

export async function updateCustom(model, id, body) {
  validateKaiwaContent(model, body);
  if (["source", "textbook", "lesson", "version"].some(key => Object.hasOwn(body, key))) {
    fail(400, "Cannot change scope");
  }
  const doc = await model.findOne({ _id: objectId(id), source: "custom" });
  if (!doc) fail(404, "Custom content not found");
  doc.set(body);
  await doc.validate();
  if (model === KaiwaDialogue) {
    const refs = await KaiwaQuestion.find({ dialogueId: doc._id }).select("sourceLineId").lean();
    if (refs.some(q => !doc.isActive || (q.sourceLineId && !doc.lines.some(l => l.id === q.sourceLineId)))) {
      fail(409, "Dialogue is referenced");
    }
  }
  return doc.save();
}
