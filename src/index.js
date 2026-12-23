'use strict';

const { PATTERNS, CATEGORIES, PLATFORMS, getPattern } = require('./patterns');
const { searchPatterns } = require('./catalog');
const { scorePattern, scoreById, rankPatterns } = require('./score');
const { generateDesign } = require('./design');
const { exportTokens } = require('./tokens');
const { validatePattern } = require('./validate');
const { createServer, serve } = require('./server');

module.exports = {
  PATTERNS, CATEGORIES, PLATFORMS, getPattern,
  searchPatterns, scorePattern, scoreById, rankPatterns,
  generateDesign, exportTokens, validatePattern,
  createServer, serve,
};
