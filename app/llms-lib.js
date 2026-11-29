import site from "../content/site.json";
import { allPages, childrenOf, matchTitle, pageDateIso } from "./nav";

const BASE = `https://${site.domain}`;
const MAX_BYTES = 2 * 1024 * 1024;
const bytes = (s) => new TextEncoder().encode(s).length;
const urlOf = (p) => (p.path === "/" ? `${BASE}/` : `${BASE}${p.path}`);

export const isIndexable = (p) =>
  !!p && p.draft !== true && p.noindex !== true && p.robots !== "noindex" && p.robots?.index !== false;

const homePage = () => ({ path: "/", title: site.home.h1, summary: site.home.lead, home: true });

export function indexableSitemapPages() {
  return [homePage(), ...allPages()].filter(isIndexable);
}

function blockMd(b) {
  const lines = [];
  if (b.h) lines.push(`#### ${b.h}`, "");
  if (b.p) for (const t of b.p) lines.push(t, "");
  if (b.ol) {
    b.ol.forEach((t, i) => lines.push(`${i + 1}. ${t}`));
    lines.push("");
  }
  if (b.ul) {
    b.ul.forEach((t) => lines.push(`- ${t}`));
    lines.push("");
  }
  if (b.pre) lines.push("```", b.pre, "```", "");
  if (b.table?.length) {
    const [head, ...rows] = b.table;
    lines.push(`| ${head.join(" | ")} |`);
    lines.push(`| ${head.map(() => "---").join(" | ")} |`);
    for (const r of rows) lines.push(`| ${r.join(" | ")} |`);
    lines.push("");
  }
  return lines.join("\n");
}

function listingMd(path) {
  const kids = childrenOf(path).filter(isIndexable);
  if (!kids.length) return "";
  return ["#### Pages in this section", "", ...kids.map((c) => `- [${c.title}](${urlOf(c)}): ${c.summary}`), ""].join("\n");
}

function faqMd(faq) {
  if (!faq?.length) return "";
  const lines = ["#### FAQ", ""];
  for (const f of faq) lines.push(`**${f.q}**`, "", f.a, "");
  return lines.join("\n");
}

function homeMd() {
  const h = site.home;
  const lines = [h.lead, ""];
  if (h.buttons?.length) {
    for (const b of h.buttons) lines.push(`- [${b.label}](${BASE}${b.href})`);
    lines.push("");
  }
  for (const s of h.sections || []) {
    lines.push(`#### ${s.title}`, "");
    for (const p of site.pages.filter((x) => x.group === s.group && isIndexable(x))) {
      lines.push(`- [${p.title}](${urlOf(p)}): ${p.summary}`);
    }
    lines.push("");
  }
  lines.push(faqMd(h.faq));
  return lines.join("\n");
}

function pageFullMd(p) {
  if (p.home) return homeMd();
  const lines = [];
  if (p.flag) lines.push(`Warning: ${p.flag}`, "");
  if (p.tldr !== false && p.summary) lines.push(p.summary, "");
  if (p.effectiveDate) lines.push(`Effective date: ${p.effectiveDate}`, "");
  if (p.group) {
    const d = pageDateIso(p);
    if (d) lines.push(`Last updated: ${d}`, "");
  }
  if (p.steps?.length) {
    lines.push("#### Steps", "");
    p.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    lines.push("");
  }
  const hasKids = childrenOf(p.path).length > 0;
  for (const b of p.blocks || []) {
    const list = b.ul || b.ol;
    if (hasKids && list && !b.p && list.every((t) => matchTitle(t))) continue;
    lines.push(blockMd(b));
  }
  if (hasKids) lines.push(listingMd(p.path));
  if (p.form?.title) lines.push(`#### ${p.form.title}`, "");
  if (p.form?.note) lines.push(p.form.note, "");
  if (p.mailingAddress) {
    lines.push("Mailing address:", "", `${site.name}, a StorenTech company`, site.mailingAddress, "");
  }
  lines.push(faqMd(p.faq));
  return lines.join("\n");
}

function tidy(s) {
  return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function pageSection(p, full) {
  return `### ${p.title}\n\n${urlOf(p)}\n\n${full ? pageFullMd(p) : p.summary || ""}\n`;
}

export function llmsIndexText() {
  const pages = site.pages.filter(isIndexable);
  const about = site.static.filter(isIndexable);
  return tidy(
    `# ${site.name}\n\n> ${site.description}\n\nFull readable content of every public page: [${BASE}/llms-full.txt](${BASE}/llms-full.txt).\n\n## Key pages\n` +
      pages.map((p) => `- [${p.title}](${urlOf(p)}): ${p.summary}`).join("\n") +
      `\n\n## Services\n- [Get it fixed by StorenTech](${BASE}/fix-it): Describe a problem in your AI-built app; a StorenTech engineer reviews it and replies with a fixed quote. VibeRescue does not sell scans, audits or security certifications.` +
      `\n\n## About\n` +
      about.map((p) => `- [${p.title}](${urlOf(p)})`).join("\n") +
      "\n",
  );
}

function isCore(p) {
  if (p.home || p.path === "/") return true;
  if (site.static.some((s) => s.path === p.path)) return true;
  if (p.path === "/checklist" || p.label === "Platform") return true;
  return false;
}

export function llmsFullText() {
  const home = homePage();
  const key = site.pages.filter(isIndexable);
  const about = site.static.filter(isIndexable);
  const listed = new Set(["/", ...key.map((p) => p.path), ...about.map((p) => p.path)]);
  const index = allPages().filter((p) => p.auto && isIndexable(p) && !listed.has(p.path));

  const render = (mode) => {
    const truncated = mode === "core";
    const note = truncated
      ? "Note: Output would exceed ~2 MB, so core pages include full text and remaining pages include summaries only.\n\n"
      : "";
    const parts = [
      `# ${site.name}\n\n> ${site.description}\n\nThis file contains the full readable content of public, indexable pages on ${BASE}. It is generated from the same sources as /llms.txt and /sitemap.xml and updates when site content updates. Draft and noindex pages are omitted. For a short index, see [${BASE}/llms.txt](${BASE}/llms.txt).\n\n${note}`,
    ];
    const add = (title, pages) => {
      if (!pages.length) return;
      parts.push(`## ${title}\n`);
      for (const p of pages) {
        const full = !truncated || isCore(p);
        parts.push(pageSection(p, full));
      }
    };
    add("Home", [home]);
    add("Key pages", key);
    add("About", about);
    add("Index pages", index);
    return tidy(parts.join("\n"));
  };

  const full = render("all");
  return bytes(full) <= MAX_BYTES ? full : render("core");
}
