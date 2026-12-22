const ACRONYMS = /\b(ai|api|b2b|cms|crm|erp|faq|seo|saas|ui|ux)\b/g;

/** "https://site.com/plan-your-visit/" -> "Your Plan your visit page"; "/" -> "Your home page". */
export function pageName(url: string): string {
  let path = "/";
  try {
    path = new URL(url).pathname;
  } catch {}
  const last = decodeURIComponent(path).split("/").filter(Boolean).pop();
  if (!last || /^(index|home|default)(\.[a-z0-9]{2,5})?$/i.test(last)) return "Your home page";
  const words = last.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").trim();
  if (!words || /^\d+$/.test(words)) return "A page on your site";
  const name = words.toLowerCase().replace(ACRONYMS, (w) => w.toUpperCase());
  return `Your ${name.charAt(0).toUpperCase()}${name.slice(1)} page`;
}

/**
 * AI-written sentences sometimes carry their source codes: "…for a reply (E1, E5)." Readers get the sources another way,
 * so the codes are taken out of every text in a saved value. Lists of codes ("E5" on its own) are left alone.
 */
export function withoutCodes<T>(value: T): T {
  if (typeof value === "string") return value.replace(/\s*[([]E\d+(?:\s*(?:,|;|and|&|-|–)\s*E\d+)*[)\]]/g, "") as T;
  if (Array.isArray(value)) return value.map(withoutCodes) as T;
  if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutCodes(v)])) as T;
  return value; // numbers, dates, null
}
