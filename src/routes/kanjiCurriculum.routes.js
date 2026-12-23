import express from "express";
import {
  getOverview, getRelated,
  getEntries,
  getEntry,
  importEntries,
} from "../controllers/kanjiCurriculum.controller.js";

const router = express.Router();

router.get("/", getOverview);
router.get("/vocabulary", getRelated);
router.get("/entries", getEntries);
router.get("/entries/:id", getEntry);
router.post("/import", importEntries);

export default router;
