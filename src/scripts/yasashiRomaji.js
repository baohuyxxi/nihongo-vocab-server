// Kana-based Hepburn. Preserve vowel sequences and expand the long sound mark.
const kana = new Map();
for (const line of [
    "あいうえお a i u e o","かきくけこ ka ki ku ke ko","がぎぐげご ga gi gu ge go",
    "さしすせそ sa shi su se so","ざじずぜぞ za ji zu ze zo","たちつてと ta chi tsu te to",
    "だぢづでど da ji zu de do","なにぬねの na ni nu ne no","はひふへほ ha hi fu he ho",
    "ばびぶべぼ ba bi bu be bo","ぱぴぷぺぽ pa pi pu pe po","まみむめも ma mi mu me mo",
    "やゆよ ya yu yo","らりるれろ ra ri ru re ro","わゐゑをんゔ wa i e o n vu",
    "ぁぃぅぇぉゃゅょゎゕゖ a i u e o ya yu yo wa ka ke"
]) {
    const [letters,...values] = line.split(" ");
    [...letters].forEach((letter,i)=>kana.set(letter,values[i]));
}
for (const base of "きぎしじちぢにひびぴみり") {
    const stem = kana.get(base).slice(0,-1);
    for (const [i,small] of [..."ゃゅょ"].entries()) {
        kana.set(base+small,stem+(["sh","ch","j"].includes(stem)?"":"y")+"auo"[i]);
    }
}
for (const pair of [
    "ふぁ fa","ふぃ fi","ふぇ fe","ふぉ fo","ふゅ fyu","しぇ she","じぇ je","ちぇ che",
    "てぃ ti","でぃ di","とぅ tu","どぅ du","てゅ tyu","でゅ dyu","うぃ wi","うぇ we","うぉ wo",
    "ゔぁ va","ゔぃ vi","ゔぇ ve","ゔぉ vo","ゔゅ vyu","つぁ tsa","つぃ tsi","つぇ tse","つぉ tso",
    "いぇ ye","すぃ si","くぁ kwa","くぃ kwi","くぇ kwe","くぉ kwo","ぐぁ gwa"
]) kana.set(...pair.split(" "));

export function toRomaji(reading) {
    const s = reading.normalize("NFC").replace(/[ァ-ヶ]/gu,c=>String.fromCodePoint(c.codePointAt(0)-96));
    let result = "";
    for (let i=0;i<s.length;i++) {
        const c=s[i];
        if (c==="ー" && /[aeiou]$/.test(result)) { result+=result.at(-1); continue; }
        if (c==="っ" && kana.has(s[i+1])) {
            const next=kana.get(s[i+1]);
            if (/^[^aeioun]/.test(next)) { result+=next.startsWith("ch")?"t":next[0]; continue; }
        }
        if (c==="ん" && /[あいうえおやゆよ]/u.test(s[i+1])) { result+="n'"; continue; }
        if (kana.has(s.slice(i,i+2))) { result+=kana.get(s.slice(i,i+2)); i++; continue; }
        if (kana.has(c)) { result+=kana.get(c); continue; }
        if (c==="っ") { result+="'"; continue; }
        if (/[〜～・\s()（）a-zA-Z0-9-]/u.test(c)) { result+=c; continue; }
        throw new Error("Unsupported reading character U+"+c.codePointAt(0).toString(16));
    }
    return result;
}