import { createHash, randomBytes, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { BSON } from "mongodb";
import { localRewrite, rewriteVersion } from "../config/kaiwaLocal.js";
import KaiwaDialogue from "../models/KaiwaDialogue.js";
import KaiwaQuestion from "../models/KaiwaQuestion.js";
import KaiwaPracticeSession, { practiceSessionTtlSeconds } from "../models/KaiwaPracticeSession.js";
import { assessments, difficulties, levels, maxQuestions, sources, textbooks } from "../models/kaiwaFields.js";

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function pickFields(input, fields) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail(400, "Expected an object");
  if (Object.keys(input).some((key) => !fields.includes(key))) fail(400, "Unexpected field");
  return input;
}

function choice(value, options, field) {
  if (!options.includes(value)) fail(400, "Invalid " + field);
  return value;
}

function integer(value, field, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) value = Number(value);
  if (!Number.isSafeInteger(value) || value < 1 || value > max) fail(400, "Invalid " + field);
  return value;
}

export function objectId(value) {
  if (typeof value !== "string" || !mongoose.isObjectIdOrHexString(value)) fail(400, "Invalid ObjectId");
  return value;
}

function scope(input) {
  const filter = {};
  if (input.textbook !== undefined) filter.textbook = choice(input.textbook, textbooks, "textbook");
  if (input.lesson !== undefined) filter.lesson = integer(input.lesson, "lesson");
  return filter;
}

function questionSource(source) {
  return choice(source, [...sources, "all"], "source");
}

const questionFields = "textbook lesson source dialogueId sourceLineId topic version followUps question suggestedAnswers grammarTags vocabularyTags difficulty explanation order audioUrl";

export function listDialogues(input) {
  pickFields(input, ["textbook", "lesson", "level"]);
  const filter = scope(input);
  if (input.level !== undefined) filter.level = choice(input.level, levels, "level");
  return KaiwaDialogue.find({ ...filter, isActive: { $ne: false } })
    .select("textbook lesson title description level source")
    .sort({ textbook: 1, lesson: 1 }).lean();
}

export async function getDialogue(id) {
  const dialogue = await KaiwaDialogue.findOne({ _id: objectId(id), isActive: { $ne: false } }).select("-__v").lean();
  if (!dialogue) fail(404, "Dialogue not found");
  dialogue.lines.sort((a, b) => a.order - b.order);
  return dialogue;
}

const questionSort = { textbook: 1, lesson: 1, order: 1, source: 1, _id: 1 };
const questionProjection = Object.fromEntries(questionFields.split(" ").map((field) => [field, 1]));

function activeQuestions(filter, source) {
  if (localRewrite && source !== "custom") {
    return { ...filter, isActive: true, $and: [
      { textbook: "minna_1", source: "minna", version: rewriteVersion, lesson: { $gte: 1, $lte: 25 } },
      ...(source === "all" ? [] : [{ source }]),
    ] };
  }
  return { ...filter, ...(source === "all" ? {} : { source }), isActive: true };
}

function findQuestions(filter, limit) {
  return KaiwaQuestion.find(filter).select(questionFields)
    .sort(questionSort).limit(limit).lean();
}

function parseLessons(values) {
  if (!Array.isArray(values) || values.length < 1 || values.length > 50) {
    fail(400, "Provide 1 to 50 lessons");
  }
  return [...new Set(values.map((lesson) => integer(lesson, "lesson")))];
}

export function listQuestions(input) {
  pickFields(input, ["q", "version", "topic", "from", "to", "textbook", "lesson", "lessons", "source", "difficulty", "limit"]);
  const filter = scope(input);
  if (input.lessons !== undefined) {
    if (input.lesson !== undefined || typeof input.lessons !== "string") fail(400, "Invalid lessons");
    filter.lesson = { $in: parseLessons(input.lessons.split(",")) };
  }
  if (input.from !== undefined || input.to !== undefined) {
    const min = integer(input.from, "from"), max = integer(input.to, "to");
    if (filter.lesson || max < min || max-min >= 50) fail(400, "Invalid range");
    filter.lesson = { $gte: min, $lte: max };
  }
  if (input.version !== undefined) filter.version = integer(input.version, "version");
  for (const k of ["q", "topic"]) {
    if (input[k] === undefined) continue;
    if (typeof input[k] !== "string" || !input[k].trim() || input[k].length > 100) fail(400, "Invalid " + k);
    if (k === "topic") filter.topic = input[k].trim();
    else {
      const pattern = new RegExp(input.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = ["question.jp", "question.reading", "question.vi", "topic"].map(field => ({ [field]: pattern }));
    }
  }
  if (input.difficulty !== undefined) filter.difficulty = choice(input.difficulty, difficulties, "difficulty");
  const source = questionSource(input.source ?? "all");
  return findQuestions(activeQuestions(filter, source), integer(input.limit ?? maxQuestions, "limit", maxQuestions));
}

export async function getQuestionStats(input) {
  pickFields(input, ["textbook"]);
  const textbook = choice(input.textbook, textbooks, "textbook");
  const lessons = await KaiwaQuestion.aggregate([
    { $match: activeQuestions({ textbook }, "all") },
    { $group: {
      _id: "$lesson",
      total: { $sum: 1 },
      textbookCount: { $sum: { $cond: [{ $in: ["$source", ["textbook", "minna"]] }, 1, 0] } },
      customCount: { $sum: { $cond: [{ $eq: ["$source", "custom"] }, 1, 0] } },
    } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, lesson: "$_id", total: 1, textbookCount: 1, customCount: 1 } },
  ]);
  return { textbook, totalQuestions: lessons.reduce((total, lesson) => total + lesson.total, 0), lessons };
}

export async function getQuestion(id) {
  const question = await KaiwaQuestion.findOne(activeQuestions({ _id: objectId(id) }, "all")).select(questionFields).lean();
  if (!question) fail(404, "Question not found");
  return question;
}

function keyHash(key) {
  return createHash("sha256").update(key).digest("hex");
}

function sessionData(session) {
  const {
    sessionId, textbook, lessons, questionIds, questions, currentIndex,
    answers, status, startedAt, completedAt, config,
  } = session;
  return { sessionId, textbook, lessons, questionIds, questions, currentIndex, answers, status, startedAt, completedAt, config };
}

export async function createSession(input) {
  pickFields(input, ["textbook", "lessons", "source", "limit", "shuffle"]);
  if (input.shuffle !== undefined && typeof input.shuffle !== "boolean") fail(400, "Shuffle must be boolean");
  const textbook = choice(input.textbook, textbooks, "textbook");
  const allLessons = input.lessons === "all";
  const selectedLessons = allLessons ? [] : parseLessons(input.lessons);
  const source = questionSource(input.source === undefined ? "all" : input.source);
  const limit = input.limit === "all" ? "all" : integer(input.limit ?? maxQuestions, "limit", maxQuestions);
  const shuffle = input.shuffle ?? false;
  const filter = activeQuestions({ textbook }, source);
  if (!allLessons) filter.lesson = { $in: selectedLessons };
  const lessons = allLessons
    ? await KaiwaQuestion.distinct("lesson", filter)
    : selectedLessons;
  if (lessons.some(n => !Number.isSafeInteger(n) || n < 1)) fail(422, "Invalid lesson data");
  if (allLessons) lessons.sort((a, b) => a - b);
  const size = limit === "all" ? 1001 : limit;
  const questions = shuffle
    ? await KaiwaQuestion.aggregate([
      { $match: filter }, { $sample: { size } }, { $project: questionProjection },
    ])
    : await findQuestions(filter, size);
  if (!questions.length) fail(404, "No active questions in the selected lessons");
  if (questions.length > 1000 || BSON.calculateObjectSize({ questions }) > 3500000) {
    fail(413, "Select fewer questions");
  }
  if (questions.some(q => typeof q.question?.jp !== "string" || !q.question.jp.trim() ||
      !mongoose.isObjectIdOrHexString(q._id) || !Number.isSafeInteger(q.lesson) || q.lesson < 1)) {
    fail(422, "Incomplete question in selection");
  }
  return persistSession(textbook, lessons, questions, {
    source, limit, shuffle, lessonSelection: allLessons ? "all" : "selected",
  });
}

async function persistSession(textbook, lessons, questions, config) {
  const accessToken = randomBytes(32).toString("hex");
  const session = await KaiwaPracticeSession.create({
    sessionId: randomUUID(), accessKeyHash: keyHash(accessToken), textbook, lessons, config,
    questions, questionIds: questions.map((question) => question._id),
  });
  return { ...sessionData(session), accessToken };
}

async function findSession(id, authorization, readOnly = false) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) fail(400, "Invalid session ID");
  const token = /^Bearer ([0-9a-f]{64})$/i.exec(authorization ?? "")?.[1];
  if (!token) fail(401, "Session access token required");

  const cutoff = new Date(Date.now() - practiceSessionTtlSeconds * 1000);
  const lookup = {
    sessionId: id, accessKeyHash: keyHash(token), startedAt: { $gt: cutoff },
  };
  const session = await KaiwaPracticeSession.findOne(lookup);
  if (!session && localRewrite) {
    // An old browser bookmark may still point to a pre-switch snapshot.
    // Never write to the original database or reissue old questions as a new retry.
    const original = await mongoose.connection.db.collection(KaiwaPracticeSession.collection.name)
      .findOne(lookup, { projection: readOnly ? { accessKeyHash: 0 } : { _id: 1 } });
    if (original && !readOnly) fail(409, "Previous bank session is read-only locally");
    if (original) return original;
  }
  if (!session) fail(404, "Session not found");
  return session;
}

export async function retrySession(id, authorization, input) {
  pickFields(input ?? {}, []);
  const parent = await findSession(id, authorization);
  const retryIds = new Set(parent.answers
    .filter(({ selfAssessment }) => selfAssessment === "retry")
    .map(({ questionId }) => String(questionId)));
  const questions = parent.questions.filter((question) => retryIds.has(String(question._id)));
  if (!questions.length) fail(404, "No questions marked retry");
  const lessons = [...new Set(questions.map(({ lesson }) => lesson))].sort((a, b) => a - b);
  return persistSession(parent.textbook, lessons, questions, { parentSessionId: parent.sessionId });
}

export async function getSession(id, authorization) {
  return sessionData(await findSession(id, authorization, true));
}

async function updateSession(id, authorization, apply) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const session = await findSession(id, authorization);
    if (!apply(session)) return sessionData(session);
    try {
      await session.save();
      return sessionData(session);
    } catch (error) {
      if (error.name === "DocumentNotFoundError") fail(404, "Session not found");
      if (error.name !== "VersionError") throw error;
    }
  }
  fail(409, "Session changed concurrently. Retry the request");
}

export function saveAnswer(id, authorization, input) {
  pickFields(input, ["questionId", "userAnswer", "selfAssessment"]);
  const questionId = objectId(input.questionId).toLowerCase();
  const selfAssessment = choice(input.selfAssessment, assessments, "selfAssessment");
  const userAnswer = input.userAnswer === undefined ? "" : input.userAnswer;
  if (typeof userAnswer !== "string" || userAnswer.length > 1000) fail(400, "Invalid userAnswer");

  return updateSession(id, authorization, (session) => {
    if (!session.questionIds.some((item) => String(item) === questionId)) {
      fail(400, "Question is outside this session");
    }
    const previous = session.answers.find((answer) => String(answer.questionId) === questionId);
    if (previous) {
      if (previous.selfAssessment === selfAssessment && previous.userAnswer === userAnswer) return false;
      fail(409, "An assessment already exists for this question");
    }
    if (session.status !== "in_progress") fail(409, "Session is closed");
    session.answers.push({ questionId, userAnswer, selfAssessment, answeredAt: new Date() });
    const answered = new Set(session.answers.map((answer) => String(answer.questionId)));
    const nextIndex = session.questionIds.findIndex((item) => !answered.has(String(item)));
    session.currentIndex = nextIndex === -1 ? session.questionIds.length : nextIndex;
    return true;
  });
}

export function completeSession(id, authorization, input) {
  pickFields(input ?? {}, []);
  return updateSession(id, authorization, (session) => {
    if (session.status === "completed") return false;
    if (session.status === "cancelled") fail(409, "Session cancelled");
    if (session.currentIndex !== session.questionIds.length) fail(409, "Assess every question before completing");
    session.status = "completed";
    session.completedAt = new Date();
    return true;
  });
}

export function cancelSession(id, authorization, body) {
  pickFields(body ?? {}, []);
  return updateSession(id, authorization, session => {
    if (session.status === "cancelled") return false;
    if (session.status === "completed") fail(409, "Session completed");
    session.status = "cancelled";
    return true;
  });
}
