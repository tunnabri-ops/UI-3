# UI-3 — Agent Skill

Use UI-3 when a task involves choosing or specifying UI interaction patterns:
designing a screen, writing a DESIGN.md, reviewing an interface, or picking
motion timings. It provides a catalogue of 24 interaction-pattern recipes
(when to use / when not, anatomy, states, motion tokens, accessibility,
do/don't), transparent scoring against a brief, DESIGN.md generation, and CSS
motion-token export.

## Preferred route: MCP

Run `node bin/ui3.js mcp` (or `ui3 mcp` if linked) and use the read-only
tools:

- `list_patterns` / `search_patterns` — find candidates (`category`,
  `platform`, or keyword).
- `get_pattern` — the full recipe for one pattern id.
- `score_pattern` / `rank_patterns` — fit against a brief:
  `{ platform: mobile|web|desktop, frequency: rare|occasional|daily|constant,
  risk: low|medium|high }`. Always report the breakdown reasons, not just
  the total.
- `generate_design` — DESIGN.md for a set of ids, optionally scored.
- `export_tokens` — CSS custom properties for motion tokens.
- `validate_pattern` — check a custom pattern object against the schema.

## CLI fallback

```sh
ui3 list --category gesture --platform mobile
ui3 show swipe-to-delete
ui3 rank --platform mobile --frequency constant --risk high
ui3 design bottom-sheet undo-toast --platform mobile --out DESIGN.md
ui3 tokens bottom-sheet --out tokens.css
ui3 validate my-pattern.json
```

Add `--json` where supported for structured output.

## Guidance

- State the brief (platform, frequency, risk) before recommending patterns;
  the same pattern can be right for a daily mobile inbox and wrong for a
  rare, high-risk desktop admin action.
- Pair destructive gesture patterns (e.g. swipe-to-delete) with a recovery
  pattern (undo-toast) and say so explicitly.
- Carry the accessibility notes and reduced-motion behaviour into any spec
  you write; they are part of the recipe, not decoration.
- Scores are a decision aid with hand-set trait values. Present them as
  reasoning to check, not as measured truth.
