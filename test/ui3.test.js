'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const {
  PATTERNS, CATEGORIES, getPattern, searchPatterns,
  scorePattern, scoreById, rankPatterns, generateDesign,
  exportTokens, validatePattern, createServer,
} = require('../src/index');
const { handle: mcpHandle } = require('../src/mcp');

const BIN = path.join(__dirname, '..', 'bin', 'ui3.js');
const EXAMPLES = path.join(__dirname, '..', 'examples');

function cli(args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [BIN, ...args], (error, stdout, stderr) => {
      resolve({ code: error ? error.code : 0, stdout, stderr });
    });
  });
}

test('catalogue holds 24 patterns with unique ids', () => {
  assert.equal(PATTERNS.length, 24);
  assert.equal(new Set(PATTERNS.map((p) => p.id)).size, 24);
});

test('every built-in pattern passes schema validation', () => {
  for (const pattern of PATTERNS) {
    const result = validatePattern(pattern);
    assert.deepEqual(result.errors, [], `${pattern.id}: ${result.errors.join('; ')}`);
    assert.equal(result.valid, true);
  }
});

test('every category is represented', () => {
  assert.deepEqual(CATEGORIES, ['data', 'feedback', 'form', 'gesture', 'layout', 'navigation']);
  for (const category of CATEGORIES) {
    assert.ok(PATTERNS.some((p) => p.category === category), category);
  }
});

test('search matches keywords across fields', () => {
  const ids = searchPatterns({ query: 'delete' }).map((p) => p.id);
  assert.ok(ids.includes('swipe-to-delete'));
  assert.ok(ids.includes('undo-toast'));
});

test('search combines category and platform filters', () => {
  const results = searchPatterns({ category: 'gesture', platform: 'desktop' });
  assert.ok(results.length > 0);
  assert.ok(results.every((p) => p.category === 'gesture' && p.platforms.includes('desktop')));
});

test('search with no match returns an empty list', () => {
  assert.deepEqual(searchPatterns({ query: 'zzzznope' }), []);
});

test('getPattern returns null for unknown ids', () => {
  assert.equal(getPattern('nope'), null);
  assert.equal(getPattern('undo-toast').name, 'Undo Toast');
});

test('score breakdown sums to the total and stays within 0-100', () => {
  for (const pattern of PATTERNS) {
    const result = scorePattern(pattern, { platform: 'web', frequency: 'daily', risk: 'medium' });
    assert.equal(result.breakdown.reduce((sum, row) => sum + row.points, 0), result.score);
    assert.ok(result.score >= 0 && result.score <= 100);
    assert.equal(result.breakdown.length, 5);
  }
});

test('wrong platform scores zero on the platform criterion', () => {
  const result = scoreById('pull-to-refresh', { platform: 'desktop', frequency: 'daily', risk: 'low' });
  assert.equal(result.breakdown[0].points, 0);
  assert.equal(result.verdict, 'wrong platform');
});

test('high-risk briefs penalise low risk-tolerance patterns', () => {
  const brief = { platform: 'mobile', frequency: 'daily' };
  const low = scoreById('swipe-to-delete', { ...brief, risk: 'low' });
  const high = scoreById('swipe-to-delete', { ...brief, risk: 'high' });
  assert.ok(high.score < low.score);
});

test('invalid brief values are rejected with a clear message', () => {
  assert.throws(() => scoreById('undo-toast', { platform: 'fridge' }), /unknown platform/);
  assert.throws(() => scoreById('undo-toast', { frequency: 'hourly' }), /unknown frequency/);
  assert.throws(() => scoreById('undo-toast', { risk: 'extreme' }), /unknown risk/);
  assert.throws(() => scoreById('nope', {}), /unknown pattern/);
});

test('rank returns best-first results honouring the limit', () => {
  const results = rankPatterns({ platform: 'mobile', frequency: 'constant', risk: 'low' }, { limit: 5 });
  assert.equal(results.length, 5);
  for (let i = 1; i < results.length; i += 1) {
    assert.ok(results[i - 1].score >= results[i].score);
  }
});

test('DESIGN.md contains recipes, tokens table, and checklist', () => {
  const md = generateDesign(['bottom-sheet', 'undo-toast'], { platform: 'mobile', frequency: 'daily', risk: 'medium' });
  assert.match(md, /^# Interaction Design Brief/);
  assert.match(md, /## Motion tokens/);
  assert.match(md, /\| Bottom Sheet \| 300ms \| 240ms \|/);
  assert.match(md, /### Undo Toast \(`undo-toast`\)/);
  assert.match(md, /Fit for this brief: \d+\/100/);
  assert.match(md, /Reduced motion:/);
  assert.match(md, /## Implementation checklist/);
});

test('DESIGN.md without a brief omits scores; bad input throws', () => {
  const md = generateDesign(['tooltip']);
  assert.doesNotMatch(md, /Fit for this brief/);
  assert.throws(() => generateDesign([]), /at least one pattern/);
  assert.throws(() => generateDesign(['nope']), /unknown pattern/);
});

test('CSS tokens cover selected patterns and reduced motion', () => {
  const css = exportTokens(['bottom-sheet']);
  assert.match(css, /--ui3-bottom-sheet-enter: 300ms;/);
  assert.match(css, /--ui3-bottom-sheet-easing: cubic-bezier/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /--ui3-bottom-sheet-enter: 0ms;/);
  assert.doesNotMatch(css, /undo-toast/);
});

test('CSS tokens default to the whole catalogue', () => {
  const css = exportTokens();
  for (const pattern of PATTERNS) {
    assert.ok(css.includes(`--ui3-${pattern.id}-enter:`), pattern.id);
  }
  assert.throws(() => exportTokens(['nope']), /unknown pattern/);
});

test('validator accepts the example custom pattern with a slow-motion warning', () => {
  const pattern = JSON.parse(fs.readFileSync(path.join(EXAMPLES, 'custom-pattern.json'), 'utf8'));
  const result = validatePattern(pattern);
  assert.equal(result.valid, true);
  assert.ok(result.warnings.some((w) => w.includes('900ms')));
});

test('validator reports every problem in the invalid example', () => {
  const pattern = JSON.parse(fs.readFileSync(path.join(EXAMPLES, 'invalid-pattern.json'), 'utf8'));
  const result = validatePattern(pattern);
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 8, result.errors.join('; '));
  assert.ok(result.errors.some((e) => e.includes('kebab-case')));
  assert.ok(result.errors.some((e) => e.includes('unknown platform')));
});

test('validator rejects non-objects', () => {
  assert.equal(validatePattern(null).valid, false);
  assert.equal(validatePattern([1, 2]).valid, false);
  assert.equal(validatePattern('x').valid, false);
});

test('CLI list, show, and score work', async () => {
  const list = await cli(['list', '--category', 'gesture']);
  assert.equal(list.code, 0);
  assert.match(list.stdout, /pull-to-refresh/);
  assert.doesNotMatch(list.stdout, /command-palette/);

  const show = await cli(['show', 'command-palette']);
  assert.match(show.stdout, /Command Palette/);
  assert.match(show.stdout, /Accessibility/);

  const score = await cli(['score', 'swipe-to-delete', '--platform', 'mobile', '--risk', 'high', '--json']);
  const parsed = JSON.parse(score.stdout);
  assert.equal(parsed.id, 'swipe-to-delete');
  assert.equal(parsed.breakdown.length, 5);
});

test('CLI design and tokens write files; validate sets exit codes', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ui3-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const design = await cli(['design', 'tab-bar', 'empty-state', '--platform', 'mobile', '--out', path.join(dir, 'DESIGN.md')]);
  assert.equal(design.code, 0);
  assert.match(fs.readFileSync(path.join(dir, 'DESIGN.md'), 'utf8'), /### Tab Bar/);

  const tokens = await cli(['tokens', 'tab-bar', '--out', path.join(dir, 'tokens.css')]);
  assert.equal(tokens.code, 0);
  assert.match(fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8'), /--ui3-tab-bar-enter/);

  const good = await cli(['validate', path.join(EXAMPLES, 'custom-pattern.json')]);
  assert.equal(good.code, 0);
  const bad = await cli(['validate', path.join(EXAMPLES, 'invalid-pattern.json')]);
  assert.equal(bad.code, 1);
  assert.match(bad.stdout, /invalid/);
});

test('CLI rejects unknown commands and patterns', async () => {
  assert.equal((await cli(['frobnicate'])).code, 1);
  const show = await cli(['show', 'nope']);
  assert.equal(show.code, 1);
  assert.match(show.stderr, /unknown pattern/);
});

test('studio API serves catalogue, scoring, design, tokens, validation', async (t) => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /UI-3 Studio/);

  const list = await (await fetch(`${base}/api/patterns?category=form`)).json();
  assert.ok(list.count >= 3);
  assert.ok(list.patterns.every((p) => p.category === 'form'));

  const detail = await (await fetch(`${base}/api/patterns/undo-toast`)).json();
  assert.equal(detail.name, 'Undo Toast');
  assert.equal((await fetch(`${base}/api/patterns/nope`)).status, 404);

  const scored = await (await fetch(`${base}/api/score`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'undo-toast', brief: { platform: 'web', frequency: 'daily', risk: 'high' } }),
  })).json();
  assert.ok(scored.score > 0);

  const ranked = await (await fetch(`${base}/api/score`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brief: { platform: 'mobile' }, limit: 3 }),
  })).json();
  assert.equal(ranked.results.length, 3);

  const design = await (await fetch(`${base}/api/design`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: ['modal-dialog'] }),
  })).json();
  assert.match(design.markdown, /Modal Dialog/);

  const css = await (await fetch(`${base}/api/tokens?ids=modal-dialog`)).text();
  assert.match(css, /--ui3-modal-dialog-enter: 200ms;/);

  const validation = await (await fetch(`${base}/api/validate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pattern: { id: 'Bad Slug' } }),
  })).json();
  assert.equal(validation.valid, false);
});

test('MCP handler lists tools and runs read-only calls', () => {
  const init = mcpHandle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(init.result.serverInfo.name, 'ui-3');

  const tools = mcpHandle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(tools.result.tools.length, 8);

  const call = mcpHandle({
    jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'score_pattern', arguments: { id: 'undo-toast', brief: { platform: 'web' } } },
  });
  assert.equal(call.result.isError, false);
  assert.match(call.result.content[0].text, /"score":/);

  const bad = mcpHandle({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'get_pattern', arguments: { id: 'nope' } },
  });
  assert.equal(bad.result.isError, true);
});

test('MCP stdio server answers over a pipe', async () => {
  const child = spawn(process.execPath, [BIN, 'mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = [];
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => lines.push(...chunk.split('\n').filter(Boolean)));
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })}\n`);
  child.stdin.write(`${JSON.stringify({
    jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: { name: 'export_tokens', arguments: { ids: ['tooltip'] } },
  })}\n`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  child.kill();
  assert.equal(lines.length, 2);
  assert.match(lines[1], /--ui3-tooltip-enter/);
});
