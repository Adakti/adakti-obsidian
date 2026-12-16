import { readFileSync, writeFileSync } from "node:fs";
const face = (name, file, weight) => `@font-face { font-family: "${name}"; font-weight: ${weight}; font-display: swap; src: url(data:font/woff2;base64,${readFileSync(`fonts/${file}`).toString("base64")}) format("woff2"); }\n`;
writeFileSync("styles.css", face("Adakti Archivo", "archivo-latin.woff2", "400 700") + face("Adakti Geist Mono", "geist-mono-latin.woff2", "400 500") + readFileSync("src/styles.css", "utf8"));
