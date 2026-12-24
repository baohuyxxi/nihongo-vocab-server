// Normalized strings are for lookup only. Keep originals for display.
export function normalize(value) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replaceAll("đ", "d").replaceAll("ō","ou").replaceAll("ū","uu")
    .normalize("NFD").replace(/\p{Script=Latin}\p{M}*/gu, s => s[0])
    .normalize("NFC").replace(/[^\p{L}\p{N}]/gu, "");
}

export const weights = { pattern: 120, alias: 110, sentence: 90, prefix: 83,
  partial: 78, keyword: 74, category: 70, meaning: 65, fuzzy: 45, context: 25 };

// Authored expressions only. A stem and a finite predicate give different evidence.
const rules = {
  must: /なければ(?:なりません|ならない|なりませんでした|ならなかった)/u,
  optional: /なくてもいい/u,
  "you.change": /ようにな(?:りました|った|ります|る|って)/u,
  "you.effort": /ようにし(?:ている|ています|ます|た)/u,
  potential: /(?:話せ|読め|書け|泳げ|行け|食べられ|でき)(?:る|ます|ない|た)/u,
  "tokoro.during": /[てで]いるところ(?:です|だ|でした)?/u,
  "tokoro.before": /[るくすうつむぬぐぶ]ところ(?:です|だ|でした)/u,
  "tokoro.after": /[ただ]ところ(?:です|だ|でした)/u,
  bakari: /[ただ]ばかり(?:です|だ|でした)?/u,
  "teiru.now": /[てで]い(?:る|ます|ました|た)/u,
  "teiru.habit": /毎(?:朝|日|晩|週).{0,24}[てで]い(?:る|ます)/u,
  "teiru.state": /(?:開い|閉まっ|壊れ|割れ|消え)てい(?:る|ます)/u,
  "sou.report": /[るくすうつむぬぐぶいだたん]そう(?:です|だ|でした)/u,
  "sou.look": /[りきぎしちみびにえけげせてねべめれよ暗寒暑重高美味なさ]そう(?:です|だ|でした)/u,
  request: /[てで]ください/u, dont: /ないでください/u,
  allow: /[てで]もいい/u, forbid: /[てで]はいけ(?:ない|ません)/u,
  experience: /[ただ]ことがあ(?:る|ります)/u, can: /ことができ(?:る|ます)/u,
  nagara: /ながら/u, plan: /つもり(?:です|だ)/u,
  tearu: /[てで]あ(?:る|ります)/u, teoku: /[てで]お(?:く|きます)/u,
  kamo: /かもしれ(?:ない|ません)/u, think: /と思(?:う|います)/u,
  "condition.tara": /[ただ]ら/u, "condition.nara": /なら(?!ない|なかった)/u,
  "condition.ba": /(?<!なけ)[えけげせてねべめれ]ば(?!なりません|ならない)/u,
  "after.te": /[てで]から/u, "after.ta": /[ただ](?:後|あと)で/u,
  "polite.request": /[てで]いただけませんか/u,
  "causative.allow": /させてください/u,
  easy: /やすい/u, hard: /にくい/u,
  "you.infer": /よう(?:です|だ)/u, tame: /ために/u, node: /ので/u
};

function near(a, b) {
  if (Math.abs(a.length-b.length) > 1) return false;
  if (a.length > b.length) return near(b,a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + Number(a.length === b.length)) === b.slice(i+1);
}

export function buildIndex(data) {
  const locations = new Map(data.items.map(i => [i.key, []]));
  for (const { grammar, ...loc } of data.entries) locations.get(grammar).push(loc);
  return data.items.map(item => {
    const { key, pattern, meaning, groupKey, categories, jlpt } = item;
    const preview = { key, pattern, meaning, groupKey, categories, jlpt, locations: locations.get(key) };
    const terms = {
      pattern: [normalize(pattern)],
      alias: [...new Set([pattern.replace(/^[VNA]/,""), ...item.aliases, item.romaji,
        ...pattern.split(/[・／]/).filter(p => /^[ぁ-ん一-龯]+$/u.test(p))].map(normalize).filter(Boolean))],
      keyword: item.keywords.map(normalize),
      category: [...categories, groupKey, jlpt,
        ...preview.locations.map(l => "bài " + l.node)].map(normalize),
      meaning: [normalize(meaning)]
    };
    return { preview, terms, context: [item.explanation,...item.examples.flatMap(e =>
      [e.jp,e.hiragana,e.vi])].filter(Boolean).map(normalize) };
  }).sort((a,b) => a.preview.key.localeCompare(b.preview.key));
}

export function search(index, raw, mode = "auto") {
  const q = normalize(raw);
  if (!q) return [];
  const hits = [];
  const sentence = mode === "sentence" || (mode === "auto" && /[ぁ-ん一-龯]/u.test(q));
  for (const { preview, terms, context } of index) {
    let best;
    function offer(type, matched, extra = 0) {
      const score = weights[type] + extra;
      if (!best || score > best.score) best = { type, matched, score };
    }
    if (mode !== "sentence") {
      for (const [kind, values] of Object.entries(terms)) {
        for (const value of values) {
          if (mode === "exact" && !["pattern","alias"].includes(kind)) continue;
          if (q === value) offer(kind,value);
          else if (mode !== "exact" && q.length >= 2 && value.includes(q) && !/^bai\d+$/.test(q)) {
            offer(["alias","pattern"].includes(kind) ? (value.startsWith(q) ? "prefix" : "partial") : kind,value,-2);
          } else if (mode !== "exact" && kind === "alias" && /^[a-z]{5,40}$/.test(q) && near(q,value)) {
            offer("fuzzy",value);
          }
        }
      }
      if (mode !== "exact" && q.length >= 3 && context.some(s => s.includes(q))) offer("context",q);
    }
    if (sentence && Object.hasOwn(rules,preview.key)) {
      const match = rules[preview.key].exec(q);
      if (match) offer("sentence",match[0],Math.min(15,match[0].length));
    }
    if (best) hits.push({ ...preview, ...best });
  }
  return hits.sort((a,b) => b.score-a.score || a.key.localeCompare(b.key));
}
