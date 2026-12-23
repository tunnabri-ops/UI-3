#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { PATTERNS, CATEGORIES, PLATFORMS, getPattern } = require('../src/patterns');
const { searchPatterns } = require('../src/catalog');
const { scoreById, rankPatterns } = require('../src/score');
const { generateDesign } = require('../src/design');
const { exportTokens } = require('../src/tokens');
const { validatePattern } = require('../src/validate');
const { serve } = require('../src/server');
const { runMcp } = require('../src/mcp');

const VERSION = '1.0.0';

const HELP = `UI-3 — UI interaction-pattern recipes

Usage: ui3 <command> [options]

Commands:
  list                     List patterns (--category, --platform, --search, --json)
  show <id>                Show one pattern recipe (--json)
  score <id>               Score a pattern against a brief
  rank                     Rank the catalogue against a brief (--category, --limit)
  design <id...>           Generate a DESIGN.md brief (--out FILE)
  tokens [id...]           Export CSS motion tokens (--out FILE)
  validate <file>          Validate a pattern JSON file
  serve                    Start the local studio (--port, default 4173)
  mcp                      Run the MCP stdio server (read-only tools)

Brief options (score, rank, design):
  --platform mobile|web|desktop     (default web)
  --frequency rare|occasional|daily|constant  (default daily)
  --risk low|medium|high            (default low)

Other:
  --json                   Machine-readable output where supported
  --help, --version

Categories: ${CATEGORIES.join(', ')}
Platforms: ${PLATFORMS.join(', ')}
${PATTERNS.length} patterns in the built-in catalogue.`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const [key, inline] = arg.slice(2).split('=', 2);
      if (inline !== undefined) flags[key] = inline;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[key] = argv[++i];
      else flags[key] = true;
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function briefFrom(flags) {
  const brief = {};
  if (flags.platform) brief.platform = flags.platform;
  if (flags.frequency) brief.frequency = flags.frequency;
  if (flags.risk) brief.risk = flags.risk;
  return Object.keys(brief).length ? brief : null;
}

function printScore(result) {
  process.stdout.write(`${result.name} (${result.id}): ${result.score}/100 — ${result.verdict}\n`);
  for (const row of result.breakdown) {
    process.stdout.write(`  ${row.criterion.padEnd(13)} ${String(row.points).padStart(2)}/${row.max}  ${row.reason}\n`);
  }
}

function writeOut(flags, text, label) {
  if (flags.out) {
    fs.writeFileSync(flags.out, text);
    process.stdout.write(`Wrote ${label} to ${flags.out}\n`);
  } else {
    process.stdout.write(text.endsWith('\n') ? text : `${text}\n`);
  }
}

function main(argv) {
  const { positional, flags } = parseArgs(argv);
  const [command, ...rest] = positional;

  if (!command || flags.help || command === 'help') {
    process.stdout.write(`${HELP}\n`);
    return 0;
  }
  if (flags.version || command === 'version') {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }

  switch (command) {
    case 'list': {
      const results = searchPatterns({
        query: flags.search || '', category: flags.category || '', platform: flags.platform || '',
      });
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
      } else {
        for (const p of results) {
          process.stdout.write(`${p.id.padEnd(24)} ${p.category.padEnd(11)} ${p.summary}\n`);
        }
        process.stdout.write(`\n${results.length} pattern(s)\n`);
      }
      return 0;
    }
    case 'show': {
      const pattern = getPattern(rest[0]);
      if (!pattern) throw new Error(`unknown pattern "${rest[0]}" (try: ui3 list)`);
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(pattern, null, 2)}\n`);
        return 0;
      }
      const section = (title, items) =>
        `\n${title}\n${items.map((item) => `  - ${item}`).join('\n')}\n`;
      process.stdout.write(
        `${pattern.name} (${pattern.id})\n${pattern.summary}\n` +
        `Category: ${pattern.category}   Platforms: ${pattern.platforms.join(', ')}\n` +
        section('When to use', pattern.whenToUse) +
        section('When not to use', pattern.whenNot) +
        section('Anatomy', pattern.anatomy) +
        section('States', pattern.states) +
        `\nMotion: enter ${pattern.motion.enterMs}ms, exit ${pattern.motion.exitMs}ms, ` +
        `easing ${pattern.motion.easing}\nReduced motion: ${pattern.motion.reducedMotion}\n` +
        section('Accessibility', pattern.accessibility) +
        section('Do', pattern.do) +
        section("Don't", pattern.dont),
      );
      return 0;
    }
    case 'score': {
      if (!rest[0]) throw new Error('usage: ui3 score <id> [--platform web] [--frequency daily] [--risk low]');
      const result = scoreById(rest[0], briefFrom(flags) || {});
      if (flags.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      else printScore(result);
      return 0;
    }
    case 'rank': {
      const results = rankPatterns(briefFrom(flags) || {}, {
        category: flags.category || '',
        query: flags.search || '',
        limit: flags.limit ? Number(flags.limit) : 10,
      });
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
      } else {
        results.forEach((result, index) => {
          process.stdout.write(
            `${String(index + 1).padStart(2)}. ${result.id.padEnd(24)} ${result.score}/100  ${result.verdict}\n`,
          );
        });
      }
      return 0;
    }
    case 'design': {
      if (!rest.length) throw new Error('usage: ui3 design <id...> [--out DESIGN.md]');
      const markdown = generateDesign(rest, briefFrom(flags), flags.title || undefined);
      writeOut(flags, markdown, 'DESIGN.md brief');
      return 0;
    }
    case 'tokens': {
      writeOut(flags, exportTokens(rest), 'CSS tokens');
      return 0;
    }
    case 'validate': {
      if (!rest[0]) throw new Error('usage: ui3 validate <file.json>');
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(rest[0], 'utf8'));
      } catch (err) {
        throw new Error(`cannot read ${rest[0]} as JSON: ${err.message}`);
      }
      const result = validatePattern(parsed);
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } else if (result.valid) {
        process.stdout.write(`${rest[0]}: valid pattern\n`);
        for (const warning of result.warnings) process.stdout.write(`  warning: ${warning}\n`);
      } else {
        process.stdout.write(`${rest[0]}: invalid\n`);
        for (const error of result.errors) process.stdout.write(`  error: ${error}\n`);
        for (const warning of result.warnings) process.stdout.write(`  warning: ${warning}\n`);
      }
      return result.valid ? 0 : 1;
    }
    case 'serve': {
      serve(flags.port ? Number(flags.port) : 4173);
      return 0;
    }
    case 'mcp': {
      runMcp();
      return 0;
    }
    default:
      throw new Error(`unknown command "${command}" (try: ui3 --help)`);
  }
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`ui3: ${err.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { main, parseArgs };
