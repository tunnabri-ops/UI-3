'use strict';

const { resolvePatterns } = require('./tokens');
const { scorePattern, normaliseBrief } = require('./score');

function list(items) {
  return items.map((item) => `- ${item}`).join('\n');
}

// Builds a DESIGN.md brief for a chosen set of patterns: the document you
// hand to a designer or an AI agent before implementation starts. When a
// brief is supplied, each pattern also carries its fit score and reasons.
function generateDesign(ids, briefInput = null, title = 'Interaction Design Brief') {
  if (!ids || !ids.length) throw new Error('choose at least one pattern');
  const patterns = resolvePatterns(ids);
  const brief = briefInput ? normaliseBrief(briefInput) : null;

  const out = [`# ${title}`, ''];
  out.push('Interaction patterns selected for this product, with the recipe for each:');
  out.push('when to use it, what it is made of, how it moves, and how it stays accessible.');
  out.push('');

  if (brief) {
    out.push('## Brief', '');
    out.push(`- Platform: ${brief.platform}`);
    out.push(`- Use frequency: ${brief.frequency}`);
    out.push(`- Cost of a mistake: ${brief.risk}`);
    out.push('');
  }

  out.push('## Motion tokens', '');
  out.push('| Pattern | Enter | Exit | Easing |');
  out.push('| --- | --- | --- | --- |');
  for (const p of patterns) {
    out.push(`| ${p.name} | ${p.motion.enterMs}ms | ${p.motion.exitMs}ms | \`${p.motion.easing}\` |`);
  }
  out.push('');
  out.push('Export these as CSS custom properties with `ui3 tokens ' +
    patterns.map((p) => p.id).join(' ') + '`.');
  out.push('Honour `prefers-reduced-motion`: the exported tokens zero durations under that query,');
  out.push('and each pattern below states its reduced-motion behaviour.');
  out.push('');

  out.push('## Patterns', '');
  for (const p of patterns) {
    out.push(`### ${p.name} (\`${p.id}\`)`, '');
    out.push(`${p.summary}`, '');
    out.push(`- Category: ${p.category}`);
    out.push(`- Platforms: ${p.platforms.join(', ')}`);
    if (brief) {
      const scored = scorePattern(p, brief);
      out.push(`- Fit for this brief: ${scored.score}/100 (${scored.verdict})`);
      for (const row of scored.breakdown) {
        out.push(`  - ${row.criterion}: ${row.points}/${row.max} — ${row.reason}`);
      }
    }
    out.push('', '**When to use**', '', list(p.whenToUse), '');
    out.push('**When not to use**', '', list(p.whenNot), '');
    out.push('**Anatomy**', '', list(p.anatomy), '');
    out.push('**States**', '', list(p.states), '');
    out.push('**Motion**', '');
    out.push(`- Enter ${p.motion.enterMs}ms, exit ${p.motion.exitMs}ms, easing \`${p.motion.easing}\``);
    out.push(`- Reduced motion: ${p.motion.reducedMotion}`);
    out.push('', '**Accessibility**', '', list(p.accessibility), '');
    out.push('**Do**', '', list(p.do), '');
    out.push("**Don't**", '', list(p.dont), '');
  }

  out.push('## Implementation checklist', '');
  out.push('- [ ] Every gesture has a visible, non-gesture alternative');
  out.push('- [ ] Focus is visible and returns to the trigger after overlays close');
  out.push('- [ ] Reduced-motion behaviour implemented per pattern above');
  out.push('- [ ] Destructive actions are undoable or confirmed, never both absent');
  out.push('- [ ] Loading, empty, and error states designed, not improvised');
  out.push('');

  return out.join('\n');
}

module.exports = { generateDesign };
