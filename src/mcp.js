'use strict';

// Minimal MCP server over stdio (JSON-RPC 2.0, newline-delimited).
// Read-only: tools inspect the catalogue and generate text; nothing is
// written to disk and no network calls are made.

const { PATTERNS, CATEGORIES, PLATFORMS, getPattern } = require('./patterns');
const { searchPatterns } = require('./catalog');
const { scoreById, rankPatterns } = require('./score');
const { generateDesign } = require('./design');
const { exportTokens } = require('./tokens');
const { validatePattern } = require('./validate');

const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    platform: { type: 'string', enum: PLATFORMS },
    frequency: { type: 'string', enum: ['rare', 'occasional', 'daily', 'constant'] },
    risk: { type: 'string', enum: ['low', 'medium', 'high'] },
  },
};

const TOOLS = [
  {
    name: 'list_patterns',
    description: 'List interaction patterns, optionally filtered by category or platform.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: CATEGORIES },
        platform: { type: 'string', enum: PLATFORMS },
      },
    },
    run: (args) => searchPatterns(args).map(({ id, name, category, platforms, summary }) =>
      ({ id, name, category, platforms, summary })),
  },
  {
    name: 'search_patterns',
    description: 'Search patterns by keyword across names, summaries, and use cases.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    run: (args) => searchPatterns({ query: args.query }).map((p) => ({ id: p.id, name: p.name, summary: p.summary })),
  },
  {
    name: 'get_pattern',
    description: 'Get the full recipe for one pattern by id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    run: (args) => {
      const pattern = getPattern(args.id);
      if (!pattern) throw new Error(`unknown pattern "${args.id}"`);
      return pattern;
    },
  },
  {
    name: 'score_pattern',
    description: 'Score one pattern against a brief (platform, frequency, risk) with a transparent breakdown.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, brief: BRIEF_SCHEMA },
      required: ['id'],
    },
    run: (args) => scoreById(args.id, args.brief || {}),
  },
  {
    name: 'rank_patterns',
    description: 'Rank the catalogue against a brief, best fit first.',
    inputSchema: {
      type: 'object',
      properties: {
        brief: BRIEF_SCHEMA,
        category: { type: 'string', enum: CATEGORIES },
        limit: { type: 'integer', minimum: 1, maximum: 24 },
      },
    },
    run: (args) => rankPatterns(args.brief || {}, { category: args.category || '', limit: args.limit || 10 }),
  },
  {
    name: 'generate_design',
    description: 'Generate a DESIGN.md brief for a set of pattern ids, optionally scored against a brief.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        brief: BRIEF_SCHEMA,
        title: { type: 'string' },
      },
      required: ['ids'],
    },
    run: (args) => generateDesign(args.ids, args.brief || null, args.title || undefined),
  },
  {
    name: 'export_tokens',
    description: 'Export CSS custom properties for motion tokens (all patterns, or the given ids).',
    inputSchema: {
      type: 'object',
      properties: { ids: { type: 'array', items: { type: 'string' } } },
    },
    run: (args) => exportTokens(args.ids || []),
  },
  {
    name: 'validate_pattern',
    description: 'Validate a user-supplied pattern object against the catalogue schema.',
    inputSchema: {
      type: 'object',
      properties: { pattern: { type: 'object' } },
      required: ['pattern'],
    },
    run: (args) => validatePattern(args.pattern),
  },
];

function handle(message) {
  const { id, method, params = {} } = message;
  const reply = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, text) => ({ jsonrpc: '2.0', id, error: { code, message: text } });

  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: params.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'ui-3', version: '1.0.0' },
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({
        tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
      });
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(-32602, `unknown tool "${params.name}"`);
      try {
        const value = tool.run(params.arguments || {});
        const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
        return reply({ content: [{ type: 'text', text }], isError: false });
      } catch (err) {
        return reply({ content: [{ type: 'text', text: err.message }], isError: true });
      }
    }
    default:
      if (id === undefined) return null; // notification, no reply
      return fail(-32601, `unknown method "${method}"`);
  }
}

function runMcp(input = process.stdin, output = process.stdout) {
  let buffer = '';
  input.setEncoding('utf8');
  input.on('data', (chunk) => {
    buffer += chunk;
    let newline;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try { message = JSON.parse(line); } catch { continue; }
      const response = handle(message);
      if (response) output.write(`${JSON.stringify(response)}\n`);
    }
  });
}

module.exports = { runMcp, handle, TOOLS, PATTERN_COUNT: PATTERNS.length };
