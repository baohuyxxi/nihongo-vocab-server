import { adaptIdentity, legacyWord, normalizedWord, checkNumbers, scopeOptions } from "../services/vocab/scope.js";
import { successResponse, errorResponse } from "../utils/response.js";
import * as vocabService from "../services/vocab.service.js";

/* =========================
   BASIC VOCAB APIs
========================= */

const isValidationError = err => err instanceof RangeError || ["ValidationError", "CastError"].includes(err.name);

function adaptResponse(req, data) {
  const rows = Array.isArray(data) ? data : [data];
  const body = Array.isArray(req.body) ? req.body : [req.body];
  const mapped = rows.map((doc, i) => {
    const input = body[i];
    const legacy = input && ["unit", "n3Topic", "n3Order"].some(k => Object.hasOwn(input, k));
    if (req.path === "/unit" || legacy || (!req.query.source && !input?.source)) return legacyWord(doc);
    return normalizedWord(doc);
  });
  return Array.isArray(data) ? mapped : mapped[0];
}

function curriculumHandler(service) {
  return async (req, res) => {
    try {
      const data = await service(req.query);
      return successResponse(res, data, "Success", { total: data.length });
    } catch (err) {
      return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
    }
  };
}

export const getCurriculum = curriculumHandler(vocabService.getCurriculum);
export const getCurriculumStats = curriculumHandler(vocabService.getCurriculumStats);

export const getAllVocab = async (req, res) => {
  try {
    const data = await vocabService.getAllVocab(scopeOptions(req.query));

    return successResponse(
      res,
      adaptResponse(req, data),
      "Lấy tất cả từ vựng thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const getVocabByLesson = async (req, res) => {
  try {
    const lesson = checkNumbers([req.params.lesson])[0];

    const data = await vocabService.getVocabByLesson(lesson, scopeOptions(req.query));

    return successResponse(
      res,
      adaptResponse(req, data),
      `Lấy từ vựng bài ${lesson} thành công`,
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const getVocabByLessons = async (req, res) => {
  try {
    const lessons = checkNumbers(req.query.lessons);

    const data = await vocabService.getVocabByLessons(lessons, scopeOptions(req.query));

    return successResponse(
      res,
      adaptResponse(req, data),
      "Lấy từ vựng theo nhiều bài thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const getVocabByUnit = async (req, res) => {
  try {
    const { lesson: unit, section: n3Topic = "" } = adaptIdentity(req.query);
    if (typeof n3Topic !== "string") throw new RangeError("Invalid section");
    const unitNumber = Number(unit);

    if (
      !Number.isInteger(unitNumber) ||
      unitNumber < 1 ||
      unitNumber > 12
    ) {
      return res.status(400).json({
        success: false,
        message: "Unit không hợp lệ",
      });
    }

    const data = await vocabService.getVocabByUnit(
      unitNumber,
      n3Topic, scopeOptions(req.query)
    );

    return successResponse(
      res,
      adaptResponse(req, data),
      `Lấy từ vựng Unit ${unitNumber} thành công`,
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const getVocabByTopic = async (req, res) => {
  try {
    const { topics } = req.query;

    if (!topics) {
      return errorResponse(res, "Thiếu topics");
    }

    const topicArr = topics
      .split(",")
      .map((t) => t.toLowerCase().trim());

    const data = await vocabService.getVocabByTopic(topicArr, scopeOptions(req.query));

    return successResponse(
      res,
      adaptResponse(req, data),
      "Lấy từ vựng theo topic thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

/* =========================
   REVIEW SESSION
========================= */

export const reviewSession = async (req, res) => {
  try {
    const input = req.method === "POST" ? req.body : req.query;
    if (req.method === "POST" && !input?.reviewId && !Array.isArray(input?.selections)) {
      return errorResponse(res, "Thiếu selections", 400);
    }
    const result = await vocabService.createReviewSession(input);

    if (result.error) {
      return errorResponse(res, result.error);
    }

    return successResponse(
      res,
      result.data,
      result.message,
      result.meta
    );
  } catch (err) {

    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const completeReviewVocab = async (req, res) => {
  try {
    const { reviewId, vocabId } = req.params;

    if (!reviewId) {
      return errorResponse(res, "Thiếu reviewId");
    }

    if (!vocabId) {
      return errorResponse(res, "Thiếu vocabId");
    }

    const data = await vocabService.completeReviewVocab(
      reviewId,
      vocabId
    );

    if (!data) {
      return errorResponse(
        res,
        "Review session không tồn tại hoặc đã hết hạn"
      );
    }

    return successResponse(
      res,
      adaptResponse(req, data),
      "Đã hoàn thành từ vựng"
    );
  } catch (err) {
    console.error("completeReviewVocab:", err);
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

/* =========================
   CRUD VOCAB
========================= */

export const createVocab = async (req, res) => {
  try {
    const data = await vocabService.createVocab(req.body);

    return successResponse(
      res,
      adaptResponse(req, data),
      "Thêm từ vựng thành công"
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const updateVocab = async (req, res) => {
  try {
    const data = await vocabService.updateVocab(
      req.params.id,
      req.body
    );

    return successResponse(
      res,
      adaptResponse(req, data),
      "Cập nhật từ vựng thành công"
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const deleteVocab = async (req, res) => {
  try {
    await vocabService.deleteVocab(req.params.id);

    return successResponse(
      res,
      null,
      "Xoá từ vựng thành công"
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const createManyVocab = async (req, res) => {
  try {
    if (!Array.isArray(req.body)) {
      return errorResponse(res, "Body phải là mảng từ vựng");
    }

    const data = await vocabService.createManyVocab(req.body);

    return successResponse(
      res,
      adaptResponse(req, data),
      "Thêm nhiều từ vựng thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const bulkUpdateVocab = async (req, res) => {
  try {
    await vocabService.bulkUpdateVocab(req.body);

    return successResponse(
      res,
      null,
      "Lưu tất cả từ vựng thành công"
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

/* =========================
   OTHER VOCAB APIs
========================= */

export const getAllVerbs = async (req, res) => {
  try {
    const data = await vocabService.getAllVerbs(scopeOptions(req.query));

    return res.json({
      success: true,
      total: data.length,
      data: adaptResponse(req, data),
    });
  } catch (err) {
    return res.status(isValidationError(err) ? 400 : 500).json({
      success: false,
      message: err.message,
    });
  }
};

export const getVocabByPartOfSpeech = async (req, res) => {
  try {
    const { pos } = req.params;

    const validTypes = [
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

    if (!validTypes.includes(pos)) {
      return res.status(400).json({
        success: false,
        message: "partOfSpeech không hợp lệ",
      });
    }

    const [data, total] = await Promise.all([
      vocabService.getVocabByPartOfSpeech(pos, scopeOptions(req.query)),
      vocabService.countVocabByPartOfSpeech(pos, scopeOptions(req.query)),
    ]);

    return res.status(200).json({
      success: true,
      message: "Lọc từ vựng theo partOfSpeech thành công",
      total,
      data: adaptResponse(req, data),
    });
  } catch (err) {
    return res.status(isValidationError(err) ? 400 : 500).json({
      success: false,
      message: err.message,
    });
  }
};

export const getTest = async (req, res) => {
  try {
    const data = await vocabService.getTest(scopeOptions(req.query));

    return successResponse(
      res,
      adaptResponse(req, data),
      "Lấy 50 từ vựng chưa có hoặc có loại từ không hợp lệ thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message, isValidationError(err) ? 400 : 500);
  }
};

export const getVocabWithoutImage = async (req, res) => {
  try {
    const { result, remaining } =
      await vocabService.getVocabWithoutImage(scopeOptions(req.query));

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Không còn danh từ nào chưa có ảnh",
        data: null,
        remaining: 0,
      });
    }

    return res.json({
      success: true,
      message: "Lấy từ vựng chưa có ảnh thành công",
      data: adaptResponse(req, result),
      remaining,
    });
  } catch (err) {
    console.error("getVocabWithoutImage:", err);

    return res.status(isValidationError(err) ? 400 : 500).json({
      success: false,
      message: "Lỗi server",
      error: err.message,
    });
  }
};