import { Router } from "express";
import { localRewrite, rewriteVersion } from "../config/kaiwaLocal.js";
import KaiwaDialogue from "../models/KaiwaDialogue.js";
import KaiwaQuestion from "../models/KaiwaQuestion.js";
import { bulkCreateKaiwaQuestions, updateCustom, appendSuggestedAnswer, createKaiwaContent } from "../services/kaiwaAdmin.service.js";
import { ensureAdminAccess } from "../services/kanjiCurriculum.service.js";
import { errorResponse, successResponse } from "../utils/response.js";
import {
  retrySession, cancelSession, completeSession, createSession, getDialogue, getQuestion, getQuestionStats, getSession, listDialogues, listQuestions, saveAnswer,
} from "../services/kaiwa.service.js";

const router = Router();

router.use(["/questions", "/practice-sessions"], (_req, res, next) => {
  if (localRewrite) {
    res.set("Cache-Control", "private, no-store");
    res.set("X-Kaiwa-Bank", "minna-rewrite-v" + rewriteVersion);
  }
  next();
});

const handle = (run, createdMessage) => async (req, res) => {
  try {
    const data = await run(req);
    if (createdMessage) return res.status(201).json({ success: true, message: createdMessage, data });
    return successResponse(res, data);
  } catch (error) {
    if (error.status && error.details) {
      return res.status(error.status).json({ success: false, message: error.message, details: error.details });
    }
    if (error.status) return errorResponse(res, error.message, error.status);
    if (error.code === 11000) return errorResponse(res, "Duplicate record", 409);
    if (["ValidationError", "CastError", "StrictModeError"].includes(error.name)) {
      return errorResponse(res, "Invalid Kaiwa data", 400);
    }
    if (error.name === "VersionError") return errorResponse(res, "Concurrent edit", 409);
    const unavailable = /Mongo(Network|ServerSelection|TopologyClosed)|MongooseServerSelection/.test(error.name);
    console.error(JSON.stringify({ event: "kaiwa.failure", method: req.method,
      route: req.route.path, type: error.name, status: unavailable ? 503 : 500 }));
    if (unavailable) return errorResponse(res, "Database unavailable", 503);
    return errorResponse(res);
  }
};

router.get("/dialogues", handle((req) => listDialogues(req.query)));
router.get("/dialogues/:id", handle((req) => getDialogue(req.params.id)));
router.get("/questions", handle((req) => listQuestions(req.query)));
router.get("/questions/stats", handle((req) => getQuestionStats(req.query)));

router.get("/questions/:id", handle((req) => getQuestion(req.params.id)));
router.post("/questions/:id/suggested-answers", handle((req) => {
  ensureAdminAccess(req);
  return appendSuggestedAnswer(req.params.id, req.body, req.get("Idempotency-Key"));
}, "Suggested answer added"));

const createAdminRecord = (model, message) => handle((req) => {
  ensureAdminAccess(req);
  return createKaiwaContent(model, req.body);
}, message);

router.post("/admin/dialogues", createAdminRecord(KaiwaDialogue, "Dialogue created"));
router.post("/admin/questions", createAdminRecord(KaiwaQuestion, "Question created"));
router.post("/admin/questions/bulk", handle((req) => {
  ensureAdminAccess(req);
  return bulkCreateKaiwaQuestions(req.body);
}, "Questions created"));

router.use("/practice-sessions", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

router.post("/practice-sessions", handle((req) => createSession(req.body), "Session created"));
router.get("/practice-sessions/:id", handle((req) => getSession(req.params.id, req.get("Authorization"))));
router.patch("/practice-sessions/:id", handle((req) => saveAnswer(req.params.id, req.get("Authorization"), req.body)));
router.post("/practice-sessions/:id/retry", handle(
  (req) => retrySession(req.params.id, req.get("Authorization"), req.body), "Session created",
));
router.post("/practice-sessions/:id/complete", handle((req) => completeSession(req.params.id, req.get("Authorization"), req.body)));

router.post("/practice-sessions/:id/cancel", handle(req =>
  cancelSession(req.params.id, req.get("Authorization"), req.body)));

for (const [resource, model] of [["questions", KaiwaQuestion], ["dialogues", KaiwaDialogue]]) {
  const path = "/admin/" + resource + "/:id";
  router.patch(path, handle(req => {
    ensureAdminAccess(req);
    return updateCustom(model, req.params.id, req.body);
  }));
  router.delete(path, handle(req => {
    ensureAdminAccess(req);
    return updateCustom(model, req.params.id, { isActive: false });
  }));
}

export default router;
