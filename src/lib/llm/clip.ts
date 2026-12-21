/**
 * Models (especially free ones) often write a little more than a field's length limit allows. Rejecting the whole answer
 * for that wastes a good, evidence-cited result, so over-long strings and lists are trimmed to the schema's limits before
 * Zod validation. Nothing is added or invented; citations are still verified afterwards by the grounding step.
 */
type Json = Record<string, unknown>;

export function clipToSchema(value: unknown, schema: unknown): unknown {
  if (!schema || typeof schema !== "object") return value;
  const s = schema as Json;
  if (Array.isArray(s.anyOf)) {
    // Use the branch whose type matches the value (e.g. string | null).
    const branch = (s.anyOf as Json[]).find((b) => matches(value, b));
    return branch ? clipToSchema(value, branch) : value;
  }
  if (typeof value === "string" && typeof s.maxLength === "number" && value.length > s.maxLength) {
    const max = s.maxLength;
    const cut = value.slice(0, Math.max(0, max - 1));
    const atWord = cut.replace(/\s+\S*$/, ""); // end on a whole word when possible
    return `${atWord.length > max * 0.6 ? atWord : cut}…`;
  }
  if (Array.isArray(value)) {
    const items = typeof s.maxItems === "number" ? value.slice(0, s.maxItems) : value;
    return s.items ? items.map((v) => clipToSchema(v, s.items)) : items;
  }
  if (value && typeof value === "object" && s.properties && typeof s.properties === "object") {
    const props = s.properties as Json;
    return Object.fromEntries(Object.entries(value as Json).map(([k, v]) => [k, k in props ? clipToSchema(v, props[k]) : v]));
  }
  return value;
}

function matches(value: unknown, branch: Json): boolean {
  const t = branch.type;
  if (value === null) return t === "null";
  if (Array.isArray(value)) return t === "array";
  if (typeof value === "object") return t === "object";
  return t === typeof value || (t === "integer" && typeof value === "number");
}
