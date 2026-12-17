# English Study Studio · 英语学习站

[简体中文](README.zh-CN.md) · [Sources and acknowledgements / 来源与致谢](THIRD_PARTY.md)

A local-first workspace for learning English. This public edition incorporates the recent vocabulary progress, clause analysis, speaking conversation and listening alignment engines from the latest study site, with a standalone bilingual interface and openly licensed learning material.

![Public demo of the bilingual learning interface](docs/preview.png)

## What you can do

- Browse 1,504 core and 5,406 extended English vocabulary entries with Chinese definitions and pronunciation where available. Search, reveal meanings, mark your mastery and back up progress.
- Import a user-supplied JSON study pack and practice reading questions. A small original example is included.
- Play your own local audio and compare a transcript with reference text using word-level alignment.
- Analyze English clauses using the local Compromise POS tagger and rule-based analysis.
- Practice written English conversation with a local rule-based partner.
- Save writing drafts and review word count, sentence length and vocabulary diversity.

## Quick start

Install Node.js 20 or newer.

```sh
npm run build
python -m http.server 4190 --bind 127.0.0.1 --directory dist
```

Visit http://127.0.0.1:4190/ in a browser. There are no server dependencies or required API keys. A standalone deployment can use Vercel with the included configuration, build command `npm run build` and output directory `dist`.

## Study materials and privacy

The built-in vocabulary is an ECDICT-derived subset. See [source and book provenance](THIRD_PARTY.md) and [the ECDICT license](licenses/ECDICT-LICENSE.txt).

The import tool accepts the [study pack schema](schema/study-pack.schema.json). Download [an original example](data/example.json) to create your own pack. Readings, prompts, audio and answer keys remain in browser memory. Vocabulary progress and drafts are stored in localStorage. The browser may remove these records when site data is cleared. Export vocabulary progress to back it up.

The public release includes no past examination papers, original textbook files, private course recordings or personal study history. The dedicated postgraduate exam module is excluded. The built-in conversation uses a rules engine, and grammar and writing calculations are indicative practice aids.

## Technical structure

| Path | Purpose |
| --- | --- |
| `src/app.js` | Bilingual interface, safe DOM rendering, local imports |
| `src/vocab-recite-api.js` | Vocabulary progress and backup |
| `src/study-core.js` | Text normalization, alignment and local draft storage |
| `src/clause-core.js` | Clause analysis |
| `src/speaking-engine.js` | Offline conversation engine |
| `data/` | Licensed dictionary subsets and original example pack |
| `vendor/compromise/` | Local third-party POS tagger and license |
| `scripts/build.mjs` | Explicit public build allowlist |

Run `npm test` for automated checks.

## Credits

See [THIRD_PARTY.md](THIRD_PARTY.md) for upstream projects, licenses and the historical design references. Each dependency and dataset retains its applicable original license.
