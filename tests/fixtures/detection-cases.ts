/**
 * Labelled detection cases (synthetic but modelled on real page source patterns).
 * Used by tests AND by `npm run eval:detect` (precision/recall). Real-site captures are added in Milestone 4
 * under tests/fixtures/real/ — see docs/AI_EVALUATION.md.
 *
 * expectPresent: technologies that MUST be detected at certainty >= minCertainty
 * expectAbsent:  technologies that must NOT be detected at confirmed/inferred (misleading-signal checks)
 */
export interface DetectionCase {
  name: string;
  url: string;
  headers: Record<string, string>;
  cookies: string[];
  html: string;
  expectPresent: { id: string; min: "confirmed" | "inferred" | "possible" }[];
  expectAbsent: string[];
}

export const DETECTION_CASES: DetectionCase[] = [
  {
    name: "WooCommerce store on WordPress behind Cloudflare",
    url: "https://shop.example.com/",
    headers: { server: "cloudflare", "cf-ray": "8a1b2c3d4e-BOM", link: '<https://shop.example.com/wp-json/>; rel="https://api.w.org/"' },
    cookies: ["woocommerce_items_in_cart", "wp_woocommerce_session_abc"],
    html: `<html><head><meta name="generator" content="WordPress 6.7"><meta name="generator" content="WooCommerce 9.4">
      <link rel="stylesheet" href="/wp-content/plugins/woocommerce/assets/css/woocommerce.css">
      <script src="https://www.googletagmanager.com/gtag/js?id=G-ABC123"></script></head>
      <body class="home woocommerce-page"><form role="search" action="/"><input type="search" name="s"></form>
      <div class="wpcf7"><form action="/contact" method="post"><input name="your-email" type="email"><textarea name="msg"></textarea></form></div>
      <script src="https://embed.tawk.to/abc/default"></script></body></html>`,
    expectPresent: [
      { id: "wordpress", min: "confirmed" },
      { id: "woocommerce", min: "confirmed" },
      { id: "cloudflare", min: "confirmed" },
      { id: "ga4", min: "confirmed" },
      { id: "cf7", min: "confirmed" },
      { id: "tawk", min: "confirmed" },
    ],
    expectAbsent: ["shopify", "nextjs", "magento"],
  },
  {
    name: "Shopify storefront with Klaviyo and Judge.me",
    url: "https://brand.example.com/",
    headers: { "x-shopid": "12345", "powered-by": "Shopify", server: "cloudflare" },
    cookies: ["_shopify_y", "cart_sig"],
    html: `<html><head><script src="https://cdn.shopify.com/s/files/1/theme.js"></script>
      <script>window.Shopify = window.Shopify || {}; Shopify.theme = {"name":"Dawn"};</script>
      <script src="https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=X"></script></head>
      <body><div class="jdgm-widget judgeme"></div><a href="/cart">Cart</a></body></html>`,
    expectPresent: [
      { id: "shopify", min: "confirmed" },
      { id: "klaviyo", min: "confirmed" },
      { id: "judgeme", min: "inferred" },
    ],
    expectAbsent: ["wordpress", "woocommerce"],
  },
  {
    name: "Next.js SaaS on Vercel with Intercom and Stripe",
    url: "https://app.example.io/",
    headers: { "x-vercel-id": "bom1::abc", server: "Vercel", "x-powered-by": "Next.js" },
    cookies: [],
    html: `<html><head><script src="/_next/static/chunks/main-abc.js"></script></head>
      <body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">{"props":{}}</script>
      <script>window.intercomSettings={app_id:"x"};</script><script src="https://widget.intercom.io/widget/x"></script>
      <script src="https://js.stripe.com/v3/"></script></body></html>`,
    expectPresent: [
      { id: "nextjs", min: "confirmed" },
      { id: "react", min: "inferred" },
      { id: "vercel", min: "confirmed" },
      { id: "intercom", min: "confirmed" },
      { id: "stripe", min: "confirmed" },
    ],
    expectAbsent: ["wordpress", "shopify", "nuxt"],
  },
  {
    name: "Misleading: agency blog that only MENTIONS Shopify, WordPress and chatbots",
    url: "https://agency.example.com/blog/platforms",
    headers: { server: "nginx" },
    cookies: [],
    html: `<html><head><title>Shopify vs WordPress</title></head><body>
      <article><h1>Shopify vs WordPress vs WooCommerce in 2026</h1>
      <p>Shopify themes are easy. WordPress powers 40% of the web. Should you add an AI chatbot? Next.js is great too.</p>
      <p>Code sample: Shopify.theme is an object you can inspect in your own store.</p></article></body></html>`,
    expectPresent: [{ id: "nginx", min: "confirmed" }],
    // "Shopify.theme" appears in prose only: script-scoped patterns must ignore it.
    expectAbsent: ["shopify", "wordpress", "woocommerce", "nextjs", "intercom"],
  },
  {
    name: "Static brochure site with no detectable stack",
    url: "https://plain.example.org/",
    headers: {},
    cookies: [],
    html: `<html><head><title>Plain Consulting</title></head><body><h1>Plain Consulting</h1><p>We advise small firms.</p><a href="mailto:hi@plain.example.org">Email</a></body></html>`,
    expectPresent: [],
    expectAbsent: ["wordpress", "shopify", "nextjs", "cloudflare", "ga4"],
  },
  {
    name: "Tour operator on WordPress that sells through FareHarbor",
    url: "https://tours.example.com/",
    headers: {},
    cookies: [],
    html: `<html><head><meta name="generator" content="WordPress 6.6"><script>gtag('config', 'G-ABC123', { 'dimension1': 'fareharbor-sites' });</script></head>
      <body><a href="https://fareharbor.com/embeds/book/tours/items/">Book now</a><p>Our captain loves the harbor.</p></body></html>`,
    expectPresent: [{ id: "fareharbor", min: "confirmed" }],
    expectAbsent: ["peek", "rezdy", "xola", "checkfront", "calendly", "acuity"],
  },
  {
    name: "Nuxt site on Netlify with HubSpot forms and Calendly",
    url: "https://clinic.example.com/",
    headers: { "x-nf-request-id": "01ABC", server: "Netlify" },
    cookies: ["hubspotutk"],
    html: `<html><head><script src="/_nuxt/entry.abc.js"></script></head><body>
      <div id="__nuxt"></div><script>window.__NUXT__={}</script>
      <script src="//js.hsforms.net/forms/embed/v2.js"></script>
      <iframe src="https://calendly.com/clinic/consult"></iframe></body></html>`,
    expectPresent: [
      { id: "nuxt", min: "confirmed" },
      { id: "vue", min: "inferred" },
      { id: "netlify", min: "confirmed" },
      { id: "hubspot", min: "confirmed" },
      { id: "calendly", min: "confirmed" },
    ],
    expectAbsent: ["nextjs", "react"],
  },
];
