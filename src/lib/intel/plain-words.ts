/**
 * The prompt asks for everyday words, but lighter models still use some technical ones. Only words with one clear meaning
 * are replaced, and only in the fields a business owner reads; the team's technical fields stay as written.
 */
const WORDS: [RegExp, string][] = [
  [/\btriaging\b/gi, "sorting"],
  [/\btriages\b/gi, "sorts"],
  [/\btriaged\b/gi, "sorted"],
  [/\btriage\b/gi, "sorting"],
  [/\bchat ?bots\b/gi, "chat assistants"],
  [/\bchat ?bot\b/gi, "chat assistant"],
  [/\bSKUs\b/g, "products"],
  [/\bSKU\b/g, "product"],
  [/\bknowledge base\b/gi, "help pages"],
  [/\bsemantic search\b/gi, "smart search"],
  [/\bnatural[- ]language (queries|questions)\b/gi, "everyday questions"],
  [/\bnatural-language\b/gi, "everyday-language"],
  [/\bnatural language\b/gi, "everyday language"],
];

export function plainWords(s: string): string {
  return WORDS.reduce((t, [re, to]) => t.replace(re, (m) => (/^[A-Z][a-z]/.test(m) ? to[0].toUpperCase() + to.slice(1) : to)), s);
}

export function plainIdea<T extends { title: string; proposedCapability: string; expectedBenefit: string }>(op: T): T {
  return { ...op, title: plainWords(op.title), proposedCapability: plainWords(op.proposedCapability), expectedBenefit: plainWords(op.expectedBenefit) };
}
