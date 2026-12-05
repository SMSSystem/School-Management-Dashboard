#!/usr/bin/env node
/**
 * Checks the EmailJS templates BEFORE they are pasted into the EmailJS dashboard.
 *
 * Why: EmailJS templates are Mustache, and Mustache parses double-brace text even inside HTML
 * comments. An unclosed tag (for example a comment that mentions "{{#...}}") makes EmailJS send
 * "Template: One or more dynamic variables are corrupted" as the body of every email once the
 * template is saved. See docs/email-templates/README.md.
 *
 * Checks (scripts/emailTemplateCheckLogic.mjs), against each file's profile (TEMPLATE_PROFILES):
 * no braces in comments, no comments at all, balanced sections (none are allowed), only variables
 * the app sends, the required variables, the button's link, no <style>/<script>/flexbox, size, and
 * a clean sample render.
 *
 * Usage:
 *   node scripts/check-email-template.mjs [path-to-template.html]   (no path: every known template)
 *   npm run check:email-template
 *
 * Exits 0 when the template is fine, 1 when it is not (each problem is printed).
 */

import { readFileSync, existsSync } from 'node:fs';
import { TEMPLATE_PROFILES, findTemplateProblems, profileFor } from './emailTemplateCheckLogic.mjs';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('Usage: node scripts/check-email-template.mjs [path-to-template.html]');
  process.exit(0);
}
const paths = process.argv[2]
  ? [process.argv[2]]
  : Object.keys(TEMPLATE_PROFILES).map((name) => `docs/email-templates/${name}`);

let failed = false;
for (const path of paths) {
  const profile = profileFor(path);
  if (!profile) {
    console.error(`No checker profile for ${path} (known: ${Object.keys(TEMPLATE_PROFILES).join(', ')}).`);
    failed = true;
    continue;
  }
  if (!existsSync(path)) {
    console.error(`Template not found: ${path}`);
    failed = true;
    continue;
  }
  const problems = findTemplateProblems(readFileSync(path, 'utf8'), profile.variables, profile);
  if (problems.length === 0) {
    console.log(`OK: ${path} is safe to paste into EmailJS.`);
    continue;
  }
  failed = true;
  console.error(`${path} has ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
}
process.exit(failed ? 1 : 0);
