# Rà soát backend Vocabulary trước khi bổ sung Yasashi Sensei N3

**Kết luận đề xuất** — Triển khai tương thích theo D trước khi nhập dữ liệu. Chỉ chuyển sang B nếu xác minh được mỗi bản ghi có đúng một vị trí giáo trình và hai loại chủ đề không bị mất nghĩa. Nếu một ID có nhiều vị trí, ưu tiên E. Việc thêm riêng trường source chưa ngăn được lẫn bài.

**Phạm vi** — Phân tích tĩnh 73 tệp trong cây dưới đây. Đọc mã và quét tham chiếu, không nạp ứng dụng, chạy test, gọi API, kết nối MongoDB hay chạy script. Số dòng tính từ 1. Ví dụ là kết quả minh họa theo nhánh code, không phải dữ liệu production. Quy mô 9 chương, 26 bài, 2.033 từ do bên yêu cầu cung cấp.

## 1. Tổng quan kiến trúc backend

Đã xác minh theo package.json (ES modules, dev chạy nodemon src/server.js, Express ^5.2.1, Mongoose ^9.1.4), vercel.json và src/server.js:1–25. Entry thực tế là src/server.js dù main ghi index.js. Server khởi tạo cấu hình, kết nối DB và Cloudinary, sau đó cors() → express.json() → route(app). Không chạy server để khảo sát vì khởi động có kết nối ngoài.

src/routes/index.js:14–31 gắn hai router liên quan. Mọi dòng ở mục 5 đều qua middleware chung trên, không thấy middleware xác thực hay upload riêng tại hai router. Xử lý lỗi JSON riêng của Kaiwa không áp dụng ở đây. src/services/vocab.service.js:1–4 tái xuất query, CRUD, other và review. Controller Lesson truy vấn trực tiếp. src/utils/response.js:1–24 trả HTTP 200 với success, message, data và trải extra ở cấp gốc. errorResponse mặc định 500.

## 2. Cây thư mục và trách nhiệm


```text
README.md
docs/
  KAIWA_V1_API.md
  N3_KANJI_API_HANDOFF.md
package.json
src/
  config/
    cloudinary.js
    db.js
  controllers/
    cloudinary.controller.js
    grammar.controller.js
    kanji.controller.js
    kanjiCurriculum.controller.js
    kanjiReview.controller.js
    kanjiVocabulary.controller.js
    lesson.controller.js
    radical.controller.js
    vocab.controller.js
  middleware/
    upload.js
  models/
    Grammar.js
    KaiwaDialogue.js
    KaiwaPracticeSession.js
    KaiwaQuestion.js
    Kanji.js
    KanjiCurriculumEntry.js
    KanjiReviewHistory.js
    KanjiVocabulary.js
    Lesson.js
    QuizDistractorCache.js
    Radical.js
    ReviewHistory.js
    Vocabulary.js
    kaiwaFields.js
  routes/
    cloudinary.routes.js
    grammar.routes.js
    index.js
    kaiwa.routes.js
    kanji.routes.js
    kanjiCurriculum.routes.js
    kanjiReview.routes.js
    kanjiVocabulary.routes.js
    lesson.routes.js
    radical.routes.js
    vocab.routes.js
  scripts/
    cleanupSouMatomeN3Week1Day1.js
    kaiwaAdmin.js
    migrateAddPhoneticVi.js
  server.js
  services/
    japaneseAnalyzer.service.js
    kaiwa.service.js
    kaiwaAdmin.service.js
    kanji.service.js
    kanjiCurriculum.service.js
    kanjiReview.service.js
    kanjiSync.service.js
    kanjiVocabulary.service.js
    radical.service.js
    vocab.service.js
    vocab/
      flashcard.service.js
      quiz.cache.service.js
      quiz.distractors.js
      quiz.generated.js
      quiz.helpers.js
      quiz.service.js
      review.helpers.js
      review.service.js
      typing.service.js
      vocab.crud.service.js
      vocab.other.service.js
      vocab.query.service.js
  utils/
    kanjiHanViet.js
    response.js
    shuffle.js
tests/
  kaiwa.integration.test.js
  kanjiReview.service.test.js
vercel.json
```


Cây liệt kê toàn bộ JS dưới src và tests, tài liệu Markdown có trước báo cáo, README và hai tệp cấu hình gốc. Không thấy src/seed. Không tính lockfile, phụ thuộc, cấu hình bí mật hoặc chính báo cáo.

- src/models, routes, controllers liên quan được chép ở mục 3–4. src/config/db.js và cloudinary.js khởi tạo hạ tầng. src/middleware/upload.js:8 đặt thư mục media, không truy vấn Vocabulary.
- src/services/vocab/vocab.query.service.js đọc và sắp xếp, vocab.crud.service.js ghi đơn/lô, vocab.other.service.js lọc và thống kê. review.service.js quản lý phiên, review.helpers.js chuẩn hóa đầu vào và cách đọc. flashcard.service.js và typing.service.js tạo dữ liệu từng chế độ. quiz.service.js điều phối, quiz.helpers.js tạo đề/đáp án và so chuỗi, quiz.distractors.js xếp hạng, quiz.generated.js biến đổi Kana, quiz.cache.service.js đọc/ghi ứng viên.
- src/utils/shuffle.js:1 xáo trộn, kanjiHanViet.js:148 suy âm Hán Việt cho bảng tần suất. src/scripts/migrateAddPhoneticVi.js:11–20 ghi vào mọi Vocabulary, xem cảnh báo mục 9.
- docs/N3_KANJI_API_HANDOFF.md và docs/KAIWA_V1_API.md mô tả các miền riêng. tests/kanjiReview.service.test.js và tests/kaiwa.integration.test.js không kiểm thử luồng Vocabulary này. KanjiCurriculumEntry.js:33–39 tham chiếu Kanji và KanjiVocabulary, cleanupSouMatomeN3Week1Day1.js:7,94,260 cũng dùng model riêng đó. KaiwaQuestion.js:23–30,58 có lesson, source, order và vocabularyTags riêng, liên kết KaiwaDialogue. Không gộp các trường trùng tên này vào thống kê.

## 3. Model và quan hệ

|Model trong src/models|Schema và ràng buộc đã xác minh|Index khai báo ngoài _id và liên kết|
|---|---|---|
|Vocabulary.js:3–81|Chỉ meaning bắt buộc. lesson, unit, n3Order kiểu Number, topic và n3Topic kiểu String đều tùy chọn. defaultScript mặc định hiragana. Hai enum và các trường lồng xem nguyên văn dưới đây. Có timestamps.|Không khai báo index bổ sung, unique, TTL hay ref đến Lesson.|
|Lesson.js:3–12|lessonNumber Number bắt buộc, title String tùy chọn. Không timestamps.|Unique lessonNumber toàn cục, không có source.|
|ReviewHistory.js:3–35|configKey String không bắt buộc, vocabIds mảng ObjectId ref Vocabulary, timestamps.|Index configKey không unique, TTL updatedAt 259.200 giây kể từ cập nhật. Không có kiểm tra hết hạn độc lập trong service.|
|QuizDistractorCache.js:2–16|vocabId, direction, signature bắt buộc. version mặc định 3, candidates mặc định [], timestamps. Candidate không có _id riêng, vocabId mặc định null, answer và source bắt buộc, score mặc định 0.|Unique ghép vocabId + direction. Hai cấp vocabId cùng ref Vocabulary. Không TTL.|

Không thấy hook pre/post tự định nghĩa ở bốn schema. Ref không kèm logic xóa dây chuyền trong vocab.crud.service.js:14–16. Index đã tạo thực tế chưa được kiểm chứng. Lesson và Vocabulary chỉ có quan hệ quy ước qua số bài. Chú thích Vocabulary.js:5–11 gắn lesson với Minna. unit/n3Topic/n3Order phù hợp quy ước Mimi theo bối cảnh và vocab.query.service.js:22–34 nhưng không có chứng cứ phân loại duy nhất. topic còn được dùng cho phó từ và chấm điểm. Cả bốn trường lesson, topic, unit, n3Topic có thể cùng hiện diện theo schema. Không suy ra custom từ topic.

### src/models/Vocabulary.js · dòng 1–81

```js
import mongoose from "mongoose";

const vocabSchema = new mongoose.Schema(
    {
        // Bài Minna
        lesson: { type: Number }, // optional

        topic: { type: String },
        unit: { type: Number },
        n3Topic: { type: String },
        n3Order: { type: Number },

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
```

### src/models/Lesson.js · dòng 1–12

```js
import mongoose from 'mongoose'

const lessonSchema = new mongoose.Schema({
  lessonNumber: {
    type: Number,
    required: true,
    unique: true,
  },
  title: String,
})

export default mongoose.model('Lesson', lessonSchema)
```

### src/models/ReviewHistory.js · dòng 1–35

```js
import mongoose from "mongoose"

const reviewHistorySchema =
  new mongoose.Schema(
    {
      configKey: {
        type: String,
        index: true,
      },

      // Các từ còn lại trong session
      vocabIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Vocabulary",
        },
      ],
    },
    {
      timestamps: true,
    }
  )

reviewHistorySchema.index(
  { updatedAt: 1 },
  {
    expireAfterSeconds:
      3 * 24 * 60 * 60,
  }
)

export default mongoose.model(
  "ReviewHistory",
  reviewHistorySchema
)
```

### src/models/QuizDistractorCache.js · dòng 1–16

```js
import mongoose from 'mongoose';
const candidateSchema=new mongoose.Schema({
  vocabId:{type:mongoose.Schema.Types.ObjectId,ref:'Vocabulary',default:null},
  answer:{type:String,required:true},
  source:{type:String,enum:['database','generated'],required:true},
  score:{type:Number,default:0},
},{_id:false});
const schema=new mongoose.Schema({
  vocabId:{type:mongoose.Schema.Types.ObjectId,ref:'Vocabulary',required:true},
  direction:{type:String,enum:['jp_vi','vi_jp','kanji','jp_kanji','image'],required:true},
  signature:{type:String,required:true},
  version:{type:Number,default:3},
  candidates:{type:[candidateSchema],default:[]},
},{timestamps:true});
schema.index({vocabId:1,direction:1},{unique:true});
export default mongoose.models.QuizDistractorCache||mongoose.model('QuizDistractorCache',schema);
```


## 4. Controller và routes hiện hành

Bản chép nguyên văn, đường dẫn và số dòng ở tiêu đề từng khối. Bao gồm cả nơi đăng ký router để kiểm tra prefix.

### src/routes/index.js · dòng 1–33

```js
import { errorResponse } from "../utils/response.js";
import vocabRoutes from "./vocab.routes.js";
import lessonRoutes from "./lesson.routes.js";
import cloudinaryRoutes from "./cloudinary.routes.js";
import grammarRoutes from "./grammar.routes.js";
import kanjiRoutes from "./kanji.routes.js";
import kanjiReviewRoutes from "./kanjiReview.routes.js";
import kanjiCurriculumRoutes from "./kanjiCurriculum.routes.js";
import kanjiVocabularyRoutes from "./kanjiVocabulary.routes.js";
import radicalRoutes from "./radical.routes.js";

import kaiwaRoutes from "./kaiwa.routes.js";

const route = (app) => {
  app.use("/api/kaiwa", kaiwaRoutes);
  app.use("/api/kaiwa", (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.parse.failed") return errorResponse(res, "Invalid JSON", 400);
    if (error.type === "entity.too.large") return errorResponse(res, "Request body is too large", 413);
    return errorResponse(res);
  });
  app.use("/api/vocab", vocabRoutes);
  app.use("/api/lessons", lessonRoutes);
  app.use("/api/cloudinary", cloudinaryRoutes);
  app.use("/api/grammar", grammarRoutes);
  app.use("/api/kanji", kanjiReviewRoutes);
  app.use("/api/kanji", kanjiRoutes);
  app.use("/api/kanji-curriculum", kanjiCurriculumRoutes);
  app.use("/api/kanji-vocabulary", kanjiVocabularyRoutes);
  app.use("/api/radicals", radicalRoutes);
};

export default route;
```

### src/routes/vocab.routes.js · dòng 1–47

```js
import express from "express"
import {
  getAllVocab,
  getVocabByLesson,
  getVocabByLessons,
  getVocabByUnit,
  reviewSession,
  updateVocab,
  bulkUpdateVocab,
  createVocab,
  deleteVocab,
  createManyVocab,
  getVocabByTopic,
  getAllVerbs,
  getTest,
  getVocabByPartOfSpeech,
  getVocabWithoutImage
} from "../controllers/vocab.controller.js"

const router = express.Router()

/* BASIC */
router.get("/", getAllVocab)
router.get("/lesson/:lesson", getVocabByLesson)
router.get("/lessons", getVocabByLessons)
router.get("/unit", getVocabByUnit);

/* REVIEW */
router.get("/review-session", reviewSession)

/* ===== EDIT VOCAB (EXCEL MODE) ===== */
router.post("/", createVocab)
router.put("/:id", updateVocab)
router.put("/bulk/save", bulkUpdateVocab)
router.delete("/:id", deleteVocab)

/* ===== CREATE MANY ===== */
router.post("/bulk/create", createManyVocab)

router.get("/topic", getVocabByTopic)

router.get("/verbs", getAllVerbs)

router.get("/test", getTest)
router.get("/part-of-speech/:pos", getVocabByPartOfSpeech)
router.get("/without-image", getVocabWithoutImage)
export default router
```

### src/routes/lesson.routes.js · dòng 1–41

```js
// src/routes/lesson.routes.js

import express from "express"

import {
  getLessons,
  getLessonDetail,
  getAllAdverbs,
  getAdverbsGrouped,
  getDuplicateHiragana,
  getKanjiFrequency,
} from "../controllers/lesson.controller.js"

const router = express.Router()

/* ✅ PHÓ TỪ */
router.get("/adverbs/all", getAllAdverbs)

router.get(
  "/adverbs/grouped",
  getAdverbsGrouped
)

/* ✅ TỪ ĐỒNG HIRAGANA */
router.get(
  "/duplicate-hiragana",
  getDuplicateHiragana
)

/* ✅ KANJI */
router.get(
  "/kanji-frequency",
  getKanjiFrequency
)

/* ✅ LESSON */
router.get("/", getLessons)

router.get("/:lesson", getLessonDetail)

export default router
```

### src/controllers/vocab.controller.js · dòng 1–367

```js
import { successResponse, errorResponse } from "../utils/response.js";
import * as vocabService from "../services/vocab.service.js";

/* =========================
   BASIC VOCAB APIs
========================= */

export const getAllVocab = async (req, res) => {
  try {
    const data = await vocabService.getAllVocab();

    return successResponse(
      res,
      data,
      "Lấy tất cả từ vựng thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

export const getVocabByLesson = async (req, res) => {
  try {
    const lesson = Number(req.params.lesson);

    const data = await vocabService.getVocabByLesson(lesson);

    return successResponse(
      res,
      data,
      `Lấy từ vựng bài ${lesson} thành công`,
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

export const getVocabByLessons = async (req, res) => {
  try {
    const lessons = req.query.lessons.split(",").map(Number);

    const data = await vocabService.getVocabByLessons(lessons);

    return successResponse(
      res,
      data,
      "Lấy từ vựng theo nhiều bài thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

export const getVocabByUnit = async (req, res) => {
  try {
    const { unit, n3Topic = "" } = req.query;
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
      n3Topic
    );

    return successResponse(
      res,
      data,
      `Lấy từ vựng Unit ${unitNumber} thành công`,
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message);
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

    const data = await vocabService.getVocabByTopic(topicArr);

    return successResponse(
      res,
      data,
      "Lấy từ vựng theo topic thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

/* =========================
   REVIEW SESSION
========================= */

export const reviewSession = async (req, res) => {
  try {
    const result = await vocabService.createReviewSession(req.query);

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
    console.error("reviewSession:", err);
    return errorResponse(res, err.message);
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
      data,
      "Đã hoàn thành từ vựng"
    );
  } catch (err) {
    console.error("completeReviewVocab:", err);
    return errorResponse(res, err.message);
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
      data,
      "Thêm từ vựng thành công"
    );
  } catch (err) {
    return errorResponse(res, err.message);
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
      data,
      "Cập nhật từ vựng thành công"
    );
  } catch (err) {
    return errorResponse(res, err.message);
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
    return errorResponse(res, err.message);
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
      data,
      "Thêm nhiều từ vựng thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message);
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
    return errorResponse(res, err.message);
  }
};

/* =========================
   OTHER VOCAB APIs
========================= */

export const getAllVerbs = async (req, res) => {
  try {
    const data = await vocabService.getAllVerbs();

    return res.json({
      success: true,
      total: data.length,
      data,
    });
  } catch (err) {
    return res.status(500).json({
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
      vocabService.getVocabByPartOfSpeech(pos),
      vocabService.countVocabByPartOfSpeech(pos),
    ]);

    return res.status(200).json({
      success: true,
      message: "Lọc từ vựng theo partOfSpeech thành công",
      total,
      data,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

export const getTest = async (req, res) => {
  try {
    const data = await vocabService.getTest();

    return successResponse(
      res,
      data,
      "Lấy 50 từ vựng chưa có hoặc có loại từ không hợp lệ thành công",
      { total: data.length }
    );
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

export const getVocabWithoutImage = async (req, res) => {
  try {
    const { result, remaining } =
      await vocabService.getVocabWithoutImage();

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
      data: result,
      remaining,
    });
  } catch (err) {
    console.error("getVocabWithoutImage:", err);

    return res.status(500).json({
      success: false,
      message: "Lỗi server",
      error: err.message,
    });
  }
};
```

### src/controllers/lesson.controller.js · dòng 1–731

```js
// src/controllers/lesson.controller.js

import Lesson from "../models/Lesson.js"

import Vocabulary from "../models/Vocabulary.js"
import {
    resolveKanjiHanViet,
} from "../utils/kanjiHanViet.js"
import {
  successResponse,
  errorResponse,
} from "../utils/response.js"

/**
 * 📘 Danh sách bài
 */
export const getLessons = async (
  req,
  res
) => {
  try {
    const lessons =
      await Lesson.find().sort({
        number: 1,
      })

    res.json(lessons)
  } catch (err) {
    res.status(500).json({
      message: err.message,
    })
  }
}

/**
 * 📘 Chi tiết 1 bài
 */
export const getLessonDetail =
  async (req, res) => {
    try {
      const lesson = Number(
        req.params.lesson
      )

      const data =
        await Lesson.findOne({
          number: lesson,
        })

      res.json(data)
    } catch (err) {
      res.status(500).json({
        message: err.message,
      })
    }
  }

/**
 * 🚀 Lấy TẤT CẢ PHÓ TỪ
 */
export const getAllAdverbs =
  async (req, res) => {
    try {
      const data =
        await Vocabulary.find({
          topic: "adverbs",
        })
          .collation({
            locale: "ja",
          })
          .sort({
            hiragana: 1,
          })

      return successResponse(
        res,
        data,
        "Lấy tất cả phó từ thành công",
        {
          total: data.length,
        }
      )
    } catch (err) {
      return errorResponse(
        res,
        err.message
      )
    }
  }

/**
 * 🚀 Lấy PHÓ TỪ theo GROUP
 */
export const getAdverbsGrouped =
  async (req, res) => {
    try {
      const data =
        await Vocabulary.find({
          topic: "adverbs",
        }).lean()

      const grouped = {}

      data.forEach((item) => {
        const key =
          item.group || "other"

        if (!grouped[key]) {
          grouped[key] = []
        }

        grouped[key].push(item)
      })

      Object.keys(grouped).forEach(
        (key) => {
          grouped[key].sort((a, b) =>
            (
              a.hiragana || ""
            ).localeCompare(
              b.hiragana || "",
              "ja"
            )
          )
        }
      )

      return successResponse(
        res,
        grouped,
        "Lấy phó từ theo nhóm thành công"
      )
    } catch (err) {
      return errorResponse(
        res,
        err.message
      )
    }
  }

/**
 * 🚀 Lấy danh sách từ đồng hiragana
 *
 * ví dụ:
 * きます
 * => 来ます, 着ます
 */
export const getDuplicateHiragana =
  async (req, res) => {

    try {

      const data =
        await Vocabulary.aggregate([

          /* ======================
              FILTER VALID DATA
          ====================== */

          {
            $match: {
              hiragana: {
                $exists: true,
                $nin: [null, ""],
              },

              lesson: {
                $exists: true,
                $nin: [null, ""],
              },
            },
          },

          /* ======================
              GROUP BY HIRAGANA
          ====================== */

          {
            $group: {
              _id: "$hiragana",

              count: {
                $sum: 1,
              },

              items: {
                $push: {
                  _id: "$_id",
                  lesson: "$lesson",
                  hiragana: "$hiragana",
                  kanji: "$kanji",
                  meaning: "$meaning",
                  partOfSpeech: "$partOfSpeech",
                },
              },
            },
          },

          /* ======================
              CHECK MEANING UNIQUENESS
          ====================== */

          {
            $addFields: {
              uniqueMeanings: {
                $size: {
                  $setUnion: [
                    {
                      $map: {
                        input: "$items",
                        as: "i",
                        in: "$$i.meaning",
                      },
                    },
                    [],
                  ],
                },
              },
            },
          },

          /* ======================
              REMOVE FULL DUPLICATE MEANING GROUPS
          ====================== */

          {
            $match: {
              count: {
                $gt: 1,
              },

              uniqueMeanings: {
                $gt: 1, // 🔥 nếu chỉ có 1 meaning duy nhất => bỏ
              },
            },
          },

          /* ======================
              SORT
          ====================== */

          {
            $sort: {
              count: -1,
              _id: 1,
            },
          },
        ])

      return successResponse(
        res,
        data,
        "Lấy danh sách từ đồng hiragana thành công",
        {
          total: data.length,
        }
      )

    } catch (err) {

      return errorResponse(
        res,
        err.message
      )
    }
  }


export const getKanjiFrequency =
    async (req, res) => {

        try {

            const page =
                Math.max(
                    1,
                    Number(
                        req.query.page
                    ) || 1
                )


            const limit =
                Math.max(
                    1,
                    Number(
                        req.query.limit
                    ) || 50
                )


            /*
             * =================================================
             * LẤY VOCABULARY
             * =================================================
             */

            const vocabs =
                await Vocabulary.find(
                    {
                        kanji: {
                            $exists: true,
                            $nin: [
                                null,
                                "",
                            ],
                        },

                        lesson: {
                            $type: "number",
                            $gt: 0,
                        },
                    },

                    {
                        kanji: 1,
                        hiragana: 1,
                        katakana: 1,
                        meaning: 1,
                        hanViet: 1,
                        lesson: 1,
                        partOfSpeech: 1,
                    }
                ).lean()


            /*
             * =================================================
             * KANJI MAP
             * =================================================
             *
             * {
             *   "日": {
             *      kanji: "日",
             *      words: [],
             *      wordSet: Set()
             *   }
             * }
             */

            const kanjiMap = {}


            /*
             * =================================================
             * DUYỆT TOÀN BỘ VOCAB
             * =================================================
             */

            for (
                const vocab of vocabs
            ) {

                if (
                    !vocab.kanji ||
                    typeof vocab.kanji !==
                        "string"
                ) {
                    continue
                }


                /*
                 * Lấy các Kanji duy nhất
                 * trong vocabulary.
                 *
                 * Ví dụ:
                 *
                 * 日本
                 * =>
                 * ["日", "本"]
                 *
                 * ２、３日
                 * =>
                 * ["日"]
                 */

                const uniqueKanji =
                    [
                        ...new Set(
                            [
                                ...vocab.kanji,
                            ].filter(
                                char =>
                                    /[\u3400-\u4DBF\u4E00-\u9FFF]/u
                                        .test(char)
                            )
                        ),
                    ]


                if (
                    !uniqueKanji.length
                ) {
                    continue
                }


                /*
                 * =================================================
                 * THÊM VOCAB VÀO TỪNG KANJI
                 * =================================================
                 */

                for (
                    const kanji of uniqueKanji
                ) {

                    if (
                        !kanjiMap[kanji]
                    ) {

                        kanjiMap[kanji] = {

                            kanji,

                            words: [],

                            wordSet:
                                new Set(),

                        }

                    }


                    /*
                     * Key dùng để tránh
                     * vocabulary bị duplicate.
                     */

                    const wordKey =
                        `${vocab.kanji}|${vocab.hiragana || ""}|${vocab.katakana || ""}`


                    if (
                        kanjiMap[kanji]
                            .wordSet
                            .has(wordKey)
                    ) {
                        continue
                    }


                    kanjiMap[kanji]
                        .wordSet
                        .add(wordKey)


                    kanjiMap[kanji]
                        .words
                        .push({

                            kanji:
                                vocab.kanji,

                            hiragana:
                                vocab.hiragana,

                            katakana:
                                vocab.katakana,

                            meaning:
                                vocab.meaning,

                            hanViet:
                                vocab.hanViet,

                            lesson:
                                vocab.lesson,

                            partOfSpeech:
                                vocab.partOfSpeech,

                        })

                }

            }


            /*
             * =================================================
             * TẠO DATA KANJI
             * =================================================
             */

            const data =
                Object.values(
                    kanjiMap
                )

                    .map(
                        item => {

                            /*
                             * =====================================
                             * TÌM HÁN VIỆT ĐÚNG CỦA KANJI
                             * =====================================
                             *
                             * Utility sẽ:
                             *
                             * 1. Map theo vị trí.
                             *
                             *    昨日
                             *    Tạc Nhật
                             *
                             *    昨 -> Tạc
                             *    日 -> Nhật
                             *
                             * 2. Thống kê tất cả kết quả.
                             *
                             * 3. Chọn âm xuất hiện nhiều nhất.
                             *
                             * 4. Chỉ chấp nhận nếu > 50%.
                             */

                            const hanVietResult =
                                resolveKanjiHanViet({

                                    kanji:
                                        item.kanji,

                                    words:
                                        item.words,

                                })


                            /*
                             * Sort vocabulary
                             * theo lesson.
                             */

                            const words =
                                item.words.sort(
                                    (a, b) =>
                                        (
                                            a.lesson ||
                                            999
                                        )
                                        -
                                        (
                                            b.lesson ||
                                            999
                                        )
                                )


                            return {

                                /*
                                 * Kanji
                                 */

                                kanji:
                                    item.kanji,


                                /*
                                 * Hán Việt chính xác
                                 *
                                 * Chỉ có giá trị khi
                                 * confidence > 50%.
                                 */

                                hanViet:
                                    hanVietResult.hanViet,


                                /*
                                 * Có thể giữ field này
                                 * để debug / frontend.
                                 *
                                 * Ví dụ:
                                 *
                                 * 0.9231
                                 *
                                 * = 92.31%
                                 */

                                hanVietConfidence:
                                    Number(
                                        (
                                            hanVietResult
                                                .confidence
                                        ).toFixed(4)
                                    ),


                                /*
                                 * Số vocabulary
                                 */

                                count:
                                    item.words.length,


                                /*
                                 * Số lesson khác nhau
                                 */

                                lessonCount:
                                    new Set(
                                        item.words.map(
                                            w =>
                                                w.lesson
                                        )
                                    ).size,


                                /*
                                 * Danh sách vocabulary
                                 */

                                words,

                            }

                        }
                    )


                    /*
                     * =================================================
                     * CHỈ LẤY KANJI CÓ VOCAB
                     * =================================================
                     */

                    .filter(
                        item =>
                            item.count >= 1
                    )


                    /*
                     * =================================================
                     * SORT THEO FREQUENCY
                     * =================================================
                     */

                    .sort(
                        (a, b) =>
                            b.count -
                            a.count
                    )


            /*
             * =================================================
             * PAGINATION
             * =================================================
             */

            const total =
                data.length


            const totalPages =
                Math.ceil(
                    total / limit
                )


            const paginatedData =
                data.slice(
                    (page - 1) * limit,
                    page * limit
                )


            /*
             * =================================================
             * META
             * =================================================
             */

            const meta = {

                page,

                limit,

                total,

                totalPages,

                hasNext:
                    page <
                    totalPages,

                hasPrev:
                    page > 1,

            }


            /*
             * =================================================
             * RESPONSE
             * =================================================
             */

            return successResponse(

                res,

                paginatedData,

                "Lấy tần suất Kanji thành công",

                meta

            )

        } catch (err) {

            console.error(
                "getKanjiFrequency Error:",
                err
            )


            return errorResponse(
                res,
                err.message
            )

        }

    }
```


## 5. Kiểm kê API

**21 cặp method/path** gồm 15 route vocab, 4 route lessons đọc Vocabulary và 2 route chỉ đọc Lesson. Có 19 route trực tiếp hoặc gián tiếp sử dụng Vocabulary. Tạo và tiếp tục phiên dùng chung một route. Cột controller kèm dòng, service ghi tên hàm và tệp. V = Vocabulary, H = ReviewHistory, C = QuizDistractorCache, L = Lesson. S(x) là response chuẩn HTTP 200 với data = x. Dấu + biểu thị trường cấp gốc. V[] là danh sách document, không phải projection cố định.

|HTTP Method|Endpoint đầy đủ|Params|Query|Request body|Response|Controller|Service|Model|
|---|---|---|---|---|---|---|---|---|
|GET|/api/vocab|–|–|–|S(V[]) + total, sort lesson/unit/n3Order/_id|getAllVocab L8 (route L23)|vocab.query.service.js:3 getAllVocab|V|
|GET|/api/vocab/lesson/:lesson|lesson|–|–|S(V[]) + total, Number(lesson)|getVocabByLesson L23 (route L24)|vocab.query.service.js:12 getVocabByLesson|V|
|GET|/api/vocab/lessons|–|lessons=1,2|–|S(V[]) + total, sort lesson|getVocabByLessons L40 (route L25)|vocab.query.service.js:16 getVocabByLessons|V|
|GET|/api/vocab/unit|–|unit=1..12, n3Topic?|–|S(V[]) + total, sort n3Order/_id. Sai unit 400|getVocabByUnit L57 (route L26)|vocab.query.service.js:22 getVocabByUnit|V|
|GET|/api/vocab/review-session|–|reviewId hoặc lessons,topics,units,n3Topics,partsOfSpeech,mode,directions,limit|–|S({mode,total,cards hoặc questions}) + reviewId,isNewSession,limit (lượt thường),progress|reviewSession L118 (route L29)|review.service.js:9 createReviewSession → builders mục 7–8|V,H,C (Quiz)|
|POST|/api/vocab|–|–|V|S(document)|createVocab L177 (route L32)|vocab.crud.service.js:3 createVocab|V|
|PUT|/api/vocab/:id|id|–|trường cần sửa|S(document mới hoặc null)|updateVocab L191 (route L33)|vocab.crud.service.js:7 updateVocab|V|
|PUT|/api/vocab/bulk/save|–|–|[{_id,…}]|S(null)|bulkUpdateVocab L241 (route L34)|vocab.crud.service.js:22 bulkUpdateVocab|V|
|DELETE|/api/vocab/:id|id|–|–|S(null)|deleteVocab L208 (route L35)|vocab.crud.service.js:14 deleteVocab|V|
|POST|/api/vocab/bulk/create|–|–|V[]|S(V[]) + total|createManyVocab L222 (route L38)|vocab.crud.service.js:18 createManyVocab|V|
|GET|/api/vocab/topic|–|topics=a,b|–|S(V[]) + total, thiếu topics 500|getVocabByTopic L89 (route L40)|vocab.query.service.js:36 getVocabByTopic|V|
|GET|/api/vocab/verbs|–|–|–|{success,total,data:V[]} theo ます$|getAllVerbs L259 (route L42)|vocab.other.service.js:3 getAllVerbs|V|
|GET|/api/vocab/test|–|–|–|S(projection[]) + total, tối đa 50 POS thiếu/sai|getTest L323 (route L44)|vocab.other.service.js:22 getTest|V|
|GET|/api/vocab/part-of-speech/:pos|pos|–|–|S(V[]) + total, sai enum 400|getVocabByPartOfSpeech L276 (route L45)|vocab.other.service.js:12 getVocabByPartOfSpeech + countVocabByPartOfSpeech|V|
|GET|/api/vocab/without-image|–|–|–|S(danh từ ngẫu nhiên) + remaining, hết trả 404|getVocabWithoutImage L338 (route L46)|vocab.other.service.js:74 getVocabWithoutImage|V|
|GET|/api/lessons/adverbs/all|–|–|–|S(V[]) + total, collation ja|getAllAdverbs L61 (route L17)|Trực tiếp|V|
|GET|/api/lessons/adverbs/grouped|–|–|–|S({group:V[]})|getAdverbsGrouped L94 (route L19)|Trực tiếp|V|
|GET|/api/lessons/duplicate-hiragana|–|–|–|S([{_id,count,items,uniqueMeanings}]) + total|getDuplicateHiragana L148 (route L25)|Trực tiếp|V|
|GET|/api/lessons/kanji-frequency|–|page=1,limit=50 mặc định|–|S([{kanji,hanViet,hanVietConfidence,count,lessonCount,words}]) + page,limit,total,totalPages,hasNext,hasPrev|getKanjiFrequency L269 (route L31)|Trực tiếp + resolveKanjiHanViet|V|
|GET|/api/lessons|–|–|–|L[] trực tiếp|getLessons L17 (route L37)|Trực tiếp|L|
|GET|/api/lessons/:lesson|lesson|–|–|L hoặc null trực tiếp|getLessonDetail L38 (route L39)|Trực tiếp|L|

Không tìm thấy route tìm kiếm văn bản, thống kê tổng quát riêng, hoàn thành phiên, quản trị cache hoặc endpoint import file JSON riêng. Có lọc theo trường, count theo từ loại và hai thống kê trong lessons. completeReviewVocab có controller và service nhưng không được mount. PUT /:id chỉ khớp một đoạn nên không che /bulk/save.

### Ví dụ đối chiếu


```text
GET /api/vocab/lesson/1
200 {"success":true,"message":"Lấy từ vựng bài 1 thành công","data":[],"total":0}

GET /api/vocab/unit?unit=13
400 {"success":false,"message":"Unit không hợp lệ"}

GET /api/vocab/review-session?lessons=1,2&mode=quiz&directions=jp_vi&limit=1
200 {"success":true,"message":"Tạo review session thành công","data":{"mode":"quiz","total":0,"questions":[]},"reviewId":"640000000000000000000001","isNewSession":true,"limit":1,"progress":{"selectedVocabs":1,"reviewedVocabs":1,"total":1,"limit":1,"remaining":0,"completed":true}}

GET /api/vocab/review-session?reviewId=640000000000000000000001
200 {"success":true,"message":"Đã lấy hết toàn bộ từ trong session","data":{"mode":"quiz","total":0,"cards":[],"questions":[]},"reviewId":"640000000000000000000001","isNewSession":false,"progress":{"selectedVocabs":0,"reviewedVocabs":1,"total":1,"limit":1,"remaining":0,"completed":true}}
```
Ví dụ phiên giả định chỉ có một từ khớp và builder không tạo được câu hỏi. ID minh họa. Ví dụ ghi dữ liệu ở mục 13.

## 6. Bảng tham chiếu định danh

Mỗi dòng ghi một dòng mã có token chính xác trong các tệp liên quan, kể cả chuỗi projection và khóa JSON. Các dòng khai báo tên biến lessons trong Lesson cũng được giữ để phân biệt. Đường dẫn tương đối từ gốc repo. source trong cache và bản ghi xếp hạng là nguồn ứng viên database/generated. Không thấy chapter hoặc order độc lập trong luồng Vocabulary. Các tên lessonArr, topicArr, unitArr, n3TopicArr được lần theo riêng trong mục 7. CRUD chuyển nguyên req.body, trả document đầy đủ, và các hàm nhận pool có phụ thuộc gián tiếp dù không ghi tên từng trường.

|File|Dòng code và trích đoạn|Function|Attribute|Mục đích sử dụng|Ảnh hưởng nếu thay đổi|
|---|---|---|---|---|---|
|src/models/Vocabulary.js|6 · `lesson: { type: Number }, // optional`|vocabSchema|lesson|Khai báo kiểu|Kiểm tra backfill và cast|
|src/models/Vocabulary.js|8 · `topic: { type: String },`|vocabSchema|topic|Khai báo kiểu|Kiểm tra backfill và cast|
|src/models/Vocabulary.js|9 · `unit: { type: Number },`|vocabSchema|unit|Khai báo kiểu|Kiểm tra backfill và cast|
|src/models/Vocabulary.js|10 · `n3Topic: { type: String },`|vocabSchema|n3Topic|Khai báo kiểu|Kiểm tra backfill và cast|
|src/models/Vocabulary.js|11 · `n3Order: { type: Number },`|vocabSchema|n3Order|Khai báo kiểu|Kiểm tra backfill và cast|
|src/models/QuizDistractorCache.js|5 · `source:{type:String,enum:['database','generated'],required:true},`|candidateSchema|source|Nguồn ứng viên|Không thay bằng nguồn giáo trình|
|src/routes/index.js|3 · `import lessonRoutes from "./lesson.routes.js";`|schema / module|lesson|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/index.js|23 · `app.use("/api/lessons", lessonRoutes);`|route|lessons|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/vocab.routes.js|24 · `router.get("/lesson/:lesson", getVocabByLesson)`|router|lesson|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/vocab.routes.js|25 · `router.get("/lessons", getVocabByLessons)`|router|lessons|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/vocab.routes.js|26 · `router.get("/unit", getVocabByUnit);`|router|unit|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/vocab.routes.js|40 · `router.get("/topic", getVocabByTopic)`|router|topic|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/lesson.routes.js|1 · `// src/routes/lesson.routes.js`|schema / module|lesson|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/lesson.routes.js|12 · `} from "../controllers/lesson.controller.js"`|schema / module|lesson|Đường dẫn HTTP|Giữ URL cũ|
|src/routes/lesson.routes.js|39 · `router.get("/:lesson", getLessonDetail)`|router|lesson|Đường dẫn HTTP|Giữ URL cũ|
|src/controllers/vocab.controller.js|25 · `const lesson = Number(req.params.lesson);`|getVocabByLesson|lesson|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|27 · `const data = await vocabService.getVocabByLesson(lesson);`|getVocabByLesson|lesson|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|32 · `′Lấy từ vựng bài ${lesson} thành công′,`|getVocabByLesson|lesson|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|42 · `const lessons = req.query.lessons.split(",").map(Number);`|getVocabByLessons|lessons|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|44 · `const data = await vocabService.getVocabByLessons(lessons);`|getVocabByLessons|lessons|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|59 · `const { unit, n3Topic = "" } = req.query;`|getVocabByUnit|unit, n3Topic|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|60 · `const unitNumber = Number(unit);`|getVocabByUnit|unit|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|75 · `n3Topic`|getVocabByUnit|n3Topic|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|91 · `const { topics } = req.query;`|getVocabByTopic|topics|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|93 · `if (!topics) {`|getVocabByTopic|topics|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|94 · `return errorResponse(res, "Thiếu topics");`|getVocabByTopic|topics|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|97 · `const topicArr = topics`|getVocabByTopic|topics|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/vocab.controller.js|106 · `"Lấy từ vựng theo topic thành công",`|getVocabByTopic|topic|Đọc, kiểm tra hoặc chuyển tham số|Giữ hợp đồng client|
|src/controllers/lesson.controller.js|1 · `// src/controllers/lesson.controller.js`|schema / module|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/controllers/lesson.controller.js|22 · `const lessons =`|getLessons|lessons|Danh mục Lesson|Đối chiếu lessonNumber|
|src/controllers/lesson.controller.js|27 · `res.json(lessons)`|getLessons|lessons|Danh mục Lesson|Đối chiếu lessonNumber|
|src/controllers/lesson.controller.js|41 · `const lesson = Number(`|getLessonDetail|lesson|Danh mục Lesson|Đối chiếu lessonNumber|
|src/controllers/lesson.controller.js|42 · `req.params.lesson`|getLessonDetail|lesson|Danh mục Lesson|Đối chiếu lessonNumber|
|src/controllers/lesson.controller.js|47 · `number: lesson,`|getLessonDetail|lesson|Danh mục Lesson|Đối chiếu lessonNumber|
|src/controllers/lesson.controller.js|66 · `topic: "adverbs",`|getAllAdverbs|topic|Chọn nhóm phó từ|Mất nhóm nếu đổi topic|
|src/controllers/lesson.controller.js|99 · `topic: "adverbs",`|getAdverbsGrouped|topic|Chọn nhóm phó từ|Mất nhóm nếu đổi topic|
|src/controllers/lesson.controller.js|167 · `lesson: {`|getDuplicateHiragana|lesson|Match hoặc push vào nhóm|Thiếu nguồn trong nhóm|
|src/controllers/lesson.controller.js|189 · `lesson: "$lesson",`|getDuplicateHiragana|lesson|Match hoặc push vào nhóm|Thiếu nguồn trong nhóm|
|src/controllers/lesson.controller.js|309 · `lesson: {`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|321 · `lesson: 1,`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|469 · `lesson:`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|470 · `vocab.lesson,`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|532 · `* theo lesson.`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|539 · `a.lesson \|\|`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|544 · `b.lesson \|\|`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|600 · `* Số lesson khác nhau`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/controllers/lesson.controller.js|607 · `w.lesson`|getKanjiFrequency|lesson|Lọc, chiếu, sort hoặc đếm bài|Gộp bài trùng số|
|src/services/vocab/quiz.cache.service.js|8 · `const FIELDS='_id kanji hiragana katakana defaultScript romaji meaning partOfSpeech topic n3Topic image';`|FIELDS|topic, n3Topic|Projection hoặc signature|Đổi hiệu lực cache|
|src/services/vocab/quiz.cache.service.js|9 · `const signature=(v,d)=>JSON.stringify([d,v.kanji,v.hiragana,v.katakana,v.defaultScript,v.romaji,v.meaning,v.partOfSpeech,v.topic,v.n3Topic,v.image]);`|signature|topic, n3Topic|Projection hoặc signature|Đổi hiệu lực cache|
|src/services/vocab/quiz.cache.service.js|13 · `const ids=[...new Set(docs.flatMap(d=>(d.candidates\|\|[]).filter(c=>c.source==='database'&&c.vocabId).map(c=>String(c.vocabId))))];`|loadQuizCache|source|Nguồn ứng viên|Không thay bằng nguồn giáo trình|
|src/services/vocab/quiz.cache.service.js|22 · `if(item.source==='database'){`|check|source|Nguồn ứng viên|Không thay bằng nguồn giáo trình|
|src/services/vocab/quiz.cache.service.js|27 · `}else if(item.source==='generated'){`|check|source|Nguồn ứng viên|Không thay bằng nguồn giáo trình|
|src/services/vocab/quiz.distractors.js|38 · `if(correct.topic && correct.topic===candidate.topic)score+=12;`|quickScore|topic|Điểm tương đồng|Đổi thứ hạng|
|src/services/vocab/quiz.distractors.js|39 · `if(correct.n3Topic && correct.n3Topic===candidate.n3Topic)score+=8;`|quickScore|n3Topic|Điểm tương đồng|Đổi thứ hạng|
|src/services/vocab/quiz.distractors.js|66 · `vocabId:String(candidate._id),answer:getQuizAnswer(candidate,direction),source:'database',`|selectDistractorRecords|source|Nguồn ứng viên|Không thay bằng nguồn giáo trình|
|src/services/vocab/quiz.generated.js|33 · `output.push({ answer: word, source: 'generated', score: 0 });`|generateKanaDistractors|source|Nguồn ứng viên|Không thay bằng nguồn giáo trình|
|src/services/vocab/quiz.service.js|8 · `.select("_id kanji hiragana katakana defaultScript romaji meaning partOfSpeech topic n3Topic image").lean().exec();`|loadQuizDistractorPool|topic, n3Topic|Projection pool|Đồng bộ điểm và UI|
|src/services/vocab/quiz.service.js|32 · `partOfSpeech: v.partOfSpeech, topic: v.topic,`|buildQuizChoice|topic|Response câu hỏi|Đồng bộ điểm và UI|
|src/services/vocab/review.service.js|12 · `lessons = "",`|createReviewSession|lessons|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|13 · `topics = "",`|createReviewSession|topics|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|14 · `units = "",`|createReviewSession|units|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|15 · `n3Topics = "",`|createReviewSession|n3Topics|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|49 · `lessonArr = parseNumbers(savedConfig.lessons);`|createReviewSession|lessons|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|50 · `topicArr = parseStrings(savedConfig.topics);`|createReviewSession|topics|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|51 · `unitArr = parseNumbers(savedConfig.units);`|createReviewSession|units|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|52 · `n3TopicArr = parseStrings(savedConfig.n3Topics);`|createReviewSession|n3Topics|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|68 · `lessonArr = parseNumbers(lessons);`|createReviewSession|lessons|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|69 · `topicArr = parseStrings(topics).map(`|createReviewSession|topics|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|72 · `unitArr = parseNumbers(units);`|createReviewSession|units|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|73 · `n3TopicArr = parseStrings(n3Topics);`|createReviewSession|n3Topics|Nhận/khôi phục cấu hình|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|134 · `lesson: {`|createReviewSession|lesson|Điều kiện truy vấn|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|141 · `topic: {`|createReviewSession|topic|Điều kiện truy vấn|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|143 · `(topic) =>`|createReviewSession|topic|Điều kiện truy vấn|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|145 · `′^${escapeRegex(topic)}$′,`|createReviewSession|topic|Điều kiện truy vấn|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|154 · `unit: {`|createReviewSession|unit|Điều kiện truy vấn|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|161 · `n3Topic: {`|createReviewSession|n3Topic|Điều kiện truy vấn|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|189 · `lessons: [...lessonArr].sort(`|createReviewSession|lessons|Tuần tự hóa configKey|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|192 · `topics: [...topicArr].sort(),`|createReviewSession|topics|Tuần tự hóa configKey|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|193 · `units: [...unitArr].sort(`|createReviewSession|units|Tuần tự hóa configKey|Ảnh hưởng tập ID và resume|
|src/services/vocab/review.service.js|196 · `n3Topics: [...n3TopicArr].sort(),`|createReviewSession|n3Topics|Tuần tự hóa configKey|Ảnh hưởng tập ID và resume|
|src/services/vocab/vocab.crud.service.js|27 · `"lesson",`|bulkUpdateVocab|lesson|Whitelist cập nhật lô|Khóa mới bị bỏ nếu thiếu|
|src/services/vocab/vocab.crud.service.js|28 · `"topic",`|bulkUpdateVocab|topic|Whitelist cập nhật lô|Khóa mới bị bỏ nếu thiếu|
|src/services/vocab/vocab.crud.service.js|29 · `"unit",`|bulkUpdateVocab|unit|Whitelist cập nhật lô|Khóa mới bị bỏ nếu thiếu|
|src/services/vocab/vocab.crud.service.js|30 · `"n3Topic",`|bulkUpdateVocab|n3Topic|Whitelist cập nhật lô|Khóa mới bị bỏ nếu thiếu|
|src/services/vocab/vocab.crud.service.js|31 · `"n3Order",`|bulkUpdateVocab|n3Order|Whitelist cập nhật lô|Khóa mới bị bỏ nếu thiếu|
|src/services/vocab/vocab.other.service.js|7 · `lesson: 1,`|getAllVerbs|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.other.service.js|66 · `lesson: 1,`|getTest|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|5 · `lesson: 1,`|getAllVocab|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|6 · `unit: 1,`|getAllVocab|unit|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|7 · `n3Order: 1,`|getAllVocab|n3Order|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|12 · `export const getVocabByLesson = async (lesson) => {`|getVocabByLesson|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|13 · `return Vocabulary.find({ lesson });`|getVocabByLesson|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|16 · `export const getVocabByLessons = async (lessons) => {`|getVocabByLessons|lessons|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|18 · `lesson: { $in: lessons },`|getVocabByLessons|lesson, lessons|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|19 · `}).sort({ lesson: 1 });`|getVocabByLessons|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|23 · `unit,`|getVocabByUnit|unit|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|24 · `n3Topic = ""`|getVocabByUnit|n3Topic|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|26 · `const filter = { unit };`|getVocabByUnit|unit|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|27 · `if (n3Topic) {`|getVocabByUnit|n3Topic|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|28 · `filter.n3Topic = n3Topic;`|getVocabByUnit|n3Topic|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|31 · `n3Order: 1,`|getVocabByUnit|n3Order|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|36 · `export const getVocabByTopic = async (topics) => {`|getVocabByTopic|topics|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|38 · `topic: { $in: topics },`|getVocabByTopic|topic, topics|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
|src/services/vocab/vocab.query.service.js|39 · `}).sort({ lesson: 1 });`|getVocabByTopic|lesson|Lọc hoặc sắp xếp|Sai phạm vi hoặc thứ tự|
## 7. Review Session

**Hiện tại** — Các dòng dưới đây thuộc src/services/vocab/review.service.js, trừ khi ghi rõ tệp khác.

1. vocab.controller.js:118–136 chuyển req.query vào createReviewSession. Dòng 9–77 nhận reviewId, lessons, topics, units, n3Topics, partsOfSpeech, mode, directions, limit. Mặc định flashcard và jp_vi. review.helpers.js:8–50 nhận mảng hoặc chuỗi CSV, trim, bỏ rỗng, khử trùng bằng Set. Mảng được xử lý theo phần tử, không tách CSV lồng. parseNumbers ép Number và giữ nguyên dương. Review không áp giới hạn unit 1–12 như API unit. parseStrings giữ chuỗi, topics phiên mới được hạ chữ sau khi khử trùng. limit không phải số nguyên dương thành null, nghĩa là không giới hạn.
2. Dòng 78–128 chỉ nhận flashcard, quiz, typing. Hướng jp_vi, vi_jp, kanji, jp_kanji, image. Typing chỉ nhận vi_jp hoặc kanji. mode=exam bị từ chối, không thấy nhánh chấm thi hoặc timer tại backend Vocabulary. Không thể kết luận frontend xử lý thế nào.
3. Dòng 131–183 tạo từng $in. lesson và unit dùng số, topic dùng biểu thức chính quy đã escape, neo hai đầu và cờ i, n3Topic và partOfSpeech khớp giá trị trực tiếp. Không xác thực enum POS tại đây. Không có điều kiện thì lỗi. Một điều kiện dùng trực tiếp, nhiều điều kiện dùng $or, không có $and ràng buộc giáo trình. Ví dụ lessons=1&partsOfSpeech=noun lấy toàn bài 1 cộng mọi danh từ. Dữ liệu đầu vào không hợp lệ có thể khiến bộ lọc số bị bỏ và chỉ còn bộ lọc khác.
4. Dòng 186–217 JSON.stringify các mảng đã sort (bài/unit theo số), mode, directions đã sort và limit. ReviewHistory.create tạo document mới với vocabIds rỗng, _id là reviewId. Không tìm phiên bằng configKey. Dòng 34–64 nạp theo reviewId, parse JSON, dùng cấu hình đã lưu, chỉ dùng limit mới khi khóa cũ không định nghĩa limit. Không có bản ghi hoặc JSON lỗi trả lỗi qua controller. Tiếp tục cập nhật updatedAt rồi save, gia hạn mốc TTL. Không có chủ sở hữu trong schema.
5. Dòng 219–289 lấy toàn bộ ID theo query ở mỗi request, trừ reviewedSet, shuffle, cắt limit, tải document bằng $in rồi phục hồi thứ tự. Không đóng băng tập ID ban đầu. Hết remainingIds trả total=0, cards và questions rỗng, completed=true, progress.remaining=0. Thêm Yasashi giữa phiên có thể làm tập kết quả thay đổi.
6. Dòng 291–373 tạo nội dung rồi ghi toàn bộ orderedVocabs vào history.vocabIds kể cả từ không tạo được câu. reviewedVocabs dùng độ dài lịch sử, remaining=max(0,totalVocabs−reviewedVocabs), completed khi remaining=0. Đây là tiến độ cấp phát từ, chưa xác nhận người dùng trả lời. Từ bị xóa/đổi phạm vi và yêu cầu đồng thời có thể gây lệch đếm. Dòng 375 trở đi completeReviewVocab loại ID khỏi mảng và coi mảng rỗng là hoàn tất, ngược với cách chọn ở trên. Không tự kích hoạt hàm này khi thay model.
7. flashcard.service.js:4–76 tạo thẻ theo từng cặp từ/hướng, Nhật → Việt ưu tiên Kanji nếu có chữ Hán, Việt → Nhật hiện cách đọc, hai hướng Kanji có mặt sau dạng object, image cần ảnh. review.helpers.js:52–75 chọn script rồi fallback cách đọc/romaji. typing.service.js:3–69 yêu cầu Kana, chuẩn hóa NFKC, bỏ khoảng trắng khi tách answerCells, trả cellCount, answer và correct. Quiz xem mục 8. Số thẻ/câu có thể lớn hơn limit do nhiều hướng hoặc ít hơn do thiếu dữ liệu.

**Rủi ro đã xác định** — Nếu Yasashi lưu lesson=1, getVocabByLesson, getVocabByLessons và Review lessons=1 đều có thể lấy cả hai sách (vocab.query.service.js:12–20). Truyền thêm source vào URL hiện không tạo bộ lọc. Ngay cả khi thêm source vào cùng mảng $or, kết quả vẫn sai.

**Đề xuất** — Định nghĩa từng phạm vi là một nhóm ràng buộc đồng thời nguồn, chương nếu cần và bài/unit. Chỉ hợp $or giữa các nhóm hợp lệ, ví dụ (Minna bài 1) hoặc (Yasashi chương 2 bài 3). Tránh tích chéo hai danh sách nguồn và bài. Xác nhận riêng ý nghĩa topic/POS là bộ lọc thu hẹp hay tập chọn bổ sung. Không đổi ngầm hành vi phiên cũ. Gắn phiên bản cấu hình, lưu các cặp đã chuẩn hóa và xác định rõ tập động hay cố định. Dùng chung bộ lọc cho danh sách, phiên và nguồn đáp án.

## 8. Quiz và cache

|Bằng chứng trong src/services/vocab|Hành vi đã xác minh và ảnh hưởng|
|---|---|
|quiz.service.js:7–38|buildQuizChoice nhận orderedVocabs và directions. loadQuizDistractorPool dùng Vocabulary.find({}) với projection không có lesson/unit/source. Promise tải lười dùng chung trong lượt khi thiếu cache. Lấy ngẫu nhiên tối đa 3 trong 10 ứng viên đầu, bỏ câu nếu dưới 3. Trả choices đã trộn, correct và topic.|
|quiz.helpers.js:3–34, từ dòng 36|Đề Nhật → Việt dùng getJPDisplay, đáp án là meaning. vi_jp, kanji, image trả getJP. jp_kanji trả kanji. Tính tương đồng qua khoảng cách chỉnh sửa, ký tự chung, tiền tố, hậu tố và độ dài.|
|quiz.distractors.js:5–42|Loại trùng đáp án chuẩn hóa, so nghĩa hoặc cách đọc/kanji theo hướng, kiểm tra số và Kana. quickScore cộng 30 cùng từ loại, 12 cùng topic khác rỗng, 8 cùng n3Topic khác rỗng. jp_vi khác loại khi từ gốc có loại bị trừ 35.|
|quiz.distractors.js:43 đến cuối|scoreDistractor cộng similarityScore và quickScore, thêm điểm độ dài/đuôi ngoài jp_vi. selectDistractorRecords loại chính mình, xếp nhanh, lấy tối đa max(200,count×30), chấm sâu rồi khử trùng theo đáp án và cắt count. Với MAX=10 xét sâu tối đa 300. Không kiểm tra giáo trình.|
|quiz.cache.service.js:7–16|VERSION=3, MAX=10. loadQuizCache lọc ID từ được hỏi và hướng, sau đó truy vấn ID ứng viên database từ cache. signature của từ gốc chứa topic, n3Topic và nội dung, thiếu phạm vi. Không phát hiện mọi thay đổi điểm của ứng viên.|
|quiz.cache.service.js:17–41|check xác minh tồn tại, khác ID, không nhập nhằng và đáp án còn khớp, khử trùng. generated được đối chiếu với tối đa 100 biến thể. Không kiểm tra tư cách thành viên phạm vi hay chạy lại đầy đủ compatible. getCachedDistractors yêu cầu đúng version, signature và ít nhất 3 ứng viên.|
|quiz.cache.service.js:42–66, quiz.generated.js:10 đến cuối|buildAndCacheDistractors ưu tiên từ thật có đuôi và độ dài gần nhau, miễn tiêu chí này cho jp_vi và jp_kanji. Nếu thiếu 3 thì vi_jp, kanji, image có thể sinh Kana trước khi bổ sung các từ thật còn lại. generateKanaDistractors tránh các đáp án trong forbidden, giữ đuôi, không có ID thật. Upsert khi đủ 3, khóa vocabId + direction.|

**Tác động** — Yasashi có thể vào đáp án ngay cả khi câu hỏi đã lọc đúng nguồn. Cache cũ có thể trả từ ngoài bài hoặc generated. Nếu đổi n3Topic sang topic, cặp chỉ cùng n3Topic có thể chuyển từ +8 sang +12, cặp cùng cả hai từ +20 xuống +12. Ghi đè topic còn làm mất nhóm adverbs, thay đổi đề xuất, response và signature. Không đổi ý nghĩa candidate.source thành tên giáo trình.

**Đề xuất** — Dùng tập ID từ query đã khóa nguồn trước khi loại từ đã ôn và trước limit. Ví dụ chọn 120 từ, limit=1 vẫn có tối đa 119 ID khác để xét. Lọc ID trước khi tải ứng viên cache, kiểm tra lại lúc dùng, chỉ nhận database có ID hợp lệ. Thiếu thì xếp hạng lại trong tập đó, không mở rộng kho. Để tuân thủ yêu cầu chỉ dùng từ thật, loại cả đường sinh và đọc generated. Nếu chỉ còn 1–2 nhiễu, đề xuất trả 2–3 choices, nếu 0 thì ghi nhận bỏ qua và tránh đánh dấu đã trả lời. Đây là thay đổi hợp đồng cần kiểm tra frontend. Cache chung có thể dùng làm gợi ý, không ghi đè danh sách chung bằng kết quả hẹp. Tăng phiên bản thuật toán, giữ bản ghi và ID cũ cho rollback. Nếu cần cache theo phạm vi, dùng khóa chuẩn hóa kèm version và thay unique index có kế hoạch.

## 9. Vấn đề cần xử lý trước khi nhập

|Ưu tiên|Phát hiện và căn cứ|Hệ quả|
|---|---|---|
|Chặn nhập|Vocabulary.js:5–11 và vocab.crud.service.js:22–62 chưa khai báo/cho phép source, chapter, order.|Không thể dựa vào API hiện tại để lưu đúng định danh mới. Mongoose theo mặc định strict có thể bỏ trường lạ.|
|Chặn nhập|lesson.controller.js:17–54 sort và findOne theo number trong khi Lesson.js:4 khai báo lessonNumber.|Có thể trả sai/rỗng tùy dữ liệu legacy. Phải thống kê cả hai khóa trước khi sửa. Unique hiện không cho hai lessonNumber bằng nhau.|
|Cao|lesson.controller.js:61–132 lọc topic=adverbs và nhóm theo item.group ngoài schema, fallback other.|Không thay topic bằng n3Topic hoặc suy nguồn từ topic.|
|Cao|lesson.controller.js:148–260 nhóm hiragana với nhiều nghĩa, từ dòng 299 lọc lesson số dương, khử trùng theo chữ và cách đọc, đếm Set theo lesson.|Hai sách có thể bị gộp, mất vị trí, sai lessonCount. Phân trang sau khi đọc và xử lý toàn bộ.|
|Cao|src/scripts/migrateAddPhoneticVi.js:11–20 đặt romaji, example và audio thành rỗng trên mọi document.|Tên script không phản ánh thao tác. Tuyệt đối không tái sử dụng cho chuẩn hóa.|
|Cao|review.service.js:131–183,219–373 và quiz.cache.service.js:10–66.|Trộn phạm vi, tiến độ không khớp, cache cũ không an toàn theo bài.|
|Vừa|vocab.other.service.js:3–10,22–72 dùng đuôi ます cho verbs, $project loại lesson trước khi $sort theo lesson trong getTest.|Không tương đương lọc enum động từ. Sort bài ở getTest không còn giá trị.|
|Vừa|vocab.controller.js:40–113 và review.helpers.js:8–50.|Thiếu lessons có thể gây lỗi 500. Topic thường hạ chữ rồi $in, Review dùng regex không phân biệt hoa thường. Các đường lọc không đồng nhất.|
|Vừa|vocab.crud.service.js:3–62 và vocab.controller.js:177–255.|Không thấy chống trùng nghiệp vụ, cập nhật lô không bật validation như cập nhật đơn, không trả matchedCount. Xóa không dọn ref.|
## 10. So sánh phương án định danh

Số tệp là ước lượng thiết kế cho backend, không phải diff đã thực hiện. Tính từ nhóm tệp mục 14, bao gồm kiểm thử và công cụ chuyển đổi dự kiến, không tính frontend. A–E đều giữ nguyên toàn bộ trường nội dung tại mục 3, đặc biệt enum partOfSpeech, defaultScript, các trường media và cấu trúc example/video.

|Phương án|Số tệp và API|Tương thích và frontend|Migration, mở rộng, rủi ro|ReviewHistory và QuizDistractorCache|Truy vấn và index đề xuất|
|---|---|---|---|---|---|
|A. yasashiChapter, yasashiLesson, yasashiOrder|10–14. CRUD, lọc mới, Review, Quiz, thống kê|Cao cho URL bài cũ nếu không ghi lesson cho Yasashi. UI cần nhánh riêng.|Ít backfill, mỗi sách thêm trường. Có thể bỏ sót Yasashi trong thống kê, vẫn lẫn ở pool toàn cục.|Thêm khóa Yasashi vào config, giữ parser cũ. Lọc cache theo ID.|Index riêng (yasashiChapter,yasashiLesson,yasashiOrder), cân nhắc partial. Nhiều nhánh $or khi trộn sách.|
|B. source, chapter, lesson, unit, topic, order|14–18. Tất cả API định danh, response, thống kê, ghi lô|Thấp nếu bỏ n3Topic/n3Order ngay. UI cần mapping và nguồn.|Backfill lớn. Một vị trí duy nhất mỗi ID. Không biểu diễn hai chủ đề khác nghĩa trong một topic. Thêm sách cần cập nhật enum.|Version config, ánh xạ khóa cũ có điều kiện. Thay signature và chính sách điểm, lọc cache.|(source,lesson,order), (source,unit,topic,order), (source,chapter,lesson,order) theo mẫu truy vấn.|
|C. curriculum là object đơn|15–19. Đổi mọi path lọc, projection, sort, body, aggregation|Thấp nếu thiếu adapter. UI đọc object lồng.|Di chuyển trường, dễ tổ chức nhưng một object vẫn chỉ có một vị trí. Giữ topic phân loại ngoài object nếu khác nghĩa.|Chuyển parser config, projection và signature theo path lồng, kiểm tra cache.|Index dotted path (curriculum.source,curriculum.chapter,curriculum.lesson,curriculum.order). Không cần join.|
|D. Hybrid giữ trường cũ, thêm source/chapter/order|12–16 ban đầu. Lọc, CRUD, Review, Quiz và thống kê trước khi bật nhập|Cao với adapter. Client cũ cần mặc định có kiểm soát. UI mới gửi nguồn.|Backfill từng phần, rollback dễ. Hai khóa thứ tự có thể lệch nếu thiếu quy tắc ghi chuẩn. Không tự giải quyết đa vị trí.|Đọc config cũ theo phiên bản, giữ vocabIds. Cache cũ chỉ là gợi ý đã lọc, điều chỉnh version.|Index theo B cho dữ liệu mới, giữ đường unit/n3Order cũ trong giai đoạn chuyển, tăng chi phí ghi.|
|E. Collection VocabularyPlacement liên kết vocabId|16–21. Thêm model và luồng quản lý vị trí, lọc, import, thống kê, Review|Giữ nội dung Vocabulary và ID. Adapter trả thông tin vị trí theo ngữ cảnh.|Phức tạp hơn, biểu diễn nhiều sách/bài trên một ID. Cần kiểm soát liên kết mồ côi và nhập dở.|Lưu nhóm vị trí đã chọn, quyết định ôn theo từ hay lần xuất hiện. Lọc cache qua ID đã phân giải.|(source,chapter,lesson,order), (vocabId), unique (source,externalRowId) nếu có mã bền. Cần truy vấn hai bước hoặc lookup.|

Index trên là ứng viên, không tạo đồng loạt. Nếu unit không lọc topic, cân nhắc (source,unit,order,_id) để hỗ trợ sort, thêm _id làm khóa phụ khi cần. Chỉ dùng unique cho vị trí khi dữ liệu chứng minh duy nhất. Nếu Lesson phục vụ nhiều giáo trình, kiểm tra number/lessonNumber, thay unique toàn cục bằng khóa ghép theo nguồn và chương khi bài đánh số lại. Đo explain và chi phí ghi trước khi quyết định. Không có bằng chứng một từ đồng hình là một bản ghi duy nhất.

## 11. Tương thích ngược

- Bảo toàn các URL và envelope mục 5. Chỉ cho phép mặc định Minna ở URL lesson cũ sau khi xác minh tập legacy. Trong lúc chuyển, dùng tập đã phân loại và một nhánh legacy đã xác nhận. Không coi mọi document thiếu source là Minna. API toàn bộ và thống kê cần quyết định rõ toàn kho hay theo giáo trình.
- Duy trì topic phân loại và n3Topic theo nghĩa hiện có. Nếu cùng tồn tại nhưng khác giá trị, không gộp, không ưu tiên tùy ý. n3Order chỉ ánh xạ sang order sau khi biết phạm vi đánh số. Khi hai khóa thứ tự xung đột, từ chối ghi mâu thuẫn và đưa vào danh sách đối soát. Không gửi field mới qua bulk/save trước khi sửa allowlist.
- Cấu hình cũ không có source phải được phân giải bằng quy ước legacy đã xác nhận hoặc yêu cầu chọn lại nếu mơ hồ. Không mở rộng phiên cũ sang Yasashi. Giữ nguyên _id và vocabIds. TTL có thể xóa phiên hết hạn tự nhiên. Đọc song song config cũ/mới đến khi không còn phiên cũ hoạt động, không mặc định mọi phiên sẽ biến mất sau ba ngày nếu vẫn được gia hạn.
- Frontend kiểm thử danh sách, màn hình sửa lô, bộ chọn sách/chương/bài, hiển thị ít lựa chọn và tiếp tục phiên. Các thay đổi này là đề xuất, chưa triển khai.

## 12. Kế hoạch migration an toàn

1. **Đo trước** trên bản sao chỉ đọc sau khi được phép. Đếm theo kiểu BSON, missing/null/rỗng, miền số, mọi tổ hợp lesson/topic/unit/n3Topic/n3Order, topic khác n3Topic, thứ tự trùng, khóa mới đã có, Lesson.number và lessonNumber. Kiểm tra index thực, ref hỏng sẵn có, định dạng configKey và độ phủ cache. Đối chiếu danh mục gốc theo ID. Tách các trường hợp không xác định, không gán nguồn mặc định.
2. **Backup và thử phục hồi** Vocabulary, Lesson, ReviewHistory, QuizDistractorCache, index và cấu hình phiên bản tại cùng mốc. Ghi số lượng, tập _id và checksum phần nội dung gồm partOfSpeech, timestamps. Quản lý bản sao ngoài repo. Chốt cửa sổ dừng ghi hoặc kiểm soát ghi đồng thời.
3. **Dry-run** lập manifest cho từng _id với giá trị cũ, trạng thái trường chưa tồn tại, giá trị mới, lý do, xung đột và phiên bản chuyển đổi. lesson + unit có thể là đa vị trí, topic đơn độc không chứng minh custom. Nếu chưa rõ, giữ nguyên bản ghi. So sánh tập ID và thứ tự theo từng truy vấn cũ, không chỉ so tổng.
4. **Triển khai đọc tương thích trước**, khóa nhập Yasashi cho đến khi mọi đường đọc và cache qua kiểm thử. Trên staging thử cập nhật từng lô nhỏ đúng _id trong collection cũ, không replace, insert lại hoặc upsert từ cũ. Chỉ ghi whitelist định danh được duyệt. Điều kiện ghi so khớp trạng thái cũ, bỏ qua khi đích đã đúng, dừng khi phát sinh khác biệt. Tắt tự cập nhật timestamps riêng cho thao tác chuyển đổi đã kiểm chứng hoặc dùng cập nhật trực tiếp có kiểm soát. Không chạm nội dung và __v. Ghi checkpoint để chạy lại, chạy lần hai phải không còn thay đổi.
5. **Đối soát** trước/sau từng lô và trước khi nhập mới. Tập ID, số lượng Vocabulary, checksum nội dung, enum và thời gian phải giữ nguyên. Không tạo ref hỏng mới. Kiểm tra resume, TTL, cache nóng/lạnh, Minna 1 và Yasashi 1, nhiều bài không liên tiếp, POS, limit=1, trường hợp không đủ nhiễu và thống kê. Không xóa cache hoặc viết lại lịch sử hàng loạt. Nếu upsert cache phiên bản mới sẽ thay bản ghi cũ theo unique hiện tại, cần lưu ảnh trước hoặc tạm ngừng ghi khi kiểm thử.
6. **Rollback** nếu lệch ID, nội dung, phạm vi hoặc tiến độ. Dừng ghi/nhập, quay về adapter tương thích, hoàn nguyên từng trường theo manifest chỉ khi giá trị vẫn bằng kết quả migration, unset trường trước đó không tồn tại. Đối soát sửa đổi đồng thời riêng. Phục hồi index và cache từ bản sao khi cần, không ghi đè phiên mới. Nếu đã nhập Yasashi, cô lập lô mới trước khi bật lại truy vấn cũ không lọc nguồn. Chỉ phục hồi toàn bộ từ backup theo kế hoạch phục hồi đã thử.

## 13. API import JSON

**Hiện tại** — src/routes/vocab.routes.js, src/controllers/vocab.controller.js:222–255 và src/services/vocab/vocab.crud.service.js:18–62. Gửi JSON trực tiếp với Content-Type: application/json. Không thấy header xác thực bắt buộc trong server/router đã đọc. Không phải multipart hay object bọc vocabs. express.json() không đặt giới hạn riêng trong src/server.js:16–19. Đo kích thước thực và chia lô trước khi nhập, không giả định 2.033 mục vừa một request.

- POST /api/vocab/bulk/create kiểm tra Array.isArray, không chặn mảng rỗng tại controller. insertMany(vocabs) không có tùy chọn riêng. Dựa vào cast/validation của schema, meaning bắt buộc, defaultScript và partOfSpeech theo enum mục 3. Không kiểm tra chương/bài, số lượng, trùng từ hoặc thứ tự. Không có transaction, upsert hay khóa chống nhập lại theo nghiệp vụ. _id trùng có thể gây lỗi DB. Không giả định mọi lỗi đều rollback cả lô. JSON hỏng hoặc quá lớn có thể bị middleware chặn trước controller.
- PUT /api/vocab/bulk/save yêu cầu mảng, mỗi phần tử có _id, chỉ $set trường có trong allowlist và hiện diện trong phần tử. Mảng rỗng trả thành công. Không thêm mới khi ID không tồn tại, không trả số dòng thực sự khớp. Lỗi service trả 500 kèm message, gồm “Dữ liệu phải là mảng từ vựng” và “Thiếu _id của từ vựng”. Không dùng thay cho import mới.
- POST /api/vocab dùng create(req.body), không có rào chắn object đơn riêng. PUT /api/vocab/:id dùng new:true, runValidators:true. Không có kiểm tra 404 riêng cho update trả null hoặc delete không tìm thấy.


```text
POST /api/vocab/bulk/create
Content-Type: application/json

[{"lesson":1,"hiragana":"ほん","meaning":"sách","partOfSpeech":"noun"}]

200 {"success":true,"message":"Thêm nhiều từ vựng thành công","data":[{"_id":"640000000000000000000002","lesson":1,"hiragana":"ほん","meaning":"sách","partOfSpeech":"noun","defaultScript":"hiragana","createdAt":"2026-01-01T00:00:00.000Z","updatedAt":"2026-01-01T00:00:00.000Z","__v":0}],"total":1}

POST /api/vocab/bulk/create
Content-Type: application/json

{"vocabs":[]}

500 {"success":false,"message":"Body phải là mảng từ vựng"}

PUT /api/vocab/bulk/save
Content-Type: application/json

[{"_id":"640000000000000000000002","lesson":2}]

200 {"success":true,"message":"Lưu tất cả từ vựng thành công","data":null}
```


### Mẫu một dòng Yasashi theo từng thiết kế

Dữ liệu giả lập để so cấu trúc, không xác nhận từ này thực sự ở bài 1. A–D là mảng minh họa hợp đồng sau thay đổi. E minh họa hai bản ghi liên kết, chưa có endpoint nhận object đó. Không gửi các mẫu này vào API hiện tại vì trường mới có thể bị bỏ và lesson có thể làm lẫn Minna.

**A** Trường riêng

```json
[
  {
    "yasashiChapter": 1,
    "yasashiLesson": 1,
    "yasashiOrder": 1,
    "kanji": "本",
    "hiragana": "ほん",
    "meaning": "sách",
    "partOfSpeech": "noun"
  }
]
```

**B** Trường chung

```json
[
  {
    "source": "yasashi",
    "chapter": 1,
    "lesson": 1,
    "order": 1,
    "kanji": "本",
    "hiragana": "ほん",
    "meaning": "sách",
    "partOfSpeech": "noun"
  }
]
```

**C** Object lồng

```json
[
  {
    "curriculum": {
      "source": "yasashi",
      "chapter": 1,
      "lesson": 1,
      "order": 1
    },
    "kanji": "本",
    "hiragana": "ほん",
    "meaning": "sách",
    "partOfSpeech": "noun"
  }
]
```

**D** Hybrid, từ mới không cần giả lập n3Order

```json
[
  {
    "source": "yasashi",
    "chapter": 1,
    "lesson": 1,
    "order": 1,
    "kanji": "本",
    "hiragana": "ほん",
    "meaning": "sách",
    "partOfSpeech": "noun"
  }
]
```

**E** Hai collection

```json
{
  "Vocabulary": {
    "_id": "640000000000000000000003",
    "kanji": "本",
    "hiragana": "ほん",
    "meaning": "sách",
    "partOfSpeech": "noun"
  },
  "VocabularyPlacement": {
    "vocabId": "640000000000000000000003",
    "source": "yasashi",
    "chapter": 1,
    "lesson": 1,
    "order": 1
  }
}
```


**Kiểm soát lô đề xuất** — Xác nhận bài đánh số 1–26 hay bắt đầu lại theo chương. Kiểm tra 8×3 + 2 = 26 bài, tổng 2.033 dòng trước nhập và sau nhập theo manifest. Phân biệt số lần xuất hiện với số ID từ duy nhất. Xác minh mã dòng bền từ nguồn, lưu ánh xạ dòng → _id và checksum, chỉ thử lại dòng thiếu sau khi đối soát. Không chống trùng chỉ theo Kana hay meaning.

## 14. Tệp cần xem xét nếu triển khai D

|Đường dẫn|Thay đổi dự kiến|
|---|---|
|src/models/Vocabulary.js|Thêm định danh và index có kiểm soát. Giữ nguyên tất cả trường nội dung.|
|src/models/Lesson.js, src/controllers/lesson.controller.js|Thống nhất khóa số bài và phạm vi thống kê, xử lý unique nếu dùng chung sách.|
|src/controllers/vocab.controller.js, src/services/vocab/vocab.query.service.js|Nhận diện nguồn, kiểm tra tham số, lọc và sort ổn định.|
|src/services/vocab/vocab.crud.service.js, vocab.other.service.js cùng thư mục|Allowlist, kiểm tra ghi lô và tác động đến lọc/thống kê.|
|src/services/vocab/review.service.js, review.helpers.js|Chuẩn hóa nhóm phạm vi, phiên bản cấu hình, tiến độ.|
|src/services/vocab/quiz.service.js, quiz.cache.service.js, quiz.distractors.js|Giới hạn pool/cache, kiểm tra thành viên, điểm chủ đề và số lựa chọn.|
|src/services/vocab/quiz.generated.js, src/models/QuizDistractorCache.js|Ngừng gọi generator nếu chỉ dùng từ thật, xem xét version và ràng buộc candidate.|
|src/models/ReviewHistory.js, src/routes/vocab.routes.js, src/routes/lesson.routes.js|Chỉ đổi nếu cần lưu trạng thái riêng hoặc thêm route. configKey dạng chuỗi đã chứa được JSON mới.|
|tests/ và src/scripts/|Bổ sung kiểm thử hợp đồng, phân tách bài, chạy lại migration và rollback. Chưa tạo tệp nào ở đây.|

Không cần mặc định sửa server, barrel export, flashcard.service.js, typing.service.js hoặc quiz.helpers.js nếu hình dạng nội dung giữ nguyên. Cần kiểm thử tích hợp lại các nhánh này.

## 15. Khuyến nghị

Chọn D cho giai đoạn chuyển tiếp vì API theo unit, nhóm adverbs, configKey và điểm Quiz đang dùng hai khái niệm chủ đề khác nhau. Khóa phạm vi đọc và ghi trước khi nhập. Chỉ chốt B khi có bằng chứng phân loại một nguồn/một vị trí và quy tắc bảo toàn chủ đề. Nếu cùng _id phục vụ nhiều bài hoặc sách, dùng E để giữ nguyên liên kết và tách thứ tự từng vị trí. Không cần chuẩn hóa lại trường nội dung để thực hiện các bước này.

## 16. Thông tin chưa thể xác minh

- Phân bố document thực tế, index đang hoạt động, trường legacy ngoài schema, trùng lặp, số cache sai phạm vi và trạng thái TTL. Báo cáo không đọc database.
- Quy tắc xác định Mimi, Minna và custom, ý nghĩa khi nhiều trường cùng tồn tại, quan hệ hai loại topic và phạm vi n3Order. Cần mẫu đã ẩn thông tin nhạy cảm và danh mục nguồn.
- File Yasashi gốc, mã dòng ổn định, số bài cục bộ/toàn sách, quy định từ lặp và thứ tự. Chưa kiểm đếm 2.033 từ thực tế.
- Frontend có dùng exam, giả định bốn đáp án, phụ thuộc vào kết quả $or hoặc endpoint chưa mount hay không. Chưa xác minh proxy, quyền truy cập bên ngoài Express, giới hạn triển khai và hiệu năng thật.
