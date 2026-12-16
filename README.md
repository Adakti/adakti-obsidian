# Adakti Trading Journal

Bring your [Adakti](https://adakti.com) trading journal into Obsidian: your dashboard, and one note per trading day with your trades, results, tags and journal entries.

![Adakti dashboard in Obsidian](docs/dashboard.png)

## What you get

**A dashboard**, laid out like the one in Adakti:

- your consolidated net and your real net after prop firm costs
- each prop firm account, with the room left before liquidation, the daily loss limit and what is left to pass
- a P&L calendar: select a day to open its note
- your challenge progress, your expenses and payouts, your worst mistakes, your results by tag and your recent trades

**One note per trading day**, such as `Adakti/2026/2026-12-11.md`, with a card for each trade, your journal entry, and properties you can search and sort: `date`, `trades`, `net_pnl`, `currency`, `trade_tags`, `mood`. Every trade is also kept as plain text in the note, so nothing is lost if you stop using the plugin.

![Widgets of the dashboard](docs/widgets.png)

![A daily note](docs/day-note.png)

## How to use it

1. In Adakti, open **Settings**, then **AI connectors**, and download the **export for your AI**. It is a JSON file.
2. In Obsidian, run the command **Import journal export**.
3. Choose the file, then select **Import**. The dashboard opens.

Import a newer file whenever you want. Days that did not change are left as they are.

Want to try it first? Import [`samples/adakti-ai-export-sample.json`](samples/adakti-ai-export-sample.json). Its data is fictional.

## Your own notes are safe

The plugin only writes between `%% adakti:start %%` and `%% adakti:end %%`. Write above or below this block: your text is kept at each import. If one of these two markers is missing, the note is left unchanged and the plugin tells you.

The plugin only changes the properties listed above. It never deletes a note.

## Good to know

- **Account required.** You need an [Adakti account](https://adakti.com) to create the export file.
- **No network use.** The plugin reads the file you choose, on your device. It sends nothing and collects nothing. The last import is kept in the plugin folder of your vault, to draw the dashboard.
- **Not live.** The figures are those of the day of your export.
- A trade belongs to the day of its exit, in the time zone you chose in Adakti.
- Screenshots are not part of the export.

## Development

```
npm ci
npm test
npm run build
```

The plugin is released under the MIT license. The embedded fonts, Archivo and Geist Mono, are under the SIL Open Font License (see `fonts/`).

## Disclaimer

Adakti is an analytics tool, not investment advice. Trading futures and forex carries a substantial risk of loss.
