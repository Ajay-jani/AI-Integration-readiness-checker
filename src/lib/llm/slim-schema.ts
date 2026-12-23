/**
 * The JSON Schema sent to a model: structure, types and enums only. Length, count and pattern limits are left out because
 * Gemini refuses the schema with them ("too many states") and Groq rejects a whole answer that is a few characters too
 * long. Nothing is lost: `clipToSchema` trims to the limits afterwards and Zod validates the full schema.
 */
const LIMITS = new Set(["$schema", "maxLength", "minLength", "pattern", "maxItems", "minItems"]);

export function slimSchema(node: unknown, isPropertyMap = false): unknown {
  if (Array.isArray(node)) return node.map((n) => slimSchema(n));
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node as Record<string, unknown>)
      .filter(([k]) => isPropertyMap || !LIMITS.has(k)) // a field may be called "pattern"
      .map(([k, v]) => [k, slimSchema(v, k === "properties" && !isPropertyMap)]),
  );
}
