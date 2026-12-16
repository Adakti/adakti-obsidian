import { readFileSync, writeFileSync } from "node:fs";
const css = readFileSync("styles.css", "utf8"), js = readFileSync("proto/out.js", "utf8").replace(/<\/script/g, "<\\/script");
writeFileSync("proto/index.html", `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Adakti dans Obsidian</title>
<meta name="claude:search" content="Maquette cliquable du plugin Adakti pour Obsidian : une fenetre Obsidian sombre ou claire avec le tableau de bord d Adakti (net consolide, comptes prop firm, marge avant liquidation, calendrier de resultats, suivi de challenge, depenses et payouts, pires erreurs, tags, derniers trades) et des notes quotidiennes avec une carte par trade. On clique sur un jour pour ouvrir sa note. Donnees fictives.">
<style>
*{box-sizing:border-box}html,body{height:100%}[hidden]{display:none!important}
body{margin:0;background:#101012;color:#dcddde;font:15px/1.5 Inter,ui-sans-serif,system-ui,"Segoe UI",sans-serif;display:flex;flex-direction:column}
#bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;padding:10px 16px}
#bar h1{font-size:16px;margin:0;font-weight:600}#bar p{margin:0;color:#a5a5ad;font-size:13.5px;flex:1 1 260px}
#bar button{font:inherit;font-size:14px;min-height:36px;padding:0 14px;border:1px solid #3a3a40;border-radius:8px;background:none;color:inherit;cursor:pointer}
#bar button[aria-pressed=true]{background:#e6e6ea;color:#111}
#app{flex:1;min-height:0;margin:0 12px 12px;border-radius:10px;overflow:hidden;display:grid;grid-template-columns:46px 210px minmax(0,1fr);background:var(--background-primary);color:var(--text-normal)}
.theme-dark{--background-primary:#1e1e1e;--background-secondary:#262626;--background-secondary-alt:#363636;--background-modifier-border:#3a3a3a;--background-modifier-hover:rgba(255,255,255,.08);--text-normal:#dadada;--text-muted:#a6a6a6;--text-faint:#7a7a7a;--color-green:#44cf6e;--color-red:#fb464c;--color-orange:#e9973f;--interactive-accent:#7f5af0;--text-on-accent:#fff;--radius-m:8px;--radius-l:12px;color-scheme:dark}
.theme-light{--background-primary:#fff;--background-secondary:#f4f4f4;--background-secondary-alt:#fff;--background-modifier-border:#dcdcdc;--background-modifier-hover:rgba(0,0,0,.07);--text-normal:#222;--text-muted:#5c5c5c;--text-faint:#8c8c8c;--color-green:#08873e;--color-red:#d2232f;--color-orange:#c96a00;--interactive-accent:#7046ea;--text-on-accent:#fff;--radius-m:8px;--radius-l:12px;color-scheme:light}
#ribbon{background:var(--background-secondary);border-right:1px solid var(--background-modifier-border);padding:10px 6px}
#ribbon button{width:34px;height:34px;border:0;border-radius:8px;background:none;color:var(--text-muted);cursor:pointer;display:grid;place-items:center}
#ribbon button.on{background:var(--background-modifier-hover);color:var(--text-normal)}
#side{background:var(--background-secondary);border-right:1px solid var(--background-modifier-border);padding:14px 10px;overflow:auto}
#side span{display:block;color:var(--text-muted);font-size:13.5px;padding:2px 8px}#side span+span{padding-left:20px}
#files{padding-left:22px}#files button{display:block;width:100%;text-align:left;font:inherit;font-size:13.5px;border:0;background:none;color:var(--text-muted);padding:4px 8px;border-radius:6px;cursor:pointer}
#files button:hover,#files button.on{background:var(--background-modifier-hover);color:var(--text-normal)}
#main{min-width:0;min-height:0;display:flex;flex-direction:column}
#tabs{display:flex;gap:4px;padding:8px 10px 0;background:var(--background-secondary)}
#tabs button{font:inherit;font-size:13.5px;border:0;padding:8px 16px;border-radius:8px 8px 0 0;background:none;color:var(--text-muted);cursor:pointer}
#tabs button[aria-selected=true]{background:var(--background-primary);color:var(--text-normal)}
#scroll{flex:1;min-height:0;overflow:auto}
#pane-board{padding:24px clamp(14px,2.4vw,32px) 40px;min-height:100%}#pane-note{max-width:820px;margin:0 auto;padding:20px 16px 40px}
#note-title{font-size:30px;margin:4px 0 14px;line-height:1.1}#note-text h2{margin:26px 0 6px;font-size:21px}
#own{margin-top:22px;color:var(--text-muted)}
@media(max-width:760px){#app{grid-template-columns:minmax(0,1fr);margin:0}#ribbon,#side{display:none}}
${css}
</style></head><body>
<div id="bar"><h1>Adakti dans Obsidian</h1><p>Maquette cliquable, données fictives. Change de compte en haut, ou clique sur un jour du calendrier pour ouvrir sa note.</p><button type="button" data-theme-set="theme-dark" aria-pressed="true">Sombre</button><button type="button" data-theme-set="theme-light" aria-pressed="false">Clair</button></div>
<div id="app" class="theme-dark" lang="en">
<nav id="ribbon" aria-label="Ribbon"><button id="ribbon-board" type="button" aria-label="Open Adakti dashboard"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5v4M9 15v2M17 3v2M17 13v3M3 3v16a2 2 0 0 0 2 2h16"/><rect x="7" y="9" width="4" height="6" rx="1"/><rect x="15" y="5" width="4" height="8" rx="1"/></svg></button></nav>
<aside id="side"><span>Adakti</span><span>2026</span><div id="files"></div></aside>
<div id="main"><div id="tabs" role="tablist"><button id="tab-board" role="tab" type="button">Adakti dashboard</button><button id="tab-note" role="tab" type="button"></button></div>
<div id="scroll"><div id="pane-board"></div><div id="pane-note"><h1 id="note-title"></h1><div id="note-card"></div><div id="note-text"></div><p id="own">Your own text goes here. The plugin never changes it.</p></div></div></div></div>
<script>${js}</script></body></html>`);
