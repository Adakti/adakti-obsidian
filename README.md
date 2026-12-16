# Adakti Trading Journal for Obsidian

Turn your [Adakti](https://adakti.com) trading journal into one note per trading day: your trades, your result, your tags and your journal entries, next to the rest of your notes.

## What you get

For each day with a trade or a journal entry, the plugin creates a note such as `Adakti/2026/2026-12-01.md` with:

- the net result of the day, with one total per currency
- your journal entry, with your state of mind before and after the session
- a table of your trades: time, symbol, side, size, prices, result, R, playbook, tags and account
- the note you wrote on each trade
- properties you can search and sort: `date`, `trades`, `net_pnl`, `currency`, `trade_tags`, `mood`

Screenshots are not part of the export.

## How to use it

1. In Adakti, open **Settings**, then **AI connectors**, and download the **export for your AI**. It is a JSON file.
2. In Obsidian, run the command **Import journal export**, or click the chart icon in the ribbon.
3. Choose the file, then select **Import**.

Import a newer file whenever you want. Notes that did not change are left as they are.

## Your own notes are safe

The plugin only writes between `%% adakti:start %%` and `%% adakti:end %%`. Write above or below this block: your text is kept at each import. If one of these two markers is missing, the note is left unchanged and the plugin tells you.

The plugin only changes the properties listed above. It never deletes a note.

## Good to know

- **Account required.** You need an [Adakti account](https://adakti.com) to create the export file.
- **No network use.** The plugin reads the file you choose, on your device. It sends nothing and collects nothing.
- A trade belongs to the day of its exit, in the time zone you chose in Adakti.

Want to try it first? Import [`samples/adakti-ai-export-sample.json`](samples/adakti-ai-export-sample.json). Its data is fictional.

## Development

```
npm install
npm test
npm run build
```

## Disclaimer

Adakti is an analytics tool, not investment advice. Trading futures and forex carries a substantial risk of loss.
