#!/usr/bin/env node
/** Validate the benefit-first membership additions and narrowly scoped preservation. */
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const PHONE = 'tel:+13606539600';
const TOKEN = 'care-refinements.css?v=20261218-membership-benefits';
const PAGES = {
  home: 'home.html',
  'wellness-program': 'wellness-program.html',
  'float-therapy-infrared-sauna': 'float-therapy-infrared-sauna.html',
  'float-therapy': 'float-therapy.html',
  'infrared-sauna': 'infrared-sauna.html',
};
const errors = [];
const checks = {};
const counts = {};
const rawNormalize = value => value.replace(/\r\n?/g, '\n');
const preservationNormalize = value => rawNormalize(value).replace(/>\s+</g, '><').trim();
const esc = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const attr = (opening, name) => {
  const match = opening.match(new RegExp(`(?:^|\\s)${esc(name)}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i'));
  return match ? match[2].replace(/&(?:amp|quot|apos|lt|gt|nbsp);/gi, entity => ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' }[entity.toLowerCase()] ?? entity)) : null;
};
const classes = opening => (attr(opening, 'class') || '').split(/\s+/).filter(Boolean);
const hasClass = (opening, name) => classes(opening).includes(name);
const plainText = markup => markup.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/&(?:amp|quot|apos|lt|gt|nbsp);/gi, entity => ({ '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' }[entity.toLowerCase()] ?? entity)).replace(/\s+/g, ' ').trim();

// Find balanced target elements, including nested elements of the same tag.
function elements(source, tag, className = null) {
  const found = [];
  const openingPattern = new RegExp(`<${esc(tag)}\\b[^>]*>`, 'gi');
  for (const match of source.matchAll(openingPattern)) {
    if (className && !hasClass(match[0], className)) continue;
    const tokenPattern = new RegExp(`<\\/?${esc(tag)}\\b[^>]*>`, 'gi');
    tokenPattern.lastIndex = match.index;
    let depth = 0; let close;
    for (let token; (token = tokenPattern.exec(source));) {
      if (/^<\//.test(token[0])) depth--;
      else if (!/\/\s*>$/.test(token[0])) depth++;
      if (depth === 0) { close = token; break; }
    }
    if (!close) throw new Error(`Unclosed <${tag}> at offset ${match.index}`);
    const end = close.index + close[0].length;
    found.push({ start: match.index, end, opening: match[0], markup: source.slice(match.index, end), inner: source.slice(match.index + match[0].length, close.index) });
  }
  return found;
}
const one = (source, tag, cls, label) => {
  const found = elements(source, tag, cls);
  expect(found.length === 1, `${label}: expected one matching <${tag}>, found ${found.length}`);
  return found.length === 1 ? found[0] : null;
};
const expect = (condition, message) => { if (!condition) errors.push(message); };
async function check(name, operation) {
  const before = errors.length;
  try { await operation(); } catch (error) { errors.push(`${name}: ${error.message}`); }
  checks[name] = errors.length === before;
}
function linkHrefs(source) { return elements(source, 'a').map(link => attr(link.opening, 'href')).filter(Boolean); }
function decorativeSvg(card, label) {
  const svgs = elements(card.markup, 'svg');
  expect(svgs.length === 1, `${label}: expected exactly one inline SVG`);
  if (svgs.length !== 1) return;
  const svg = svgs[0];
  const hiddenAncestor = ['span', 'div'].some(tag => elements(card.markup, tag).some(parent => parent.start < svg.start && parent.end >= svg.end && attr(parent.opening, 'aria-hidden') === 'true'));
  expect(attr(svg.opening, 'aria-hidden') === 'true' || hiddenAncestor, `${label}: SVG must be aria-hidden directly or through a span/div ancestor`);
  expect(attr(svg.opening, 'focusable') === 'false', `${label}: SVG must have focusable="false"`);
}
function sectionOrder(program) {
  const main = one(program, 'main', 'care-refinements', 'program main');
  if (!main) return;
  const source = main.inner;
  const sections = elements(source, 'section');
  const benefits = sections.filter(section => hasClass(section.opening, 'care-membership-benefits'));
  const faqs = sections.filter(section => hasClass(section.opening, 'care-membership-faqs'));
  expect(benefits.length === 1, `Program: expected one care-membership-benefits section, found ${benefits.length}`);
  expect(faqs.length === 1, `Program: expected one care-membership-faqs section, found ${faqs.length}`);
  const hero = sections.find(section => hasClass(section.opening, 'inner-hero'));
  const options = sections.find(section => hasClass(section.opening, 'care-membership-options'));
  const plan = sections.find(section => hasClass(section.opening, 'section-plan'));
  const related = sections.find(section => hasClass(section.opening, 'wellness-related'));
  expect(Boolean(hero && options && plan && related), 'Program: existing hero, options, recurring-care and related sections are required');
  if (hero && options && benefits[0]) expect(hero.end <= benefits[0].start && benefits[0].end <= options.start && !source.slice(hero.end, benefits[0].start).trim() && !source.slice(benefits[0].end, options.start).trim(), 'Program: benefits must directly follow inner-hero and directly precede membership options');
  if (plan && related && faqs[0]) expect(plan.end <= faqs[0].start && faqs[0].end <= related.start && !source.slice(plan.end, faqs[0].start).trim() && !source.slice(faqs[0].end, related.start).trim(), 'Program: FAQs must directly follow section-plan and directly precede wellness-related');
}
function insertedAssetChecks(markup, label) {
  expect(!/<(?:script|img|link)\b/i.test(markup), `${label}: inserted sections must not contain script, image, or link elements`);
  for (const href of linkHrefs(markup)) expect(href === PHONE, `${label}: only the enrollment phone link is allowed in inserted sections`);
  expect(!/\b(?:https?:|data:|javascript:|src\s*=)/i.test(markup), `${label}: inserted sections must not add external assets or executable sources`);
}
function removeNewSections(program) {
  const targets = [...elements(program, 'section', 'care-membership-benefits'), ...elements(program, 'section', 'care-membership-faqs')].sort((a, b) => b.start - a.start);
  let result = program;
  for (const target of targets) result = result.slice(0, target.start) + result.slice(target.end);
  return result;
}
function comparePreserved(current, baseline, label) {
  if (label === 'wellness-program') {
    const mask = source => source.replace(/(<link\b[^>]*href=["']\.\.\/care-refinements\.css)\?[^"']+/gi, '$1');
    current = mask(current);
    baseline = mask(baseline);
  }
  expect(preservationNormalize(current) === preservationNormalize(baseline), `${label}: original normalized markup changed beyond the permitted additions`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 1 || args.length > 2) { errors.push('Usage: node scripts/check-membership-benefits.mjs <project-root> [baseline-directory]'); checks.arguments = false; return; }
  const project = resolve(args[0]);
  const baselineDir = args[1] ? resolve(args[1]) : null;
  const docs = join(project, 'docs');
  const files = {};
  await check('inputs', async () => {
    files.program = rawNormalize(await readFile(join(docs, 'wellness-program', 'index.html'), 'utf8'));
    files.css = rawNormalize(await readFile(join(docs, 'care-refinements.css'), 'utf8'));
    for (const [page, file] of Object.entries(PAGES)) if (page !== 'wellness-program') files[page] = rawNormalize(await readFile(join(docs, file === 'home.html' ? 'index.html' : file.replace('.html', '/index.html')), 'utf8'));
  });
  if (!checks.inputs) return;
  const program = files.program;
  await check('stylesheetToken', () => {
    const matches = [...program.matchAll(/<link\b[^>]*>/gi)].filter(match => /rel\s*=\s*["']stylesheet/i.test(match[0]) && /care-refinements\.css/i.test(match[0]));
    expect(matches.length === 1, `Program: expected one care-refinements stylesheet link, found ${matches.length}`);
    expect(matches[0]?.[0].includes(TOKEN), `Program: stylesheet must use ${TOKEN}`);
  });
  await check('membershipCss', () => {
    expect(/\.care-refinements\s+\.care-membership-benefit-grid\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/.test(files.css), 'Benefits: four-column scoped desktop grid missing');
    expect(/@media\s*\(max-width:\s*1040px\)\s*\{\s*\.care-refinements\s+\.care-membership-benefit-grid\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/.test(files.css), 'Benefits: two-column responsive grid missing');
    expect(/@media\s*\(max-width:\s*560px\)\s*\{\s*\.care-refinements\s+\.care-membership-benefit-grid\s*\{[^}]*minmax\(0,\s*1fr\)/.test(files.css), 'Benefits: single-column mobile grid missing');
    expect(/\.care-refinements\s+\.care-membership-faq-list\s+summary:focus-visible/.test(files.css), 'FAQs: scoped visible keyboard focus missing');
    expect(/\.care-refinements\s+\.care-membership-faq-list\s+summary\s*\{[^}]*min-height:\s*44px/.test(files.css), 'FAQs: minimum touch target missing');
  });
  await check('sectionOrder', () => sectionOrder(program));
  await check('benefits', () => {
    const section = one(program, 'section', 'care-membership-benefits', 'benefits');
    if (!section) return;
    const grid = one(section.markup, 'div', 'care-membership-benefit-grid', 'benefit grid');
    const cards = grid ? elements(grid.markup, 'article', 'care-membership-benefit') : [];
    counts.benefitCards = cards.length;
    expect(cards.length === 4, `Program: expected exactly four benefit articles, found ${cards.length}`);
    const topics = [
      copy => /\$115/.test(copy) && /(?:include|included|includes)/i.test(copy) && /60[ -]?minute massage/i.test(copy),
      copy => /\$115/.test(copy) && /\$145/.test(copy) && /standard/i.test(copy) && /60[ -]?minute/i.test(copy),
      copy => /month[ -]to[ -]month/i.test(copy) && !/cancel[ -]?anytime|no[ -]contract/i.test(copy),
      copy => /eligible/i.test(copy) && /unused(?:\s+massage)?[ -]sessions?/i.test(copy) && /roll[ -]?over/i.test(copy) && !/expir|new expiration/i.test(copy),
    ];
    cards.forEach((card, index) => {
      const copy = plainText(card.inner);
      expect(topics[index]?.(copy), `Program: benefit ${index + 1} topic or order is incorrect`);
      decorativeSvg(card, `Benefit ${index + 1}`);
    });
    insertedAssetChecks(section.markup, 'Benefits');
    expect(!/\b(?:sharing|nationwide|unlimited|one[ -]year|guaranteed|cancel[ -]anytime|no[ -]contract)\b/i.test(plainText(section.inner)), 'Benefits: unsupported promise language found');
  });
  await check('faqs', () => {
    const section = one(program, 'section', 'care-membership-faqs', 'FAQs');
    if (!section) return;
    const list = one(section.markup, 'div', 'care-membership-faq-list', 'FAQ list');
    const details = list ? elements(list.markup, 'details') : [];
    counts.faqs = details.length;
    expect(details.length === 6, `Program: expected exactly six FAQ details, found ${details.length}`);
    const topics = [
      /\$115|include|included/i,
      /\$145[\s\S]*\$115|\$115[\s\S]*\$145|standard/i,
      /unused[ -]session|rollover/i,
      /automatically|recurring|availab/i,
      /float|sauna/i,
      /enroll|call|360[ -]653[ -]9600/i,
    ];
    details.forEach((detail, index) => {
      const summary = one(detail.markup, 'summary', null, `FAQ ${index + 1} summary`);
      const answers = elements(detail.markup, 'p');
      const answer = answers.find(item => item.start >= (summary?.end ?? -1));
      expect(Boolean(summary && plainText(summary.inner)), `FAQ ${index + 1}: summary must be nonempty`);
      expect(Boolean(answer && plainText(answer.inner)), `FAQ ${index + 1}: answer must contain a nonempty paragraph`);
      expect(topics[index]?.test(plainText(detail.inner)), `FAQ ${index + 1}: topic or order is incorrect`);
    });
    expect(hasPhoneLink(section.markup), 'FAQs: enrollment FAQ must include a tel:+13606539600 link');
    insertedAssetChecks(section.markup, 'FAQs');
    expect(!/\b(?:sharing|nationwide|unlimited|one[ -]year|guaranteed|cancel[ -]anytime|no[ -]contract)\b/i.test(plainText(section.inner)), 'FAQs: unsupported promise language found');
  });
  if (baselineDir) await check('baselinePreservation', async () => {
    const baseline = {};
    for (const [page, file] of Object.entries(PAGES)) baseline[page] = rawNormalize(await readFile(join(baselineDir, file), 'utf8'));
    comparePreserved(removeNewSections(program), baseline['wellness-program'], 'wellness-program');
    for (const page of ['home', 'float-therapy-infrared-sauna', 'float-therapy', 'infrared-sauna']) comparePreserved(files[page], baseline[page], page);
    counts.baselinePages = Object.keys(baseline).length;
  });
}
function hasPhoneLink(source) { return elements(source, 'a').some(link => attr(link.opening, 'href') === PHONE); }
try { await main(); } catch (error) { errors.push(`Unexpected checker error: ${error.message}`); }
console.log(JSON.stringify({ membershipBenefitsChecks: errors.length === 0, baselineRequested: Boolean(process.argv[3]), checks, counts, errors }, null, 2));
if (errors.length) process.exitCode = 1;
