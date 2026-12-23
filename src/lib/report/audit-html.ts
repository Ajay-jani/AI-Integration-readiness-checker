import { missingText, pagesReadText, GROUP_PLAIN, scoreColor, scoreScale, plainCertainty, plainDetail, plainItem, SCORE_PLAIN, scoreSentence, strongestFirst } from "./plain";
import type { PublicReport } from "./public";

/**
 * The full audit as one self-contained HTML document (inline CSS, logo inlined). Used for the PDF (Playwright
 * page.pdf with all network requests blocked) and as the printable fallback when no browser is available.
 * All values that come from the scanned website are escaped: website text is untrusted.
 */
export function escapeHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const fmt = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d)) : "");

export function renderAuditHtml(r: PublicReport, opts: { logoSvg?: string; reportUrl?: string; autoPrint?: boolean } = {}): string {
  const e = escapeHtml;
  const rd = r.readiness;
  const logo = opts.logoSvg ? `<img class="logo" alt="Encircle Technologies" src="data:image/svg+xml;base64,${Buffer.from(opts.logoSvg).toString("base64")}">` : `<strong>Encircle Technologies</strong>`;
  const components = strongestFirst(rd?.components ?? [])
    .map(
      (c) => `<tr><td><strong>${e(SCORE_PLAIN[c.key]?.label ?? c.label)}</strong><div class="muted">${e(scoreSentence(c))}</div></td><td class="num">${c.points} of ${c.max}</td><td class="barcell"><div class="bar"><span style="width:${Math.round((c.points / c.max) * 100)}%"></span></div></td></tr>`,
    )
    .join("");
  const signals = (rd?.signals ?? [])
    .map(
      (g) =>
        `<div class="sig"><h4>${e(GROUP_PLAIN[g.key] ?? g.label)}</h4><ul>${g.items
          .map((i) => `<li class="${i.status}"><span class="dot"></span>${e(plainItem(i.label))}${i.detail ? ` <span class="muted">(${e(plainDetail(i.detail))})</span>` : ""}${i.certainty && i.certainty !== "confirmed" && i.status === "found" ? ` <span class="muted">· ${e(plainCertainty(i.certainty))}</span>` : ""}${i.status === "not_found" ? ` <span class="muted">${e(missingText(i.label))}</span>` : ""}</li>`)
          .join("")}</ul></div>`,
    )
    .join("");
  const cards = r.cards
    .map(
      (c, i) => `<section class="card">
  <div class="card-head"><span class="idx">${i + 1}</span><div><h3>${e(c.title)}</h3><div class="tags"><span class="tag gold">${e(c.effortLabel)}</span><span class="tag">${e(c.connectionLabel)}</span></div></div></div>
  <div class="cols">
    <div><h5>What it does</h5><p>${e(c.whatItDoes)}</p></div>
    <div><h5>What you gain</h5><p>${e(c.businessValue)}</p></div>
    <div><h5>How we&rsquo;d add it</h5><p>${e(c.howWeAddIt)}</p></div>
  </div>
  ${c.basedOn.length ? `<p class="based"><strong>Why we suggest this:</strong> ${c.basedOn.map((b) => e(b.text)).join(" · ")}</p>` : ""}
</section>`,
    )
    .join("");

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>AI Integration Readiness - ${e(r.host)}</title>
<style>
@page{size:A4;margin:16mm 14mm}
*{box-sizing:border-box}body{font-family:Inter,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1f1d26;font-size:10.5pt;line-height:1.5;margin:0}
.logo{height:34px}.top{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #eda800;padding-bottom:10px;margin-bottom:18px}
.eyebrow{font:700 8.5pt/1 Inter,-apple-system,"Segoe UI",Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#b87e00}
h1{font-size:22pt;letter-spacing:-.03em;margin:6px 0 2px}h2{font-size:14pt;margin:22px 0 8px;letter-spacing:-.02em}h3{font-size:12pt;margin:0}h4{margin:0 0 6px;font-size:10pt}h5{margin:0 0 3px;font-size:8.5pt;text-transform:uppercase;letter-spacing:.06em;color:#6b6778}
.muted{color:#6b6778;font-size:9pt}.hero{display:flex;gap:18px;align-items:center;background:#fffaf0;border:1px solid #f3dca0;border-radius:14px;padding:16px 18px}
.score{width:96px;height:96px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(${rd ? scoreColor(rd.score).stroke : "#eda800"} ${rd ? rd.score * 3.6 : 0}deg,#efe8d8 0);flex:none}
.score div{width:76px;height:76px;border-radius:50%;background:#fff;display:grid;place-items:center;font-weight:800;font-size:22pt}
table{width:100%;border-collapse:collapse}td{padding:7px 6px;border-bottom:1px solid #e7e3da;vertical-align:top}.num{white-space:nowrap;font-weight:700;width:52px}.barcell{width:110px}
.bar{height:6px;background:#efe8d8;border-radius:9px;overflow:hidden;margin-top:6px}.bar span{display:block;height:100%;background:#eda800}
.sigs{display:grid;grid-template-columns:1fr 1fr;gap:10px}.sig{border:1px solid #e7e3da;border-radius:10px;padding:10px 12px}.sig ul{list-style:none;margin:0;padding:0}.sig li{margin:3px 0}
.dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;background:#2fbf71}.not_found .dot{background:#c9c4b8}.not_found{color:#6b6778}
.card{border:1px solid #e7e3da;border-radius:12px;padding:12px 14px;margin:10px 0;break-inside:avoid}.card-head{display:flex;gap:10px;align-items:flex-start;margin-bottom:8px}
.idx{font:700 9pt ui-monospace,Menlo,monospace;background:#eda800;border-radius:50%;width:26px;height:26px;display:grid;place-items:center;flex:none}
.tags{margin-top:4px}.tag{display:inline-block;font-size:8pt;border:1px solid #e7e3da;border-radius:99px;padding:1px 8px;margin-right:4px}.tag.gold{background:#fff6dc;border-color:#f3dca0}
.cols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px}.cols p{margin:0}.based{font-size:8.5pt;color:#5d5a6b;margin:8px 0 0}
.cta{margin-top:18px;background:#1f1d26;color:#f3efe8;border-radius:14px;padding:14px 18px}.cta a{color:#eda800}
.note{font-size:8.5pt;color:#6b6778;margin-top:16px;border-top:1px solid #e7e3da;padding-top:10px}
@media screen{body{max-width:860px;margin:24px auto;padding:0 20px}}
</style></head><body>
<div class="top">${logo}<div class="muted">${e(fmt(r.completedAt ?? r.createdAt))}</div></div>
<div class="eyebrow">AI Integration Readiness Audit</div>
<h1>${e(r.businessName ?? r.host)}</h1>
<div class="muted">${e(r.host)} · ${e(pagesReadText(r.pagesAnalysed, r.sitemap))}${r.objectiveLabel ? ` · Your goal: ${e(r.objectiveLabel.toLowerCase())}` : ""}</div>

<h2>Your AI readiness score</h2>
${rd ? `<div class="hero"><div class="score"><div>${rd.score}</div></div><div><strong style="font-size:14pt;color:${scoreColor(rd.score).stroke}">${e(scoreScale(rd.score).heading)} · ${rd.score}/100</strong><p style="margin:4px 0 0">${e(scoreScale(rd.score).summary)}</p><p class="muted" style="margin:6px 0 0">How easily AI features can be added to the website you already have, without a rebuild. Worked out by our software from what we found on your site, never guessed by AI.</p></div></div>
<table style="margin-top:10px">${components}</table>` : `<p class="muted">The score could not be calculated for this scan.</p>`}

<h2>What we found on your site</h2>
<p class="muted" style="margin-top:-4px">Checked by our software, on your public pages only.</p>
<div class="sigs">${signals}</div>

<h2>AI ideas that fit your website</h2>
${cards || (r.ideasUnfinished ? `<p>The AI ideas did not finish in time for this scan. Please scan the website again to get them.</p>` : `<p>We didn&rsquo;t find an AI idea we could back up with what&rsquo;s on your public pages yet. That&rsquo;s an honest result: we only suggest what the evidence supports. Our team can look deeper with you.</p>`)}

<div class="cta"><strong>Want to see one of these working on your site?</strong><br>Ask the Encircle team for a free live demo${opts.reportUrl ? `: <a href="${e(opts.reportUrl)}">${e(opts.reportUrl)}</a>` : "."}</div>

<p class="note">These ideas are based only on your public pages, so think of them as a strong starting point, not a full audit. We never log in or change anything on your site. Every idea is tied to something we actually found; anything we couldn&rsquo;t back up was left out.</p>
${opts.autoPrint ? `<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},300)})</script>` : ""}
</body></html>`;
}
