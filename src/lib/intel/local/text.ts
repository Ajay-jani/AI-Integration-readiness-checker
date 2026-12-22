/**
 * Small, dependency-free text analytics used by the local analyst (no AI API):
 * normalisation, term counting with word boundaries, key-phrase extraction (TF-IDF style over pages)
 * and passage extraction for evidence. Deterministic: same input, same output.
 */

export const STOPWORDS = new Set(
  `a about above after again against all am an and any are as at be because been before being below between both but by can
  could did do does doing down during each few for from further had has have having he her here hers herself him himself his how
  i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over
  own same she should so some such than that the their theirs them themselves then there these they this those through to too under
  until up very was we were what when where which while who whom why will with you your yours yourself yourselves us get got also
  one two three new more best top every many much way ways make makes made let lets via per etc within without across around
  read learn view see click here home page menu contact privacy policy terms cookies cookie copyright reserved rights skip content
  login log sign search close open next previous back toggle navigation submit email phone address follow share facebook twitter
  instagram linkedin youtube whatsapp call today now free start started explore discover know more like need want help us`
    .split(/\s+/)
    .filter(Boolean),
);

export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9&+'\-/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Counts whole-word/phrase occurrences of `term` in already-normalised text. */
export function countTerm(textNorm: string, term: string): number {
  const t = norm(term);
  if (!t) return 0;
  let n = 0;
  let i = textNorm.indexOf(t);
  while (i !== -1) {
    const before = i === 0 ? " " : textNorm[i - 1];
    const after = textNorm[i + t.length] ?? " ";
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) n++;
    i = textNorm.indexOf(t, i + t.length);
  }
  return n;
}

export interface WeightedDoc {
  id: string;
  /** Weighted fields: title & headings count more than body text. */
  fields: { text: string; weight: number }[];
}

/**
 * Key phrases (1–3 words) ranked by weighted frequency × spread across documents.
 * Phrases must not start/end with a stopword and must appear in at least `minDocs` docs (or be heavily weighted).
 */
export function keyPhrases(docs: WeightedDoc[], limit = 25, minDocs = 2): { phrase: string; score: number; docs: number }[] {
  const tf = new Map<string, number>();
  const df = new Map<string, Set<string>>();
  for (const d of docs) {
    for (const f of d.fields) {
      const words = norm(f.text).split(" ").filter((w) => w.length > 1 && !/^\d+$/.test(w));
      for (let n = 1; n <= 3; n++) {
        for (let i = 0; i + n <= words.length; i++) {
          const gram = words.slice(i, i + n);
          if (STOPWORDS.has(gram[0]) || STOPWORDS.has(gram[n - 1])) continue;
          if (gram.some((w) => w.length < 3 && !/^(ai|ui|ux|it|hr|3d|seo|crm|erp|b2b|b2c)$/.test(w))) continue;
          const p = gram.join(" ");
          tf.set(p, (tf.get(p) ?? 0) + f.weight * (n === 1 ? 1 : n === 2 ? 1.6 : 1.9));
          if (!df.has(p)) df.set(p, new Set());
          df.get(p)!.add(d.id);
        }
      }
    }
  }
  const N = Math.max(docs.length, 1);
  const ranked = [...tf.entries()]
    .map(([phrase, f]) => {
      const spread = df.get(phrase)!.size;
      // Reward phrases that recur across pages but are not on literally every page (boilerplate).
      const boiler = N >= 4 && spread / N > 0.9 ? 0.35 : 1;
      return { phrase, score: f * Math.log(1 + spread) * boiler, docs: spread };
    })
    .filter((x) => x.docs >= Math.min(minDocs, N) || x.score > 12);
  ranked.sort((a, b) => b.score - a.score);
  // Drop phrases contained in a higher-ranked longer phrase with similar score.
  const out: typeof ranked = [];
  for (const r of ranked) {
    if (out.some((o) => (o.phrase.includes(r.phrase) && o.score >= r.score * 0.6) || (r.phrase.includes(o.phrase) && r.score < o.score * 0.6))) continue;
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}

/** Returns a ~2-sentence window of `text` around the first whole-word occurrence of one of `terms`. */
export function passageAround(text: string, terms: string[], radius = 220): string | null {
  const lower = text.toLowerCase();
  for (const term of terms) {
    const t = term.toLowerCase();
    const re = new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
    const m = re.exec(lower);
    if (!m) continue;
    const at = m.index + m[1].length;
    let start = Math.max(0, at - radius);
    let end = Math.min(text.length, at + t.length + radius);
    // Snap to sentence/word boundaries for readability.
    const s = text.lastIndexOf(". ", at);
    if (s !== -1 && s >= start - 80) start = s + 2;
    const e = text.indexOf(". ", at + t.length);
    if (e !== -1 && e <= end + 80) end = e + 1;
    while (start > 0 && /\S/.test(text[start - 1])) start--;
    return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
  }
  return null;
}

export const titleCase = (s: string) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());

/** Splits "Service Name | Brand" / "Service Name – Brand" titles and returns the part that is not the brand. */
export function stripBrand(title: string, brand: string | null): string {
  const parts = title.split(/\s+[|–\u2014\-:·•]\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return title.trim();
  const b = brand ? norm(brand) : "";
  const keep = parts.filter((p) => !b || !norm(p).includes(b));
  return (keep[0] ?? parts[0]).trim();
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const listJoin = (xs: string[], max = 3) => {
  const a = xs.slice(0, max);
  if (a.length <= 1) return a.join("");
  return `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`;
};
