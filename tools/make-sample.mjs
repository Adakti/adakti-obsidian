// Writes samples/adakti-ai-export-sample.json: fictional trades, with every section computed from them.
import { writeFileSync } from "node:fs";
let seed = 2026;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const r2 = (n) => Math.round(n * 100) / 100;
const ACC = ["NQ 50K Combine", "ES 100K Combine"];
const NOTES = { "FOMO": "Chased the move, no retest.", "Revenge trade": "Straight back in after the stop. Should have walked away.", "A+ setup": "Waited for the retest. Clean entry, let it run.", "Moved stop": "Moved my stop twice. Not the plan." };
const trades = [];
let id = 0;
for (let d = new Date("2026-10-12T00:00:00Z"); d <= new Date("2026-12-15T00:00:00Z"); d = new Date(d.getTime() + 864e5)) {
  const wd = d.getUTCDay();
  if (wd === 0 || wd === 6 || rnd() < 0.2) continue;
  const n = 1 + Math.floor(rnd() * 3);
  const iso = d.toISOString().slice(0, 10);
  const news = rnd() < 0.15;
  for (let i = 0; i < n; i += 1) {
    const es = rnd() < 0.35;
    const tag = i === 0 ? (rnd() < 0.55 ? "A+ setup" : null) : rnd() < 0.5 ? (rnd() < 0.5 ? "Revenge trade" : "FOMO") : rnd() < 0.25 ? "Moved stop" : null;
    const win = rnd() < (tag === "A+ setup" ? 0.7 : tag === null ? 0.52 : 0.28);
    const r = r2(win ? 0.6 + rnd() * 1.9 : -(tag === "Moved stop" ? 1.1 + rnd() * 0.6 : 0.7 + rnd() * 0.35));
    const long = rnd() < 0.6;
    const entry = es ? 6020 + Math.round(rnd() * 400) / 4 : 21400 + Math.round(rnd() * 1600) / 4;
    const qty = es ? 2 : 1;
    const point = es ? 50 : 20;
    const net = r2(r * 210);
    const exit = Math.round((entry + ((long ? 1 : -1) * net) / (qty * point)) * 4) / 4;
    const start = Date.parse(`${iso}T14:32:00Z`) + i * 52 * 6e4 + Math.floor(rnd() * 30) * 6e4;
    const end = start + (4 + Math.floor(rnd() * 38)) * 6e4;
    const tags = [tag, news ? "CPI" : null].filter(Boolean);
    const acc = es ? 1 : 0;
    trades.push({ id: `t${(id += 1)}`, account_id: `a${acc}`, account_name: ACC[acc], symbol: es ? "ES" : "NQ", side: long ? "LONG" : "SHORT", status: "CLOSED", qty, entry_time: new Date(start).toISOString(), exit_time: new Date(end).toISOString(), duration_sec: (end - start) / 1000, avg_entry_price: entry, avg_exit_price: exit, gross_pnl: net, fees: 0, swap: 0, net_pnl: net, currency: "USD", r_multiple: r, playbook: i === 0 ? { id: "p1", name: "Opening range" } : rnd() < 0.5 ? { id: "p2", name: "Pullback to VWAP" } : null, tags: tags.map((name) => ({ name, category: null, category_kind: name === "CPI" ? "NEWS" : null })), note: tag && rnd() < 0.6 ? NOTES[tag] : null, screenshots: [] });
  }
}
const sum = (l) => r2(l.reduce((a, t) => a + t.net_pnl, 0));
const stats = (l) => {
  const w = l.filter((t) => t.net_pnl > 0), o = l.filter((t) => t.net_pnl < 0);
  let eq = 0, peak = 0, dd = 0;
  for (const t of l) { eq += t.net_pnl; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); }
  return { closed_trades: l.length, net_pnl: sum(l), wins: w.length, losses: o.length, breakeven: 0, win_rate_pct: r2((w.length / l.length) * 100), profit_factor: o.length ? r2(sum(w) / -sum(o)) : null, expectancy: r2(sum(l) / l.length), avg_r: r2(l.reduce((a, t) => a + t.r_multiple, 0) / l.length), r_trades: l.length, max_drawdown: r2(dd) };
};
const byDay = new Map();
for (const t of trades) { const k = t.exit_time.slice(0, 10); byDay.set(k, [...(byDay.get(k) ?? []), t]); }
const days = [...byDay].map(([date, l]) => ({ date, net_pnl: sum(l), trades: l.length }));
const tags = ["A+ setup", "FOMO", "Revenge trade", "Moved stop", "CPI"].map((tag) => {
  const on = trades.filter((t) => t.tags.some((x) => x.name === tag)), off = trades.filter((t) => !on.includes(t));
  const lift = sum(on) / on.length - sum(off) / off.length;
  return { tag, trades: on.length, net_pnl: sum(on), has_baseline: true, lift_per_trade: r2(lift), marginal_total: r2(lift * on.length), below_min_sample: false };
}).sort((a, b) => a.marginal_total - b.marginal_total);
const challenge = (i, label, start, target, max, daily, since) => {
  let eq = 0, peak = 0;
  const own = trades.filter((t) => t.account_id === `a${i}` && t.exit_time >= since);
  const perDay = new Map();
  for (const t of own) perDay.set(t.exit_time.slice(0, 10), (perDay.get(t.exit_time.slice(0, 10)) ?? 0) + t.net_pnl);
  for (const v of perDay.values()) { eq += v; peak = Math.max(peak, eq); }
  return { account_id: `a${i}`, account_name: ACC[i], archived: false, currency: "USD", tracking: "prop_firm", status: "IN_PROGRESS", rules: { label, prop_firm: "topstep", size: start, profit_target: target, max_loss_limit: max, daily_loss_limit: daily }, profit: { current: r2(eq), effective_target: target, progress_pct: r2((eq / target) * 100) }, drawdown: { buffer_before_liquidation: r2(max - (Math.min(peak, max) - eq)) }, daily_loss: { limit: daily, today_pnl: r2(perDay.get("2026-12-15") ?? 0) } };
};
const entry = (date, title, before, after, words, content) => ({ id: `e${date}`, date, title, mood_before_1_to_5: before, mood_1_to_5: after, mindset_words: words, content, screenshot_count: 0, screenshots: [], updated_at: `${date}T21:00:00.000Z` });
const last = days[days.length - 1].date, prev = days[days.length - 2].date;
writeFileSync("samples/adakti-ai-export-sample.json", `${JSON.stringify({
  format: "adakti-ai-export", version: 1, exported_at: "2026-12-15T21:30:00.000Z", readme: ["Fictional data, to try the plugin."],
  accounts: [], challenge_progress: { accounts: [challenge(0, "Topstep 50K Combine", 50000, 3000, 2000, 1000, "2026-11-20"), challenge(1, "Topstep 100K Combine", 100000, 6000, 3000, 2000, "2026-11-02")] },
  payouts: { summary_by_currency: [{ currency: "USD", total_costs: 1342, total_payouts_net_received: 2340, net: 998 }] },
  performance_summary: { currency: "USD", stats: stats(trades) },
  daily_pnl: { currency: "USD", timezone: "America/New_York", days },
  tag_performance: { currency: "USD", rows: tags },
  playbook_performance: { currency: "USD", playbooks: ["Opening range", "Pullback to VWAP"].map((name) => ({ name, archived: false, stats: stats(trades.filter((t) => t.playbook?.name === name)) })) },
  trades,
  journal_entries: [entry(last, "Stay with the plan", 4, 4, ["Calm"], "Good plan today.\n\n- Stick to the retest\n- Stop after one loss"), entry(prev, "Tired session", 2, 2, ["Tired", "Impatient"], "Slept badly. Smaller size next time.")],
}, null, 2)}\n`);
console.log(trades.length, "trades", stats(trades), tags.map((t) => [t.tag, t.trades, t.marginal_total]));
