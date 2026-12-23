# UI-3

UI interaction-pattern recipes you can hand to a designer or an AI agent.

Most pattern libraries show screenshots. UI-3 ships the recipe behind the
screenshot: for each of 24 built-in patterns (pull-to-refresh, bottom sheet,
optimistic update, command palette, undo toast, and more) you get when to use
it, when not to, its anatomy, its states, motion timing tokens, accessibility
notes, and do/don't guidance. Score a pattern against your brief, generate a
`DESIGN.md` for the set you pick, and export the motion tokens as CSS custom
properties.

Zero dependencies. Node.js 18 or newer.

## Install

```sh
git clone <this-repo>
cd UI-3
npm test          # run the test suite
node bin/ui3.js --help
```

To get the `ui3` command on your PATH: `npm link` (or `npm install -g .`).

## Use

```sh
# Browse and search the catalogue
ui3 list
ui3 list --category gesture --platform mobile
ui3 list --search "delete"
ui3 show swipe-to-delete

# Score a pattern against a brief (transparent, point-by-point)
ui3 score swipe-to-delete --platform mobile --frequency constant --risk high

# Rank the whole catalogue for a brief
ui3 rank --platform web --frequency daily --risk medium --limit 5

# Generate a DESIGN.md brief for a chosen set
ui3 design bottom-sheet undo-toast skeleton-loading \
  --platform mobile --frequency daily --risk medium --out DESIGN.md

# Export CSS motion tokens (all patterns, or a subset)
ui3 tokens bottom-sheet undo-toast --out tokens.css

# Validate your own pattern JSON against the catalogue schema
ui3 validate examples/custom-pattern.json

# Local web studio (127.0.0.1 only)
ui3 serve --port 4173

# MCP stdio server for agents (read-only tools)
ui3 mcp
```

Most commands accept `--json` for machine-readable output.

### Scoring

A brief is three choices: `--platform` (mobile, web, desktop), `--frequency`
(rare, occasional, daily, constant), and `--risk` (low, medium, high — how
costly a user mistake is). Each pattern is scored out of 100 across platform
fit (30), frequency fit (25), risk tolerance (25), learnability (10), and
implementation cost (10). Every point is printed with its reason, so a score
is something you can argue with, not a black box. For example, swipe-to-delete
scores well for a constantly used mobile inbox, and drops sharply when the
risk is high — which is exactly when you should pair it with an undo toast.

### Library use

```js
const { searchPatterns, scoreById, generateDesign, exportTokens } = require('ui-3');

searchPatterns({ query: 'loading', platform: 'mobile' });
scoreById('undo-toast', { platform: 'web', frequency: 'daily', risk: 'high' });
generateDesign(['bottom-sheet', 'undo-toast'], { platform: 'mobile' });
exportTokens(['bottom-sheet']);
```

### MCP tools

`ui3 mcp` speaks MCP over stdio with eight read-only tools: `list_patterns`,
`search_patterns`, `get_pattern`, `score_pattern`, `rank_patterns`,
`generate_design`, `export_tokens`, and `validate_pattern`. Nothing is written
to disk and no network calls are made. See `SKILL.md` for agent guidance.

### Studio API

`ui3 serve` binds to `127.0.0.1` and exposes `GET /api/meta`,
`GET /api/patterns` (with `search`, `category`, `platform` query params),
`GET /api/patterns/:id`, `GET /api/tokens?ids=a,b`, `POST /api/score`,
`POST /api/design`, and `POST /api/validate`.

## Catalogue

24 patterns across six categories: gesture (pull-to-refresh, swipe-to-delete,
drag-to-reorder, long-press-menu, pinch-to-zoom), layout (bottom-sheet,
progressive-disclosure, sticky-action-bar, modal-dialog, image-carousel),
feedback (skeleton-loading, optimistic-update, undo-toast, empty-state,
tooltip), navigation (command-palette, segmented-control, tab-bar), data
(infinite-scroll, search-as-you-type, pagination), and form
(inline-validation, stepper-form, autosave). Add your own by writing a pattern
JSON file and checking it with `ui3 validate`; `examples/custom-pattern.json`
shows the schema.

## Limits

- The catalogue is opinionated and finite: 24 patterns with trait scores set
  by hand. Scoring is a decision aid, not a substitute for usability testing.
- Motion timings are sensible defaults, not measurements from any specific app.
- The studio is API-tested (the test suite exercises every endpoint) but has
  not been visually browser-tested.
- Custom patterns can be validated but are not merged into the built-in
  catalogue at runtime; fork `src/patterns.js` to extend it.

## Development

```sh
npm test
```

Tests use the built-in `node:test` runner and cover the catalogue, search,
scoring, DESIGN.md and token generation, validation, the CLI, the studio API,
and the MCP server.

## Licence

MIT. Inspired by [21ar/open-ui](https://github.com/21ar/open-ui) — the idea of
studying real app UI interactions and handing the recipe to an AI agent or
designer. All catalogue content and code here are original.
