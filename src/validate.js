'use strict';

const CATEGORIES = ['gesture', 'feedback', 'navigation', 'form', 'layout', 'data'];
const PLATFORMS = ['mobile', 'web', 'desktop'];
const STRING_LISTS = ['whenToUse', 'whenNot', 'anatomy', 'states', 'accessibility', 'do', 'dont'];
const TRAITS = ['frequencyFit', 'riskTolerance', 'learnability', 'cost'];

// Validates a user-supplied pattern object against the catalogue schema.
// Returns { valid, errors, warnings }; errors block use, warnings flag
// entries that would read poorly in a generated DESIGN.md.
function validatePattern(input) {
  const errors = [];
  const warnings = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['pattern must be a JSON object'], warnings };
  }
  const p = input;

  if (typeof p.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) {
    errors.push('id must be a lowercase kebab-case slug, e.g. "pull-to-refresh"');
  }
  if (typeof p.name !== 'string' || !p.name.trim()) errors.push('name is required');
  if (!CATEGORIES.includes(p.category)) {
    errors.push(`category must be one of: ${CATEGORIES.join(', ')}`);
  }
  if (!Array.isArray(p.platforms) || !p.platforms.length) {
    errors.push('platforms must be a non-empty array');
  } else {
    for (const platform of p.platforms) {
      if (!PLATFORMS.includes(platform)) errors.push(`unknown platform: ${platform}`);
    }
    if (new Set(p.platforms).size !== p.platforms.length) warnings.push('platforms contains duplicates');
  }
  if (typeof p.summary !== 'string' || !p.summary.trim()) {
    errors.push('summary is required');
  } else if (p.summary.length > 160) {
    warnings.push('summary is over 160 characters; catalogue summaries stay one line');
  }

  for (const field of STRING_LISTS) {
    if (!Array.isArray(p[field]) || !p[field].length) {
      errors.push(`${field} must be a non-empty array of strings`);
    } else if (p[field].some((item) => typeof item !== 'string' || !item.trim())) {
      errors.push(`${field} must contain only non-empty strings`);
    }
  }

  const motion = p.motion;
  if (!motion || typeof motion !== 'object') {
    errors.push('motion object is required');
  } else {
    for (const key of ['enterMs', 'exitMs']) {
      if (!Number.isFinite(motion[key]) || motion[key] < 0 || motion[key] > 2000) {
        errors.push(`motion.${key} must be a number between 0 and 2000`);
      } else if (motion[key] > 500) {
        warnings.push(`motion.${key} is ${motion[key]}ms; UI transitions over 500ms usually feel slow`);
      }
    }
    if (typeof motion.easing !== 'string' || !motion.easing.trim()) {
      errors.push('motion.easing is required');
    }
    if (typeof motion.reducedMotion !== 'string' || !motion.reducedMotion.trim()) {
      errors.push('motion.reducedMotion is required (describe the reduced-motion behaviour)');
    }
  }

  const traits = p.traits;
  if (!traits || typeof traits !== 'object') {
    errors.push('traits object is required');
  } else {
    for (const key of TRAITS) {
      if (!Number.isInteger(traits[key]) || traits[key] < 1 || traits[key] > 5) {
        errors.push(`traits.${key} must be an integer from 1 to 5`);
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

module.exports = { validatePattern, CATEGORIES, PLATFORMS };
