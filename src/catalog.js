'use strict';

const { PATTERNS } = require('./patterns');

// Free-text search across the fields a designer would actually type, plus
// exact filters for category and platform. All filters combine with AND.
function searchPatterns({ query = '', category = '', platform = '' } = {}, patterns = PATTERNS) {
  const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  return patterns.filter((pattern) => {
    if (category && pattern.category !== category) return false;
    if (platform && !pattern.platforms.includes(platform)) return false;
    if (!terms.length) return true;
    const haystack = [
      pattern.id, pattern.name, pattern.category, pattern.summary,
      ...pattern.whenToUse, ...pattern.anatomy,
    ].join(' ').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

module.exports = { searchPatterns };
