/**
 * Deterministic technology fingerprints (authored in-house; no third-party ruleset licence issues).
 *
 * Strength semantics:
 *  - decisive: practically unique to the technology (e.g. Shopify's own CDN + Shopify global). One is enough to confirm.
 *  - strong:   very characteristic, but could appear for other reasons (a copied asset, a plugin).
 *  - weak:     suggestive only (generic class names, text mentions).
 *
 * Add a rule => add/adjust a fixture in tests/fixtures and re-run `npm run eval:detect`.
 */

/** Tools that take bookings: finding one proves the site takes bookings. */
export const BOOKING_TOOLS = new Set(["calendly", "fareharbor", "peek", "rezdy", "bokun", "checkfront", "xola", "acuity", "opentable", "sevenrooms", "mindbody"]);

export const RULESET_VERSION = "detect-rules@2026.12.2";

export type Strength = "decisive" | "strong" | "weak";

export type Pattern =
  | { type: "header"; name: string; value?: RegExp; strength: Strength }
  | { type: "cookie"; name: RegExp; strength: Strength }
  | { type: "script"; src: RegExp; strength: Strength }
  | { type: "url"; href: RegExp; strength: Strength } // stylesheets, iframes, links
  | { type: "meta"; name: string; content: RegExp; strength: Strength }
  | { type: "html"; regex: RegExp; strength: Strength; label: string; scope?: "script" }; // scope "script": inline <script> code only (ignores prose mentions)

export interface TechRule {
  id: string;
  name: string;
  category: TechCategory;
  patterns: Pattern[];
  implies?: string[];
  /** Known integration surfaces, used by the opportunity engine (facts about the platform, not the site). */
  integration?: string;
}

export type TechCategory =
  | "cms"
  | "ecommerce"
  | "framework"
  | "hosting_cdn"
  | "web_server"
  | "language"
  | "analytics"
  | "tag_manager"
  | "marketing_automation"
  | "crm"
  | "live_chat"
  | "ai_assistant"
  | "payments"
  | "forms_scheduling"
  | "search"
  | "auth"
  | "security"
  | "reviews_ugc"
  | "headless_cms"
  | "backend_service";

export const CATEGORY_LABELS: Record<TechCategory, string> = {
  cms: "Content management",
  ecommerce: "eCommerce platform",
  framework: "Frontend framework",
  hosting_cdn: "Hosting & CDN",
  web_server: "Web server",
  language: "Server language",
  analytics: "Analytics",
  tag_manager: "Tag management",
  marketing_automation: "Marketing automation",
  crm: "CRM",
  live_chat: "Live chat & support",
  ai_assistant: "Existing AI assistant",
  payments: "Payments",
  forms_scheduling: "Forms & scheduling",
  search: "Site search",
  auth: "Authentication",
  security: "Security",
  reviews_ugc: "Reviews & UGC",
  headless_cms: "Headless CMS",
  backend_service: "Backend services",
};

export const RULES: TechRule[] = [
  // ---------- CMS / eCommerce ----------
  {
    id: "wordpress",
    name: "WordPress",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /^WordPress/i, strength: "decisive" },
      { type: "html", regex: /\/wp-content\/(themes|plugins|uploads)\//i, strength: "strong", label: "/wp-content/ asset paths" },
      { type: "html", regex: /\/wp-includes\//i, strength: "strong", label: "/wp-includes/ asset paths" },
      { type: "header", name: "link", value: /rel="https:\/\/api\.w\.org\/"/i, strength: "decisive" },
      { type: "cookie", name: /^wordpress_|^wp-settings/i, strength: "strong" },
    ],
    integration: "WordPress REST API (/wp-json), custom plugins, webhooks via plugins",
  },
  {
    id: "woocommerce",
    name: "WooCommerce",
    category: "ecommerce",
    implies: ["wordpress"],
    patterns: [
      { type: "html", regex: /\/wp-content\/plugins\/woocommerce\//i, strength: "decisive", label: "WooCommerce plugin assets" },
      { type: "html", regex: /\bwoocommerce-(page|cart|checkout|no-js)\b/i, strength: "strong", label: "WooCommerce body classes" },
      { type: "cookie", name: /^woocommerce_|^wp_woocommerce_session/i, strength: "decisive" },
      { type: "meta", name: "generator", content: /WooCommerce/i, strength: "decisive" },
    ],
    integration: "WooCommerce REST API (products, orders, customers), webhooks",
  },
  {
    id: "shopify",
    name: "Shopify",
    category: "ecommerce",
    patterns: [
      { type: "script", src: /cdn\.shopify\.com\//i, strength: "strong" },
      { type: "html", regex: /\bShopify\.(theme|shop|routes)\b/, strength: "decisive", label: "Shopify storefront globals", scope: "script" },
      { type: "header", name: "x-shopid", strength: "decisive" },
      { type: "header", name: "powered-by", value: /Shopify/i, strength: "decisive" },
      { type: "cookie", name: /^_shopify_(y|s|sa_t)$|^cart_sig$/i, strength: "strong" },
    ],
    integration: "Shopify Admin & Storefront GraphQL APIs, app embeds / theme app extensions, webhooks",
  },
  {
    id: "magento",
    name: "Adobe Commerce (Magento)",
    category: "ecommerce",
    patterns: [
      { type: "html", regex: /\/static\/version\d+\/frontend\//i, strength: "strong", label: "Magento static asset path" },
      { type: "html", regex: /Magento_[A-Z][A-Za-z]+\//, strength: "decisive", label: "Magento module references" },
      { type: "cookie", name: /^(mage-cache-storage|form_key|mage-messages)$/i, strength: "strong" },
    ],
    integration: "Magento REST/GraphQL APIs, extensions",
  },
  {
    id: "bigcommerce",
    name: "BigCommerce",
    category: "ecommerce",
    patterns: [
      { type: "script", src: /bigcommerce\.com\/|cdn\d*\.bigcommerce\.com/i, strength: "strong" },
      { type: "html", regex: /stencil-utils|BCData\s*=/, strength: "decisive", label: "BigCommerce Stencil globals", scope: "script" },
      { type: "cookie", name: /^SHOP_SESSION_TOKEN$/i, strength: "decisive" },
    ],
    integration: "BigCommerce REST/GraphQL Storefront APIs, apps, webhooks",
  },
  {
    id: "wix",
    name: "Wix",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /Wix\.com/i, strength: "decisive" },
      { type: "script", src: /static\.parastorage\.com|static\.wixstatic\.com/i, strength: "strong" },
      { type: "header", name: "x-wix-request-id", strength: "decisive" },
    ],
    integration: "Wix Velo / Wix REST APIs (limited server access)",
  },
  {
    id: "squarespace",
    name: "Squarespace",
    category: "cms",
    patterns: [
      { type: "html", regex: /static1\.squarespace\.com|Static\.SQUARESPACE_CONTEXT/i, strength: "decisive", label: "Squarespace assets/context" },
      { type: "header", name: "server", value: /Squarespace/i, strength: "decisive" },
    ],
    integration: "Squarespace Commerce APIs (limited), code injection",
  },
  {
    id: "webflow",
    name: "Webflow",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /Webflow/i, strength: "decisive" },
      { type: "html", regex: /\bdata-wf-(page|site)=/i, strength: "decisive", label: "Webflow data-wf attributes" },
      { type: "script", src: /assets\.website-files\.com|cdn\.prod\.website-files\.com/i, strength: "strong" },
    ],
    integration: "Webflow Data API (CMS collections, forms), custom code embeds",
  },
  {
    id: "drupal",
    name: "Drupal",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /^Drupal/i, strength: "decisive" },
      { type: "header", name: "x-generator", value: /Drupal/i, strength: "decisive" },
      { type: "html", regex: /drupal-settings-json|\/sites\/default\/files\//i, strength: "strong", label: "Drupal settings / files path" },
    ],
    integration: "Drupal JSON:API / REST modules",
  },
  {
    id: "joomla",
    name: "Joomla",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /Joomla/i, strength: "decisive" },
      { type: "html", regex: /\/media\/jui\/|\/components\/com_[a-z]+/i, strength: "strong", label: "Joomla component paths" },
    ],
  },
  {
    id: "ghost",
    name: "Ghost",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /^Ghost/i, strength: "decisive" },
      { type: "html", regex: /\/ghost\/api\/content\//i, strength: "strong", label: "Ghost Content API calls" },
    ],
    integration: "Ghost Content & Admin APIs",
  },
  {
    id: "hubspot-cms",
    name: "HubSpot CMS",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /HubSpot/i, strength: "decisive" },
      { type: "header", name: "x-hs-hub-id", strength: "strong" },
    ],
    implies: ["hubspot"],
  },
  {
    id: "framer",
    name: "Framer",
    category: "cms",
    patterns: [
      { type: "meta", name: "generator", content: /Framer/i, strength: "decisive" },
      { type: "script", src: /framerusercontent\.com|framer\.com\/m\//i, strength: "strong" },
    ],
  },
  {
    id: "prestashop",
    name: "PrestaShop",
    category: "ecommerce",
    patterns: [
      { type: "meta", name: "generator", content: /PrestaShop/i, strength: "decisive" },
      { type: "html", regex: /var prestashop\s*=|\bprestashop\b.*\bstatic_token\b/i, strength: "decisive", label: "PrestaShop JS globals", scope: "script" },
    ],
  },

  // ---------- Headless CMS / backend services (visible through asset URLs) ----------
  { id: "contentful", name: "Contentful", category: "headless_cms", patterns: [{ type: "html", regex: /images\.ctfassets\.net|cdn\.contentful\.com/i, strength: "strong", label: "Contentful asset CDN" }], integration: "Contentful Content Delivery/Management APIs" },
  { id: "sanity", name: "Sanity", category: "headless_cms", patterns: [{ type: "html", regex: /cdn\.sanity\.io/i, strength: "strong", label: "Sanity asset CDN" }], integration: "Sanity GROQ / HTTP APIs" },
  { id: "storyblok", name: "Storyblok", category: "headless_cms", patterns: [{ type: "html", regex: /a\.storyblok\.com/i, strength: "strong", label: "Storyblok asset CDN" }] },
  { id: "strapi", name: "Strapi", category: "headless_cms", patterns: [{ type: "header", name: "x-powered-by", value: /Strapi/i, strength: "decisive" }] },
  { id: "directus", name: "Directus", category: "headless_cms", patterns: [{ type: "html", regex: /\/assets\/[0-9a-f-]{36}\?(key|width)=/i, strength: "weak", label: "Directus-style asset URLs" }] },
  { id: "supabase", name: "Supabase", category: "backend_service", patterns: [{ type: "html", regex: /[a-z0-9]{20}\.supabase\.co/i, strength: "strong", label: "Supabase project URL" }], integration: "Postgres + pgvector, Edge Functions" },
  { id: "firebase", name: "Firebase", category: "backend_service", patterns: [{ type: "html", regex: /firebaseapp\.com|firebaseio\.com|firebase\/app/i, strength: "strong", label: "Firebase SDK/config" }] },

  // ---------- Frameworks ----------
  {
    id: "nextjs",
    name: "Next.js",
    category: "framework",
    implies: ["react"],
    patterns: [
      { type: "header", name: "x-powered-by", value: /Next\.js/i, strength: "decisive" },
      { type: "html", regex: /\/_next\/static\//, strength: "decisive", label: "/_next/static/ bundles" },
      { type: "html", regex: /id="__NEXT_DATA__"|self\.__next_f/, strength: "decisive", label: "Next.js data/flight payload" },
    ],
    integration: "Custom code: API routes / server actions; full control over integrations",
  },
  {
    id: "nuxt",
    name: "Nuxt",
    category: "framework",
    implies: ["vue"],
    patterns: [
      { type: "html", regex: /\/_nuxt\//, strength: "decisive", label: "/_nuxt/ bundles" },
      { type: "html", regex: /window\.__NUXT__|id="__NUXT_DATA__"/, strength: "decisive", label: "Nuxt payload", scope: "script" },
    ],
    integration: "Custom code: server routes (Nitro)",
  },
  { id: "gatsby", name: "Gatsby", category: "framework", implies: ["react"], patterns: [{ type: "html", regex: /id="___gatsby"/, strength: "decisive", label: "Gatsby root element" }, { type: "meta", name: "generator", content: /Gatsby/i, strength: "decisive" }] },
  { id: "remix", name: "Remix / React Router", category: "framework", implies: ["react"], patterns: [{ type: "html", regex: /window\.__remixContext|__reactRouterContext/, strength: "decisive", label: "Remix context", scope: "script" }] },
  { id: "sveltekit", name: "SvelteKit", category: "framework", patterns: [{ type: "html", regex: /__sveltekit_|data-sveltekit-/, strength: "decisive", label: "SvelteKit markers" }] },
  { id: "astro", name: "Astro", category: "framework", patterns: [{ type: "meta", name: "generator", content: /^Astro/i, strength: "decisive" }, { type: "html", regex: /<astro-island/, strength: "decisive", label: "astro-island elements" }] },
  { id: "angular", name: "Angular", category: "framework", patterns: [{ type: "html", regex: /\sng-version="\d/, strength: "decisive", label: "ng-version attribute" }] },
  { id: "react", name: "React", category: "framework", patterns: [{ type: "html", regex: /data-reactroot|react-dom(\.production)?(\.min)?\.js/i, strength: "strong", label: "React root / bundle" }] },
  { id: "vue", name: "Vue.js", category: "framework", patterns: [{ type: "html", regex: /\sdata-v-[0-9a-f]{8}\b/, strength: "strong", label: "Vue scoped-style attributes" }, { type: "script", src: /vue(\.runtime)?(\.global)?(\.prod)?(\.min)?\.js/i, strength: "strong" }] },
  { id: "jquery", name: "jQuery", category: "framework", patterns: [{ type: "script", src: /jquery(-\d[\d.]*)?(\.min)?\.js/i, strength: "strong" }] },

  // ---------- Hosting / CDN / servers ----------
  { id: "vercel", name: "Vercel", category: "hosting_cdn", patterns: [{ type: "header", name: "x-vercel-id", strength: "decisive" }, { type: "header", name: "server", value: /^Vercel/i, strength: "decisive" }] },
  { id: "netlify", name: "Netlify", category: "hosting_cdn", patterns: [{ type: "header", name: "x-nf-request-id", strength: "decisive" }, { type: "header", name: "server", value: /^Netlify/i, strength: "decisive" }] },
  { id: "cloudflare", name: "Cloudflare", category: "hosting_cdn", patterns: [{ type: "header", name: "cf-ray", strength: "decisive" }, { type: "header", name: "server", value: /^cloudflare/i, strength: "decisive" }] },
  { id: "cloudfront", name: "Amazon CloudFront", category: "hosting_cdn", patterns: [{ type: "header", name: "x-amz-cf-id", strength: "decisive" }, { type: "header", name: "via", value: /CloudFront/i, strength: "decisive" }] },
  { id: "aws-s3", name: "Amazon S3", category: "hosting_cdn", patterns: [{ type: "header", name: "server", value: /^AmazonS3/i, strength: "decisive" }] },
  { id: "fastly", name: "Fastly", category: "hosting_cdn", patterns: [{ type: "header", name: "x-served-by", value: /cache-[a-z]{3}/i, strength: "strong" }, { type: "header", name: "x-fastly-request-id", strength: "decisive" }] },
  { id: "akamai", name: "Akamai", category: "hosting_cdn", patterns: [{ type: "header", name: "x-akamai-transformed", strength: "decisive" }, { type: "header", name: "server", value: /AkamaiGHost/i, strength: "decisive" }] },
  { id: "azure", name: "Microsoft Azure", category: "hosting_cdn", patterns: [{ type: "header", name: "x-azure-ref", strength: "decisive" }, { type: "header", name: "x-ms-request-id", strength: "strong" }] },
  { id: "wpengine", name: "WP Engine", category: "hosting_cdn", implies: ["wordpress"], patterns: [{ type: "header", name: "x-powered-by", value: /WP Engine/i, strength: "decisive" }, { type: "header", name: "wpe-backend", strength: "decisive" }] },
  { id: "kinsta", name: "Kinsta", category: "hosting_cdn", patterns: [{ type: "header", name: "x-kinsta-cache", strength: "decisive" }] },
  { id: "heroku", name: "Heroku", category: "hosting_cdn", patterns: [{ type: "header", name: "via", value: /vegur/i, strength: "strong" }] },
  { id: "nginx", name: "Nginx", category: "web_server", patterns: [{ type: "header", name: "server", value: /^nginx/i, strength: "decisive" }] },
  { id: "apache", name: "Apache HTTP Server", category: "web_server", patterns: [{ type: "header", name: "server", value: /^Apache/i, strength: "decisive" }] },
  { id: "litespeed", name: "LiteSpeed", category: "web_server", patterns: [{ type: "header", name: "server", value: /LiteSpeed/i, strength: "decisive" }] },
  { id: "iis", name: "Microsoft IIS", category: "web_server", patterns: [{ type: "header", name: "server", value: /Microsoft-IIS/i, strength: "decisive" }] },
  { id: "php", name: "PHP", category: "language", patterns: [{ type: "header", name: "x-powered-by", value: /PHP/i, strength: "decisive" }, { type: "cookie", name: /^PHPSESSID$/, strength: "strong" }] },
  { id: "aspnet", name: "ASP.NET", category: "language", patterns: [{ type: "header", name: "x-aspnet-version", strength: "decisive" }, { type: "header", name: "x-powered-by", value: /ASP\.NET/i, strength: "decisive" }, { type: "cookie", name: /^ASP\.NET_SessionId$|^\.AspNetCore\./i, strength: "decisive" }] },
  { id: "express", name: "Express (Node.js)", category: "language", patterns: [{ type: "header", name: "x-powered-by", value: /^Express$/i, strength: "decisive" }] },
  { id: "java", name: "Java (servlet)", category: "language", patterns: [{ type: "cookie", name: /^JSESSIONID$/, strength: "strong" }] },

  // ---------- Analytics / tags / marketing ----------
  { id: "ga4", name: "Google Analytics 4", category: "analytics", patterns: [{ type: "script", src: /googletagmanager\.com\/gtag\/js\?id=G-/i, strength: "decisive" }, { type: "html", regex: /gtag\(\s*['"]config['"]\s*,\s*['"]G-[A-Z0-9]+/, strength: "decisive", label: "gtag config G- id", scope: "script" }] },
  { id: "gtm", name: "Google Tag Manager", category: "tag_manager", patterns: [{ type: "script", src: /googletagmanager\.com\/gtm\.js/i, strength: "decisive" }, { type: "html", regex: /googletagmanager\.com\/ns\.html\?id=GTM-|GTM-[A-Z0-9]{5,8}/, strength: "strong", label: "GTM container id" }] },
  { id: "meta-pixel", name: "Meta Pixel", category: "analytics", patterns: [{ type: "html", regex: /connect\.facebook\.net\/[a-z_A-Z]+\/fbevents\.js/, strength: "decisive", label: "fbevents.js" }] },
  { id: "hotjar", name: "Hotjar", category: "analytics", patterns: [{ type: "html", regex: /static\.hotjar\.com|hotjar\.com\/c\/hotjar-/i, strength: "decisive", label: "Hotjar script" }] },
  { id: "clarity", name: "Microsoft Clarity", category: "analytics", patterns: [{ type: "html", regex: /clarity\.ms\/tag\//i, strength: "decisive", label: "Clarity tag" }] },
  { id: "segment", name: "Segment", category: "analytics", patterns: [{ type: "html", regex: /cdn\.segment\.com\/analytics\.js/i, strength: "decisive", label: "Segment analytics.js" }] },
  { id: "mixpanel", name: "Mixpanel", category: "analytics", patterns: [{ type: "html", regex: /cdn\.mxpnl\.com|mixpanel\.init\(/i, strength: "decisive", label: "Mixpanel SDK", scope: "script" }] },
  { id: "plausible", name: "Plausible", category: "analytics", patterns: [{ type: "script", src: /plausible\.io\/js\//i, strength: "decisive" }] },
  { id: "matomo", name: "Matomo", category: "analytics", patterns: [{ type: "html", regex: /matomo\.js|piwik\.js|_paq\.push/i, strength: "strong", label: "Matomo tracker", scope: "script" }] },
  { id: "hubspot", name: "HubSpot", category: "marketing_automation", patterns: [{ type: "script", src: /js\.hs-scripts\.com|js\.hsforms\.net|js\.hs-analytics\.net/i, strength: "decisive" }, { type: "cookie", name: /^hubspotutk$|^__hstc$/i, strength: "decisive" }], integration: "HubSpot CRM APIs, workflows, custom objects" },
  { id: "klaviyo", name: "Klaviyo", category: "marketing_automation", patterns: [{ type: "script", src: /static\.klaviyo\.com|klaviyo\.com\/onsite/i, strength: "decisive" }], integration: "Klaviyo APIs (profiles, events, flows)" },
  { id: "mailchimp", name: "Mailchimp", category: "marketing_automation", patterns: [{ type: "html", regex: /list-manage\.com\/subscribe|chimpstatic\.com/i, strength: "strong", label: "Mailchimp embed" }] },
  { id: "salesforce", name: "Salesforce", category: "crm", patterns: [{ type: "html", regex: /force\.com\/|salesforce\.com\/servlet\/servlet\.WebToLead|pardot\.com|pi\.pardot\.com/i, strength: "strong", label: "Salesforce / Pardot endpoint" }], integration: "Salesforce REST APIs, Einstein, Flows" },
  { id: "zoho", name: "Zoho", category: "crm", patterns: [{ type: "html", regex: /salesiq\.zoho\.|crm\.zoho\.|zohopublic\./i, strength: "strong", label: "Zoho script/form" }] },

  // ---------- Support & chat ----------
  { id: "intercom", name: "Intercom", category: "live_chat", patterns: [{ type: "html", regex: /widget\.intercom\.io|js\.intercomcdn\.com|window\.intercomSettings/i, strength: "decisive", label: "Intercom widget" }], integration: "Intercom APIs, Fin AI agent, custom actions" },
  { id: "zendesk", name: "Zendesk", category: "live_chat", patterns: [{ type: "html", regex: /static\.zdassets\.com|zopim/i, strength: "decisive", label: "Zendesk widget" }, { type: "url", href: /\.zendesk\.com\//i, strength: "strong" }], integration: "Zendesk Support & Help Center APIs" },
  { id: "freshdesk", name: "Freshworks (Freshdesk/Freshchat)", category: "live_chat", patterns: [{ type: "html", regex: /wchat\.freshchat\.com|widget\.freshworks\.com|freshdesk\.com\/widgets/i, strength: "decisive", label: "Freshworks widget" }] },
  { id: "drift", name: "Drift", category: "live_chat", patterns: [{ type: "html", regex: /js\.driftt\.com|drift\.load\(/i, strength: "decisive", label: "Drift widget", scope: "script" }] },
  { id: "tawk", name: "Tawk.to", category: "live_chat", patterns: [{ type: "html", regex: /embed\.tawk\.to/i, strength: "decisive", label: "Tawk.to widget" }] },
  { id: "crisp", name: "Crisp", category: "live_chat", patterns: [{ type: "html", regex: /client\.crisp\.chat/i, strength: "decisive", label: "Crisp widget" }] },
  { id: "livechat", name: "LiveChat", category: "live_chat", patterns: [{ type: "html", regex: /cdn\.livechatinc\.com/i, strength: "decisive", label: "LiveChat widget" }] },
  { id: "tidio", name: "Tidio", category: "live_chat", patterns: [{ type: "html", regex: /code\.tidio\.co/i, strength: "decisive", label: "Tidio widget" }] },
  { id: "gorgias", name: "Gorgias", category: "live_chat", patterns: [{ type: "html", regex: /config\.gorgias\.chat|gorgias-chat/i, strength: "decisive", label: "Gorgias chat" }] },
  { id: "whatsapp-link", name: "WhatsApp click-to-chat", category: "live_chat", patterns: [{ type: "url", href: /wa\.me\/|api\.whatsapp\.com\/send/i, strength: "strong" }, { type: "html", regex: /href="https?:\/\/(wa\.me|api\.whatsapp\.com)\//i, strength: "strong", label: "WhatsApp link" }] },

  // ---------- Existing AI assistants ----------
  { id: "chatbase", name: "Chatbase", category: "ai_assistant", patterns: [{ type: "html", regex: /chatbase\.co\/embed|www\.chatbase\.co\/chatbot-iframe/i, strength: "decisive", label: "Chatbase embed" }] },
  { id: "voiceflow", name: "Voiceflow", category: "ai_assistant", patterns: [{ type: "html", regex: /cdn\.voiceflow\.com|voiceflow\.chat\.load/i, strength: "decisive", label: "Voiceflow widget", scope: "script" }] },
  { id: "botpress", name: "Botpress", category: "ai_assistant", patterns: [{ type: "html", regex: /cdn\.botpress\.cloud|mediafiles\.botpress\.cloud/i, strength: "decisive", label: "Botpress webchat" }] },
  { id: "ada", name: "Ada", category: "ai_assistant", patterns: [{ type: "html", regex: /static\.ada\.support/i, strength: "decisive", label: "Ada embed" }] },
  { id: "kapa", name: "kapa.ai", category: "ai_assistant", patterns: [{ type: "html", regex: /widget\.kapa\.ai/i, strength: "decisive", label: "kapa.ai widget" }] },
  { id: "inkeep", name: "Inkeep", category: "ai_assistant", patterns: [{ type: "html", regex: /@inkeep\/|unpkg\.com\/@inkeep/i, strength: "decisive", label: "Inkeep widget" }] },
  { id: "generic-ai-wording", name: "AI assistant wording (unverified)", category: "ai_assistant", patterns: [{ type: "html", regex: /\b(ai[- ]assistant|ask ai|chat with ai|ai chatbot)\b/i, strength: "weak", label: "AI-assistant wording" }] },

  // ---------- Payments ----------
  { id: "stripe", name: "Stripe", category: "payments", patterns: [{ type: "script", src: /js\.stripe\.com/i, strength: "decisive" }, { type: "url", href: /buy\.stripe\.com|checkout\.stripe\.com/i, strength: "decisive" }] },
  { id: "paypal", name: "PayPal", category: "payments", patterns: [{ type: "script", src: /paypal\.com\/sdk\/js|paypalobjects\.com/i, strength: "decisive" }] },
  { id: "razorpay", name: "Razorpay", category: "payments", patterns: [{ type: "script", src: /checkout\.razorpay\.com/i, strength: "decisive" }] },
  { id: "square", name: "Square", category: "payments", patterns: [{ type: "script", src: /squarecdn\.com|square\.site/i, strength: "strong" }] },
  { id: "klarna", name: "Klarna", category: "payments", patterns: [{ type: "html", regex: /klarnaservices\.com|js\.klarna\.com/i, strength: "decisive", label: "Klarna messaging" }] },

  // ---------- Forms, scheduling, search, auth, security, reviews ----------
  { id: "calendly", name: "Calendly", category: "forms_scheduling", patterns: [{ type: "html", regex: /assets\.calendly\.com|calendly\.com\/[a-z0-9-]+/i, strength: "decisive", label: "Calendly embed/link" }] },
  { id: "fareharbor", name: "FareHarbor", category: "forms_scheduling", integration: "FareHarbor booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /fareharbor\.com\/|['\"]fareharbor-sites['\"]/i, strength: "decisive", label: "FareHarbor booking link or embed" }] },
  { id: "peek", name: "Peek Pro", category: "forms_scheduling", integration: "Peek Pro booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /(?:book|js)\.peek\.com\//i, strength: "decisive", label: "Peek Pro booking link or embed" }] },
  { id: "rezdy", name: "Rezdy", category: "forms_scheduling", integration: "Rezdy booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /[a-z0-9-]+\.rezdy\.com\//i, strength: "decisive", label: "Rezdy booking link or embed" }] },
  { id: "bokun", name: "Bókun", category: "forms_scheduling", integration: "Bókun booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /widgets\.bokun\.io\//i, strength: "decisive", label: "Bókun booking link or embed" }] },
  { id: "checkfront", name: "Checkfront", category: "forms_scheduling", integration: "Checkfront booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /[a-z0-9-]+\.checkfront\.(?:com|co\.uk)\//i, strength: "decisive", label: "Checkfront booking link or embed" }] },
  { id: "xola", name: "Xola", category: "forms_scheduling", integration: "Xola booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /(?:checkout|x2-checkout)\.xola\.(?:com|app)/i, strength: "decisive", label: "Xola booking link or embed" }] },
  { id: "acuity", name: "Acuity Scheduling", category: "forms_scheduling", integration: "Acuity Scheduling booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /(?:app|embed)\.acuityscheduling\.com|\.as\.me\//i, strength: "decisive", label: "Acuity Scheduling booking link or embed" }] },
  { id: "opentable", name: "OpenTable", category: "forms_scheduling", integration: "OpenTable booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /opentable\.[a-z.]+\/(?:widget|restref|r\/|restaurant\/profile)/i, strength: "decisive", label: "OpenTable booking link or embed" }] },
  { id: "sevenrooms", name: "SevenRooms", category: "forms_scheduling", integration: "SevenRooms booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /sevenrooms\.com\/(?:reservations|widget|explore)/i, strength: "decisive", label: "SevenRooms booking link or embed" }] },
  { id: "mindbody", name: "Mindbody", category: "forms_scheduling", integration: "Mindbody booking link or widget; its API needs the client's account", patterns: [{ type: "html", regex: /(?:widgets|clients)\.mindbodyonline\.com/i, strength: "decisive", label: "Mindbody booking link or embed" }] },
  { id: "typeform", name: "Typeform", category: "forms_scheduling", patterns: [{ type: "html", regex: /embed\.typeform\.com|\.typeform\.com\/to\//i, strength: "decisive", label: "Typeform embed" }] },
  { id: "gravity-forms", name: "Gravity Forms", category: "forms_scheduling", implies: ["wordpress"], patterns: [{ type: "html", regex: /gform_wrapper|plugins\/gravityforms\//i, strength: "decisive", label: "Gravity Forms markup" }] },
  { id: "cf7", name: "Contact Form 7", category: "forms_scheduling", implies: ["wordpress"], patterns: [{ type: "html", regex: /wpcf7|plugins\/contact-form-7\//i, strength: "decisive", label: "Contact Form 7 markup" }] },
  { id: "google-forms", name: "Google Forms", category: "forms_scheduling", patterns: [{ type: "url", href: /docs\.google\.com\/forms\//i, strength: "decisive" }] },
  { id: "algolia", name: "Algolia", category: "search", patterns: [{ type: "html", regex: /algolianet\.com|algolia\.net|algoliasearch/i, strength: "decisive", label: "Algolia client" }] },
  { id: "searchanise", name: "Searchanise", category: "search", patterns: [{ type: "html", regex: /searchanise/i, strength: "decisive", label: "Searchanise" }] },
  { id: "klevu", name: "Klevu", category: "search", patterns: [{ type: "html", regex: /js\.klevu\.com/i, strength: "decisive", label: "Klevu" }] },
  { id: "auth0", name: "Auth0", category: "auth", patterns: [{ type: "html", regex: /cdn\.auth0\.com|\.auth0\.com\/authorize/i, strength: "decisive", label: "Auth0" }] },
  { id: "clerk", name: "Clerk", category: "auth", patterns: [{ type: "html", regex: /clerk\.accounts\.dev|clerk\.[a-z.]+\/npm\/@clerk/i, strength: "decisive", label: "Clerk" }] },
  { id: "recaptcha", name: "Google reCAPTCHA", category: "security", patterns: [{ type: "script", src: /google\.com\/recaptcha\/|gstatic\.com\/recaptcha/i, strength: "decisive" }] },
  { id: "hcaptcha", name: "hCaptcha", category: "security", patterns: [{ type: "script", src: /hcaptcha\.com\/1\/api\.js/i, strength: "decisive" }] },
  { id: "turnstile", name: "Cloudflare Turnstile", category: "security", patterns: [{ type: "script", src: /challenges\.cloudflare\.com\/turnstile/i, strength: "decisive" }] },
  { id: "yotpo", name: "Yotpo", category: "reviews_ugc", patterns: [{ type: "html", regex: /staticw2\.yotpo\.com|cdn-widgetsrepository\.yotpo\.com/i, strength: "decisive", label: "Yotpo" }] },
  { id: "judgeme", name: "Judge.me", category: "reviews_ugc", patterns: [{ type: "html", regex: /judge\.me|judgeme/i, strength: "strong", label: "Judge.me" }] },
  { id: "trustpilot", name: "Trustpilot", category: "reviews_ugc", patterns: [{ type: "html", regex: /widget\.trustpilot\.com/i, strength: "decisive", label: "Trustpilot widget" }] },
];

export const RULES_BY_ID = new Map(RULES.map((r) => [r.id, r]));
