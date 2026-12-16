import raw from "../samples/adakti-ai-export-sample.json";
import { readDashboard } from "../src/dashboard-data";
import { parseExport } from "../src/export-file";
import { dayFormatter } from "../src/render";
import { renderDashboard, renderDay } from "../src/ui";

const data = parseExport(JSON.stringify(raw));
const board = readDashboard(raw);
const day = dayFormatter(data.timezone);
const $ = (id) => document.getElementById(id);
const dates = [...new Set(data.trades.map((t) => day(t.exit_time ?? t.entry_time)))].sort().reverse();
const rich = (d) => data.trades.filter((t) => day(t.exit_time ?? t.entry_time) === d && t.note).length * 10 + data.trades.filter((t) => day(t.exit_time ?? t.entry_time) === d).length;
let current = [...dates.slice(0, 14)].sort((a, b) => rich(b) - rich(a))[0];

function tab(name) {
  for (const t of ["board", "note"]) {
    $(`pane-${t}`).hidden = t !== name;
    $(`tab-${t}`).setAttribute("aria-selected", String(t === name));
  }
  for (const b of document.querySelectorAll("#files button")) b.classList.toggle("on", name === "note" && b.dataset.d === current);
  $("ribbon-board").classList.toggle("on", name === "board");
  $("scroll").scrollTop = 0;
}
function openDay(date) {
  current = date;
  $("tab-note").textContent = date;
  $("note-title").textContent = date;
  renderDay($("note-card"), data.trades.filter((t) => day(t.exit_time ?? t.entry_time) === date), data.timezone);
  const e = data.entries.find((x) => x.date === date);
  const box = $("note-text");
  box.replaceChildren();
  const add = (tag, text) => box.append(Object.assign(document.createElement(tag), { textContent: text }));
  if (e) {
    add("h2", e.title);
    add("p", `Before the session: ${e.mood_before_1_to_5}/5 | After the session: ${e.mood_1_to_5}/5 | Mindset: ${e.mindset_words.join(", ")}`);
    for (const p of e.content.split("\n\n")) {
      if (!p.startsWith("- ")) { add("p", p); continue; }
      const ul = document.createElement("ul");
      for (const l of p.split("\n")) ul.append(Object.assign(document.createElement("li"), { textContent: l.slice(2) }));
      box.append(ul);
    }
  }
  tab("note");
}
$("files").append(...dates.slice(0, 14).map((d) => {
  const b = Object.assign(document.createElement("button"), { textContent: d, type: "button" });
  b.dataset.d = d;
  b.addEventListener("click", () => openDay(d));
  return b;
}));
renderDashboard($("pane-board"), board, data.trades, data.timezone, { openDay });
$("tab-board").addEventListener("click", () => tab("board"));
$("tab-note").addEventListener("click", () => openDay(current));
$("ribbon-board").addEventListener("click", () => tab("board"));
for (const b of document.querySelectorAll("[data-theme-set]")) b.addEventListener("click", () => {
  $("app").className = b.dataset.themeSet;
  for (const x of document.querySelectorAll("[data-theme-set]")) x.setAttribute("aria-pressed", String(x === b));
});
openDay(current);
tab("board");
