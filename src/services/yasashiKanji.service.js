import { positive } from "./vocab/scope.js";
import Entry from "../models/KanjiCurriculumEntry.js";
import Vocabulary from "../models/KanjiVocabulary.js";

export const YASASHI = "yasashi-n3-kanji";

export function parsePairs(query) {
  let pairs = query.selections ?? [query];
  const invalid = () => { throw Object.assign(new Error("Invalid chapter/lesson selections"), { status: 400 }); };
  if (typeof pairs === "string") {
    try { pairs = JSON.parse(pairs); } catch { invalid(); }
  }
  if (!Array.isArray(pairs) || !pairs.length || pairs.length > 26) invalid();
  const unique = new Map();
  for (const pair of pairs) {
    if (!positive(pair?.chapter) || !positive(pair?.lesson)) invalid();
    const chapter = Number(pair?.chapter), lesson = Number(pair?.lesson);
    if (chapter > 9 || lesson > 99) invalid();
    unique.set(chapter * 100 + lesson, { chapter, lesson });
  }
  return [...unique.values()].sort((a,b) => a.chapter-b.chapter || a.lesson-b.lesson);
}

export async function relatedWords(selections) {
  const ids = await Entry.distinct("kanjiId", { curriculum: YASASHI, $or: selections });
  return Vocabulary.find({ kanjiIds: { $in: ids.filter(Boolean) }, status: { $ne: "inactive" } }).lean();
}

export async function chapters() {
  const entries = await Entry.find({ curriculum: YASASHI }).sort({ order: 1 }).lean();
  const result = new Map();
  for (const { chapter, lesson, group, kanjiId } of entries) {
    if (!result.has(chapter)) result.set(chapter, new Map());
    const lessons = result.get(chapter);
    if (!lessons.has(lesson)) lessons.set(lesson, { lesson, groups: new Set(), ids: new Set() });
    lessons.get(lesson).groups.add(group.number);
    lessons.get(lesson).ids.add(String(kanjiId));
  }
  return Promise.all([...result].map(async ([chapter, lessons]) => ({
    chapter,
    lessons: await Promise.all([...lessons.values()].map(async ({ lesson, groups, ids }) => ({
      lesson, groupCount: groups.size, kanjiCount: ids.size,
      vocabularyCount: await Vocabulary.countDocuments({ kanjiIds: { $in: [...ids] }, status: { $ne: "inactive" } })
    })))
  })));
}

export async function lessonEntries(query) {
  return Entry.find({ curriculum: YASASHI, $or: parsePairs(query) })
    .sort({ order: 1 }).populate("kanjiId").populate("vocabularyIds").lean();
}
