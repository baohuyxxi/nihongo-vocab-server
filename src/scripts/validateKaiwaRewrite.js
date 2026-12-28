import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import Question from "../models/KaiwaQuestion.js";

const folder = new URL("../../data/imports/kaiwa/", import.meta.url);
export const readBank = async file => JSON.parse(await readFile(new URL(file, folder), "utf8"));
const key = text => text.normalize("NFKC").replace(/[\p{P}\s]/gu, "");
const stem = s => key(s).replace(/(ました|ます|です|でした|だよ|だ)(か)?$/, "");
function overlap(a, b) {
  const pairs = s => new Set([...s.slice(1)].map((c, i) => s[i] + c));
  const x = pairs(a), y = pairs(b);
  return 2 * [...x].filter(p => y.has(p)).length / Math.max(1, x.size + y.size);
}

export function flags(row) {
  const issues = [];
  const q = row.question;
  const answers = row.suggestedAnswers;
  if (!/何|どこ|どちら|どの|どれ|どんな|どう|いつ|だれ|いくら|いくつ|お名前は|お国は|ですか、.+ですか/.test(q.jp))
    issues.push("check openness");
  if (/(ます|です)か[？。]?$/.test(q.jp) && answers.every(a => /^(はい|いいえ)$/.test(key(a.jp))))
    issues.push("yes/no only");
  for (const [i, a] of answers.entries()) {
    if (/^(はい|いいえ|そうです|違います)/.test(key(a.jp))) issues.push("formula " + a.id);
    if (stem(a.reading).includes(stem(q.reading))) issues.push("echo " + a.id);
    for (const other of answers.slice(i + 1)) {
      const x = stem(a.reading), y = stem(other.reading);
      if (overlap(x, y) >= 0.55 || x.includes(y) || y.includes(x))
        issues.push("similar " + a.id + other.id);
    }
  }
  return issues;
}

export async function validateRewrite(rows, old) {
  assert.equal(rows.length, 125);
  const seen = new Set(), follow = new Set(), answers = new Set();
  const previous = new Set(old.flatMap(r => [r.question, ...r.suggestedAnswers]).map(t => key(t.reading)));
  const warnings = [];
  for (const [i, row] of rows.entries()) {
    const label = row.lesson + "." + row.order;
    assert.equal(row.lesson, Math.floor(i / 5) + 1);
    assert.equal(row.order, i % 5 + 1);
    assert.equal(row.isActive, false);
    assert.equal(row.source, "minna");
    assert.equal(row.textbook, "minna_1");
    assert.equal(row.version, 2);
    assert(row.grammarTags.length && row.grammarTags.every(tag => !/[?\uFFFD]/u.test(tag)), label);
    assert(!row._id && !row.dialogueId && !row.sourceLineId);
    assert([2, 3].includes(row.suggestedAnswers.length));
    await new Question(row).validate();
    for (const t of [row.question, ...row.suggestedAnswers, ...row.followUps]) {
      assert(/^[ぁ-ゖー、。？！・]+$/u.test(t.reading), label + " reading");
      assert(/[ぁ-ゖァ-ヶ一-龯]/u.test(t.jp) && /\p{Script=Latin}/u.test(t.vi), label);
      const kana = t.jp.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
      assert(/^[ぁ-ゖ一-龯々〇ー]+$/u.test(key(kana)), label);
      const pattern = key(kana).replace(/[一-龯々〇]+/gu, "[ぁ-ゖー]+");
      assert(new RegExp("^" + pattern + "$", "u").test(key(t.reading)), label + " kana");
    }
    for (const t of [row.question, ...row.suggestedAnswers])
      assert(!previous.has(key(t.reading)), label + " recycled");
    for (const [list, target] of [[[row.question], seen], [row.suggestedAnswers, answers], [row.followUps, follow]]) {
      for (const t of list) {
        const k = key(t.reading);
        assert(!target.has(k), label + " duplicate " + k);
        target.add(k);
      }
    }
    for (const issue of flags(row)) warnings.push(label + " " + issue);
  }
  for (const q of follow) assert(!seen.has(q), "Repeated follow-up " + q);
  return { questions: seen.size, answers: answers.size, followUps: follow.size,
    linked: rows.flatMap(r => r.followUps).filter(f => f.relatedAnswers.length).length, warnings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await validateRewrite(await readBank("minna-v2-rewrite.json"), await readBank("minna-v2.json")));
}
