'use strict';

const { PATTERNS, getPattern } = require('./patterns');
const { searchPatterns } = require('./catalog');

// A brief describes the job: where it runs, how often users meet it, and
// how costly a mistake is. Scoring is deliberately transparent: every
// point is listed in the breakdown with the reason it was awarded.
const FREQUENCIES = { rare: 1, occasional: 2, daily: 4, constant: 5 };
const RISKS = { low: 1, medium: 3, high: 5 };

// Criterion weights; they sum to 100.
const WEIGHTS = { platform: 30, frequency: 25, risk: 25, learnability: 10, cost: 10 };

function normaliseBrief(brief = {}) {
  const platform = brief.platform || 'web';
  const frequency = brief.frequency || 'daily';
  const risk = brief.risk || 'low';
  if (!['mobile', 'web', 'desktop'].includes(platform)) {
    throw new Error(`unknown platform "${platform}" (use mobile, web, or desktop)`);
  }
  if (!(frequency in FREQUENCIES)) {
    throw new Error(`unknown frequency "${frequency}" (use ${Object.keys(FREQUENCIES).join(', ')})`);
  }
  if (!(risk in RISKS)) {
    throw new Error(`unknown risk "${risk}" (use ${Object.keys(RISKS).join(', ')})`);
  }
  return { platform, frequency, risk };
}

// How close a 1-5 trait is to a 1-5 target, as a 0-1 fraction. Patterns
// that exceed the target are not penalised where exceeding is good
// (frequencyFit, riskTolerance); callers pass exact=true where overshoot
// should count against the pattern.
function closeness(trait, target, exact = false) {
  const gap = exact ? Math.abs(trait - target) : Math.max(0, target - trait);
  return Math.max(0, 1 - gap / 4);
}

function scorePattern(pattern, briefInput = {}) {
  const brief = normaliseBrief(briefInput);
  const breakdown = [];

  const platformOk = pattern.platforms.includes(brief.platform);
  breakdown.push({
    criterion: 'platform',
    points: platformOk ? WEIGHTS.platform : 0,
    max: WEIGHTS.platform,
    reason: platformOk
      ? `designed for ${brief.platform}`
      : `not designed for ${brief.platform} (supports ${pattern.platforms.join(', ')})`,
  });

  const freqTarget = FREQUENCIES[brief.frequency];
  breakdown.push({
    criterion: 'frequency',
    points: Math.round(WEIGHTS.frequency * closeness(pattern.traits.frequencyFit, freqTarget)),
    max: WEIGHTS.frequency,
    reason: `frequency fit ${pattern.traits.frequencyFit}/5 for ${brief.frequency} use`,
  });

  const riskTarget = RISKS[brief.risk];
  breakdown.push({
    criterion: 'risk',
    points: Math.round(WEIGHTS.risk * closeness(pattern.traits.riskTolerance, riskTarget)),
    max: WEIGHTS.risk,
    reason: `risk tolerance ${pattern.traits.riskTolerance}/5 for ${brief.risk}-risk actions`,
  });

  breakdown.push({
    criterion: 'learnability',
    points: Math.round(WEIGHTS.learnability * (pattern.traits.learnability / 5)),
    max: WEIGHTS.learnability,
    reason: `learnability ${pattern.traits.learnability}/5`,
  });

  breakdown.push({
    criterion: 'cost',
    points: Math.round(WEIGHTS.cost * ((6 - pattern.traits.cost) / 5)),
    max: WEIGHTS.cost,
    reason: `implementation cost ${pattern.traits.cost}/5 (lower is cheaper)`,
  });

  const total = breakdown.reduce((sum, row) => sum + row.points, 0);
  const verdict = !platformOk ? 'wrong platform'
    : total >= 80 ? 'strong fit'
    : total >= 60 ? 'workable'
    : total >= 40 ? 'weak fit'
    : 'poor fit';

  return { id: pattern.id, name: pattern.name, brief, score: total, verdict, breakdown };
}

function scoreById(id, brief) {
  const pattern = getPattern(id);
  if (!pattern) throw new Error(`unknown pattern "${id}"`);
  return scorePattern(pattern, brief);
}

// Rank the catalogue (optionally filtered) against one brief, best first.
function rankPatterns(briefInput = {}, { category = '', query = '', limit = 10 } = {}) {
  const brief = normaliseBrief(briefInput);
  const pool = searchPatterns({ category, query }, PATTERNS);
  return pool
    .map((pattern) => scorePattern(pattern, brief))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, Math.max(1, limit));
}

module.exports = { scorePattern, scoreById, rankPatterns, normaliseBrief, WEIGHTS };
