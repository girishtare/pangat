// Makes the previewer's screens from the Stitch export: node docs/design/stitch-preview/build.mjs
// The export in ../stitch is only read, never changed. No packages needed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "../stitch");
await import("./screens.js");
const { screens } = globalThis.PANGAT_SCREENS;
const fail = (m) => { console.error("FAILED: " + m); process.exit(1); };

// Register and export must match, both ways.
const dirs = fs.readdirSync(src).filter((d) => fs.existsSync(path.join(src, d, "code.html")));
const ids = screens.map((s) => s.id);
const odd = [...dirs.filter((d) => !ids.includes(d)), ...ids.filter((d) => !dirs.includes(d))];
if (odd.length || new Set(ids).size !== ids.length) fail("register and export differ: " + odd.join(", "));

// The export links screens by their Stitch component names.
const LINKS = {
  "all-events": "all_events", auth: "sign_in_create_account", landing: "landing_page", "create-event": "create_an_event",
  "celebrations-home": "celebrations_ledger", "birthday-home": "birthday_aarav_turns_5", "housewarming-home": "housewarming_kulkarni_new_home",
  "gettogether-home": "get_together_class_of_2001_reunion", "naming-home": "naming_ceremony_neha_amit_s_baby", "puja-home": "puja_satyanarayan_puja",
  "office-home": "office_event_sahyadri_tech_dinner", "other-home": "something_else_golden_jubilee", "event-settings": "event_settings_co_owners",
  "guest-list": "guest_list_slips", "household-detail": "family_detail_reply", money: "money_shared_expenses", plan: "plan_caterer_numbers",
  "slips-print": "printed_qr_slips", whatsapp: "whatsapp_distribution", "guest-edge-states": "guest_link_states", "guest-rsvp": "guest_rsvp_form",
};

const read = (id) => fs.readFileSync(path.join(src, id, "code.html"), "utf8");
const CONFIG = /<script id="tailwind-config">([\s\S]*?)<\/script>/;
const themes = new Set(ids.map((id) => (CONFIG.exec(read(id)) || fail("no theme in " + id))[1].trim()));
if (themes.size !== 1) fail(`${themes.size} different themes in the export`);
const theme = [...themes][0];

// The written design system and the theme the screens use must agree.
const md = fs.readFileSync(path.join(src, "pangat_design_system.md"), "utf8");
(0, eval)(theme.replace(/if \(typeof module[^\n]*/, ""));
const ext = globalThis.tailwind.config.theme.extend;
let mode = "";
for (const line of /colors:\n([\s\S]*?)```/.exec(md)[1].split(/\r?\n/)) {
  const m = /^(\s+)([\w-]+):\s*(?:"(#\w+)")?/.exec(line);
  if (!m) continue;
  if (!m[3]) { mode = m[2] + "-"; continue; }
  const key = (m[1].length > 2 ? mode : "") + m[2];
  if (ext.colors[key]?.toLowerCase() !== m[3].toLowerCase()) fail(`colour ${key}: ${m[3]} in the design system, ${ext.colors[key]} in the theme`);
}

// Marathi has no glyphs in Fraunces, DM Sans or Plex Mono: name its font before the generic one.
const FONTS = "https://fonts.googleapis.com/css2?family=Fraunces:wght@600&family=DM+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&family=Noto+Sans+Devanagari:wght@400;500;600&display=swap";
fs.writeFileSync(path.join(here, "theme.js"), "// Made by build.mjs from the Stitch export. Colours, type, spacing, radii and motion for every screen.\n" +
  theme.replace(/'(sans-serif|monospace)'\]/g, "'\"Noto Sans Devanagari\"', '$1']") + "\n");

// Names the screens use but the design system never defines. Without a value the style is silently
// missing (the desktop landing page lost its section padding), so these four are filled in here.
const ADDED = {
  spacing: { "gutter-2xl": "48px" },
  fontSize: {
    "display-md": ["34px", { lineHeight: "40px", letterSpacing: "-0.25px", fontWeight: "600" }],
    "title-sm": ["14px", { lineHeight: "20px", letterSpacing: "0px", fontWeight: "600" }],
    "mono-sm": ["12px", { lineHeight: "16px", letterSpacing: "0px", fontWeight: "500" }],
  },
};
for (const k in ADDED) for (const n in ADDED[k]) if (n in ext[k]) fail(`${n} is now in the design system: remove it from ADDED`);
fs.appendFileSync(path.join(here, "theme.js"), `
// Not in the Stitch design system: added by build.mjs because screens use them.
globalThis.PANGAT_ADDED = ${JSON.stringify(ADDED, null, 2)};
for (const k in PANGAT_ADDED) Object.assign(globalThis.tailwind.config.theme.extend[k], PANGAT_ADDED[k]);
`);
const known = (k, n) => n in ext[k] || n in (ADDED[k] || {});
function checkTokens(id, h) {
  for (const [, n] of h.matchAll(/[\s"'`:](?:[pmwh][xytblr]?|gap(?:-[xy])?|space-[xy])-((?:gutter|section|page)[\w-]*)/g)) if (!known("spacing", n)) fail(`${id}: no spacing called ${n}`);
  for (const [, n] of h.matchAll(/[\s"'`:]text-((?:display|headline|title|body|label|mono)-[\w-]+)/g)) if (!known("fontSize", n)) fail(`${id}: no type size called ${n}`);
  for (const [, n] of h.matchAll(/[\s"'`:](?:bg|text|border|ring|divide)-((?:light|dark)-[\w-]+)/g)) if (!known("colors", n)) fail(`${id}: no colour called ${n}`);
}

const out = path.join(here, "screens");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
let links = 0;
for (const s of screens) {
  let h = read(s.id).replace(/\r\n/g, "\n");
  checkTokens(s.id, h.replace(CONFIG, ""));
  h = h.replace(CONFIG, '<script src="../theme.js"></script>\n  <script src="../runtime.js"></script>');
  h = h.replace(/\s*<link href="https:\/\/fonts\.googleapis\.com\/css2\?family=(?!Material)[^>]*>/g, "");
  h = h.replace("</head>", `  <link href="${FONTS.replaceAll("&", "&amp;")}" rel="stylesheet">\n</head>`);
  h = h.replace(/href="\.\.\/([\w-]+)-(desktop|mobile)\/\w+\.html(\?[^"]*)?"/g, (_, name, vp, q = "") => {
    const id = `${LINKS[name] || fail(`unknown link ${name} in ${s.id}`)}_${vp}`;
    if (!ids.includes(id)) fail(`${s.id} links to ${id}, which isn't in the export`);
    links++;
    return `href="${id}.html${q}"`;
  });
  if (/(href|src)="\.\.\/[\w-]+\/\w+\.html/.test(h)) fail("a link was missed in " + s.id);
  h = h.replace(/src="(images\/[^"]+)"/g, (_, f) => {
    if (!fs.existsSync(path.join(src, s.id, f))) fail(`missing image ${f} in ${s.id}`);
    return `src="../../stitch/${s.id}/${f}"`;
  });
  fs.writeFileSync(path.join(out, s.id + ".html"), h);
}
console.log(`${screens.length} screens (${screens.filter((s) => s.viewport === "desktop").length} desktop, ${screens.filter((s) => s.viewport === "mobile").length} mobile), ${links} links between them, 1 theme`);
