import KaiwaDialogue from "../models/KaiwaDialogue.js";
import KaiwaQuestion from "../models/KaiwaQuestion.js";
import { fail, objectId } from "./kaiwa.service.js";

const dialogueFields = ["textbook", "lesson", "title", "description", "level", "source", "speakers", "lines"];
const questionFields = [
  "textbook", "lesson", "source", "dialogueId", "sourceLineId", "question",
  "suggestedAnswers", "grammarTags", "vocabularyTags", "difficulty", "explanation",
  "order", "audioUrl", "isActive",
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
  for (const key of ["speakers", "lines", "suggestedAnswers", "grammarTags", "vocabularyTags"]) {
    if (Object.hasOwn(data, key) && !Array.isArray(data[key])) fail(400, "Expected an array for " + key);
  }
  return data;
}

export async function createKaiwaContent(model, data) {
  const validated = validateKaiwaContent(model, data);
  await model.init();
  return model.create(validated);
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
