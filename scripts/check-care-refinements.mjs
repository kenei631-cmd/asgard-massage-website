#!/usr/bin/env node
/**
 * Validate the call-driven care refinements without dependencies or side effects.
 * Usage: node scripts/check-care-refinements.mjs <project-root> [baseline-dir]
 * The optional directory contains the five committed HTML snapshots named below.
 * Run after edits finish; a run against concurrently edited files is provisional.
 */
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

const PROVIDER = 'https://app.locbox.com/website_plugins/lb-0c2ea0f2217c0069d1a1a39afc5f0f8cc810c0a8.js';
const BOOKING = 'https://clients.mindbodyonline.com/classic/ws?studioid=146663&stype=-9';
const GIFT = 'https://app.locbox.com/en/promotions/197264-asgard-massage-and-float-presale-special-asgard-massage-deep-tissue-and-relaxation-massage-smokey-point-wa?channel=website&t_id=95573235';
const PHONE = 'tel:+13606539600';
const PAGES = {
  home: 'index.html',
  'wellness-program': 'wellness-program/index.html',
  'float-therapy-infrared-sauna': 'float-therapy-infrared-sauna/index.html',
  'float-therapy': 'float-therapy/index.html',
  'infrared-sauna': 'infrared-sauna/index.html',
};
const errors = [];
const checks = {};
const counts = {};
const normalize = value => value.replace(/\r\n?/g, '\n');
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const expect = (condition, message) => { if (!condition) errors.push(message); };

async function check(name, operation) {
  const before = errors.length;
  try { await operation(); }
  catch (error) { errors.push(`${name}: ${error.message}`); }
  checks[name] = errors.length === before;
}

function decode(value) {
  return value.replace(/&(?:amp|quot|apos|lt|gt|nbsp);|&#(?:\d+|x[\da-f]+);/gi, entity => {
    const names = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&nbsp;': ' ' };
    if (names[entity.toLowerCase()] !== undefined) return names[entity.toLowerCase()];
    const number = entity.slice(2, -1);
    const code = number[0].toLowerCase() === 'x' ? parseInt(number.slice(1), 16) : Number(number);
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}
const text = markup => decode(markup.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
function attribute(opening, name) {
  const match = opening.match(new RegExp(`(?:^|\\s)${escapeRegex(name)}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i'));
  return match ? decode(match[2]) : null;
}
const hasClass = (opening, name) => (attribute(opening, 'class') || '').split(/\s+/).includes(name);

// Target opening tags with regex, then balance only that tag (nested divs matter).
// Missing, duplicated, or unclosed targets are errors, never two undefined values
// that can accidentally compare equal in preservation checks.
function elements(source, tag, className = null) {
  const result = [];
  const openings = new RegExp(`<${escapeRegex(tag)}\\b[^>]*>`, 'gi');
  for (const match of source.matchAll(openings)) {
    if (className && !hasClass(match[0], className)) continue;
    const tokens = new RegExp(`<\\/?${escapeRegex(tag)}\\b[^>]*>`, 'gi');
    tokens.lastIndex = match.index;
    let depth = 0;
    let closing = null;
    for (let token; (token = tokens.exec(source));) {
      if (/^<\//.test(token[0])) depth--;
      else if (!/\/\s*>$/.test(token[0])) depth++;
      if (depth === 0) { closing = token; break; }
    }
    if (!closing) {
      throw new Error(`Unclosed <${tag}${className ? ` class~="${className}"` : ''}> at offset ${match.index}`);
    }
    const end = closing.index + closing[0].length;
    result.push({ start: match.index, end, opening: match[0], markup: source.slice(match.index, end), inner: source.slice(match.index + match[0].length, closing.index) });
  }
  return result;
}
function one(source, tag, className, label) {
  const found = elements(source, tag, className);
  expect(found.length === 1, `${label}: expected one matching <${tag}>, found ${found.length}`);
  return found.length === 1 ? found[0] : null;
}
const anchors = source => elements(source, 'a').map(item => ({ ...item, href: attribute(item.opening, 'href'), label: text(item.inner) }));
const hasLink = (source, href) => anchors(source).some(item => item.href === href);
const quietGap = source => !source.replace(/<!--[\s\S]*?-->/g, '').trim();
const sixty = /\b60[\s\u2010-\u2015-]*minute\b/i;
const oneMassage = /\b(?:one|1)\s+60[\s\u2010-\u2015-]*minute\s+massage\b/i;
const monthly = /\b(?:per month|each month|monthly|month-to-month)\b|\/\s*month\b/i;

function decorativeSvg(card, label) {
  const svgs = elements(card.markup, 'svg');
  expect(svgs.length === 1, `${label}: expected one decorative inline SVG, found ${svgs.length}`);
  if (svgs.length !== 1) return;
  const svg = svgs[0];
  const hiddenAncestor = ['span', 'div'].some(tag => elements(card.markup, tag).some(parent =>
    parent.start < svg.start && parent.end >= svg.end && attribute(parent.opening, 'aria-hidden') === 'true'));
  expect(attribute(svg.opening, 'aria-hidden') === 'true' || hiddenAncestor, `${label}: inline SVG must be aria-hidden, directly or through its wrapper`);
  expect(attribute(svg.opening, 'focusable') === 'false', `${label}: decorative SVG must have focusable="false"`);
  expect(!/<img\b/i.test(card.markup), `${label}: use inline SVG, not a new image`);
}

function stylesheetChecks(html, page) {
  const head = one(html, 'head', null, `${page} head`);
  if (!head) return;
  const links = [...head.markup.matchAll(/<link\b[^>]*>/gi)]
    .filter(match => attribute(match[0], 'rel')?.toLowerCase() === 'stylesheet');
  const prefix = page === 'home' ? '' : '../';
  const care = links.filter(match => attribute(match[0], 'href')?.split('?')[0] === `${prefix}care-refinements.css`);
  expect(care.length === 1, `${page}: load care-refinements.css exactly once in the head`);
  expect(links.some(match => attribute(match[0], 'href')?.split('?')[0] === `${prefix}site.css`), `${page}: existing site.css link missing`);
  if (page === 'float-therapy-infrared-sauna') {
    expect(links.some(match => attribute(match[0], 'href')?.split('?')[0] === '../wellness-destination.css'), `${page}: existing wellness-destination.css link missing`);
  }
  if (care.length === 1) expect(links.at(-1) === care[0], `${page}: care-refinements.css must follow all existing stylesheets`);
}

function programDescriptions(html, label) {
  const head = one(html, 'head', null, `${label} head`);
  if (!head) return null;
  const values = [];
  for (const [kind, name] of [['name', 'description'], ['property', 'og:description'], ['name', 'twitter:description']]) {
    const matches = [...head.markup.matchAll(/<meta\b[^>]*>/gi)].filter(match => attribute(match[0], kind) === name);
    expect(matches.length === 1, `${label}: expected one ${name} meta tag, found ${matches.length}`);
    if (matches.length === 1) {
      const value = attribute(matches[0][0], 'content');
      expect(Boolean(value), `${label}: ${name} content missing or empty`);
      values.push(value);
    }
  }
  const scripts = elements(head.markup, 'script').filter(item => attribute(item.opening, 'type') === 'application/ld+json');
  expect(scripts.length > 0, `${label}: JSON-LD script missing`);
  const pages = [];
  for (const script of scripts) {
    const data = JSON.parse(script.inner);
    const nodes = Array.isArray(data) ? data : data['@graph'] || [data];
    for (const node of nodes) if ([].concat(node['@type'] || []).includes('WebPage')) pages.push(node);
  }
  expect(pages.length === 1, `${label}: expected one JSON-LD WebPage, found ${pages.length}`);
  if (pages.length === 1) {
    expect(typeof pages[0].description === 'string' && pages[0].description.trim(), `${label}: WebPage description missing or empty`);
    values.push(pages[0].description);
  }
  expect(values.length === 4 && values.every(value => value === values[0]), `${label}: meta/OG/Twitter/WebPage descriptions must agree`);
  return values.length === 4 ? values[0] : null;
}

// Replace only the WebPage's description literal, not any other JSON-LD field.
function maskWebPageDescription(source, label) {
  const pattern = /("@type"\s*:\s*"WebPage"[^{}]*?"description"\s*:\s*)("(?:\\.|[^"\\])*")/g;
  const found = [...source.matchAll(pattern)];
  expect(found.length === 1, `${label}: targeted WebPage description match failed (found ${found.length})`);
  return source.replace(pattern, '$1"__PROGRAM_DESCRIPTION__"');
}
function preservationHead(html, program, label) {
  const head = one(html, 'head', null, `${label} head`);
  if (!head) return null;
  // JSON-LD is compared separately, byte-for-byte except the one permitted
  // description. Ignore only whitespace between remaining head elements.
  let result = head.markup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, match => {
    const opening = match.match(/^<script\b[^>]*>/i)?.[0] || '';
    return attribute(opening, 'type') === 'application/ld+json' ? '' : match;
  }).replace(/\s*<link\b[^>]*>/gi, match => attribute(match.trim(), 'rel')?.toLowerCase() === 'stylesheet' ? '' : match);
  if (program) {
    for (const [kind, name] of [['name', 'description'], ['property', 'og:description'], ['name', 'twitter:description']]) {
      let count = 0;
      result = result.replace(/<meta\b[^>]*>/gi, match => {
        if (attribute(match, kind) !== name) return match;
        count++;
        expect(/\bcontent\s*=\s*(["'])[\s\S]*?\1/i.test(match), `${label}: ${name} content match failed`);
        return match.replace(/(\bcontent\s*=\s*)(["'])[\s\S]*?\2/i, '$1"__PROGRAM_DESCRIPTION__"');
      });
      expect(count === 1, `${label}: targeted ${name} match failed (found ${count})`);
    }
  }
  return result.replace(/>\s+</g, '><').trim();
}
function sameSingle(current, baseline, tag, className, label) {
  const now = one(current, tag, className, `${label} current`);
  const then = one(baseline, tag, className, `${label} baseline`);
  if (now && then) expect(now.markup === then.markup, `${label}: original markup changed`);
}
function sameList(current, baseline, tag, expectedCount, label) {
  const now = elements(current, tag).map(item => item.markup);
  const then = elements(baseline, tag).map(item => item.markup);
  if (expectedCount !== undefined) {
    expect(now.length === expectedCount && then.length === expectedCount, `${label}: expected ${expectedCount} current and baseline elements, found ${now.length}/${then.length}`);
  } else expect(then.length > 0, `${label}: baseline match missing`);
  expect(JSON.stringify(now) === JSON.stringify(then), `${label}: original markup or order changed`);
}

// Split only at top-level delimiters; commas in :has(), :is(), attributes,
// strings, or escaped identifiers must not become unscoped selectors.
function splitTopLevel(source, delimiter) {
  const result = [];
  let start = 0;
  let quote = null;
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '\\') { i++; continue; }
    if (quote) { if (char === quote) quote = null; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '(' || char === '[') depth++;
    if (char === ')' || char === ']') depth--;
    if (char === delimiter && depth === 0) { result.push(source.slice(start, i).trim()); start = i + 1; }
  }
  expect(!quote && depth === 0, `CSS: unbalanced selector/declaration grouping in ${source.slice(0, 100)}`);
  result.push(source.slice(start).trim());
  return result;
}
function cssRules(source) {
  expect(!/\/\*(?:(?!\*\/)[\s\S])*$/.test(source), 'CSS: unterminated comment');
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  let quote = null;
  let depth = 0;
  let minimum = 0;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (char === '\\') { i++; continue; }
    if (quote) { if (char === quote) quote = null; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '{') depth++;
    if (char === '}') depth--;
    minimum = Math.min(minimum, depth);
  }
  expect(depth === 0 && minimum === 0 && !quote, 'CSS: unbalanced braces or string');

  function parse(start, end) {
    let cursor = start;
    while (cursor < end) {
      while (/\s/.test(clean[cursor] || '') && cursor < end) cursor++;
      if (cursor >= end) break;
      let opening = cursor;
      let nesting = 0;
      let string = null;
      for (; opening < end; opening++) {
        const char = clean[opening];
        if (char === '\\') { opening++; continue; }
        if (string) { if (char === string) string = null; continue; }
        if (char === '"' || char === "'") { string = char; continue; }
        if (char === '(' || char === '[') nesting++;
        if (char === ')' || char === ']') nesting--;
        if (nesting === 0 && /[{};]/.test(char)) break;
      }
      const header = clean.slice(cursor, opening).trim();
      if (clean[opening] !== '{') {
        expect(false, `CSS: expected a rule block, found ${header.slice(0, 100) || clean[opening] || 'trailing text'}`);
        if (opening >= end) break;
        cursor = opening + 1;
        continue;
      }
      let closing = opening + 1;
      let braces = 1;
      string = null;
      for (; closing < end; closing++) {
        const char = clean[closing];
        if (char === '\\') { closing++; continue; }
        if (string) { if (char === string) string = null; continue; }
        if (char === '"' || char === "'") { string = char; continue; }
        if (char === '{') braces++;
        if (char === '}' && --braces === 0) break;
      }
      if (braces !== 0) { expect(false, `CSS: unclosed rule ${header.slice(0, 100)}`); break; }
      if (header.startsWith('@')) {
        expect(/^@media\b/i.test(header), `CSS: only @media is allowed, found ${header}`);
        if (/^@media\b/i.test(header)) parse(opening + 1, closing);
      } else {
        const selectors = splitTopLevel(header, ',');
        const body = clean.slice(opening + 1, closing);
        expect(!/[{}]/.test(body), `CSS: nested non-media rule is not allowed in ${header}`);
        const declarations = new Map();
        for (const declaration of splitTopLevel(body, ';').filter(Boolean)) {
          const match = declaration.match(/^([\w-]+)\s*:\s*([\s\S]+)$/);
          expect(Boolean(match), `CSS: malformed declaration in ${header}: ${declaration}`);
          if (match) declarations.set(match[1].toLowerCase(), match[2].trim());
        }
        for (const selector of selectors) {
          expect(/^\.(?:care-refinements|wellness-design)(?=[\s.#:[>+~]|$)/.test(selector), `CSS: unscoped selector: ${selector}`);
          expect(!/\b(?:site-header|site-nav|site-footer|header-inner|footer-inner|footer-brand|mega-menu|menu-toggle|skip-link)\b/.test(selector), `CSS: shared chrome selector forbidden: ${selector}`);
          expect(!/(?:^|[\s>+~,(])(?:html|body|header|footer|h1)(?=[\s.#:[>+~),]|$)|:root\b/i.test(selector), `CSS: global chrome/H1 selector forbidden: ${selector}`);
        }
        for (const property of declarations.keys()) {
          expect(!/^(?:font|font-family|animation(?:-.*)?)$/.test(property), `CSS: fonts/animations are outside scope: ${property}`);
        }
        rules.push({ selectors, declarations });
      }
      cursor = closing + 1;
    }
  }
  parse(0, clean.length);
  expect(rules.length > 0, 'CSS: no scoped rules found');
  return rules;
}

async function htmlFiles(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await htmlFiles(path));
    else if (entry.isFile() && /\.html?$/i.test(entry.name)) found.push(path);
  }
  return found.sort();
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 1 || args.length > 2) {
    errors.push('Usage: node scripts/check-care-refinements.mjs <project-root> [baseline-dir]');
    checks.arguments = false;
    return;
  }
  const project = resolve(args[0]);
  const docs = join(project, 'docs');
  const baselineDir = args[1] ? resolve(args[1]) : null;
  const pages = {};
  let css;
  await check('inputs', async () => {
    for (const [page, path] of Object.entries(PAGES)) pages[page] = normalize(await readFile(join(docs, path), 'utf8'));
    css = normalize(await readFile(join(docs, 'care-refinements.css'), 'utf8'));
  });
  if (!checks.inputs) return;
  const home = pages.home;
  const program = pages['wellness-program'];
  const combined = pages['float-therapy-infrared-sauna'];

  await check('stylesheetLoading', () => {
    for (const page of ['home', 'wellness-program', 'float-therapy-infrared-sauna']) stylesheetChecks(pages[page], page);
    for (const [page, html] of [['home', home], ['wellness-program', program]]) {
      const main = one(html, 'main', 'care-refinements', `${page} isolated main`);
      expect(Boolean(main), `${page}: main must carry the care-refinements scope`);
    }
  });

  await check('homeServiceDiscovery', () => {
    const hero = one(home, 'section', 'hero-home', 'Home hero');
    const discovery = one(home, 'section', 'care-service-discovery', 'Home service discovery');
    const proof = one(home, 'section', 'proof-strip', 'Home proof strip');
    const cards = elements(home, 'article', 'care-service-card');
    counts.homeServiceCards = cards.length;
    expect(cards.length === 3, `Home: expected three care-service-card articles, found ${cards.length}`);
    if (hero && discovery && proof) {
      expect(hero.end <= discovery.start && quietGap(home.slice(hero.end, discovery.start)), 'Home: service discovery must immediately follow the hero');
      expect(discovery.end <= proof.start && quietGap(home.slice(discovery.end, proof.start)), 'Home: service discovery must precede the proof strip without another section');
      expect(cards.every(card => card.start > discovery.start && card.end < discovery.end), 'Home: every service card must be inside service discovery');
    }
    const names = ['Massage', 'Float Therapy', 'Infrared Sauna'];
    const hrefs = [['services/', 'wellness-massage/'], ['float-therapy/'], ['infrared-sauna/']];
    cards.forEach((card, index) => {
      const label = `Home ${names[index] || index + 1} card`;
      const heading = one(card.markup, 'h3', null, `${label} heading`);
      if (heading) expect(text(heading.inner) === names[index], `${label}: incorrect service order or name`);
      const links = anchors(card.markup);
      expect(links.length === 1 && (hrefs[index] || []).includes(links[0]?.href), `${label}: expected exactly one link to that service`);
      decorativeSvg(card, label);
    });
  });

  await check('homeOffersAndRecurringCare', () => {
    const hero = one(home, 'section', 'hero-home', 'Home offer hero');
    if (hero) {
      const offer = one(hero.markup, 'p', 'hero-offer', 'Home first-visit offer');
      const standard = one(hero.markup, 'p', 'care-offer-standard', 'Home standard-rate note');
      if (offer) {
        const copy = text(offer.inner);
        expect(/first\s+visit/i.test(copy) && sixty.test(copy) && /\$115\b/.test(copy) && /member\s+rate/i.test(copy), 'Home: first visit must offer a 60-minute massage at the $115 member rate');
      }
      if (standard) expect(sixty.test(text(standard.inner)) && /standard/i.test(text(standard.inner)) && /\$145\b/.test(text(standard.inner)), 'Home: separate standard 60-minute $145 note missing');
      const actions = one(hero.markup, 'div', 'hero-actions', 'Home hero actions');
      if (actions) {
        const links = anchors(actions.markup);
        expect(links.length === 2 && links[0]?.href === BOOKING && links[1]?.href === GIFT, 'Home: preserve primary booking and gift-certificate hero links in order');
        expect(/Book a Massage/i.test(links[0]?.label || '') && /Buy a Gift Certificate/i.test(links[1]?.label || ''), 'Home: hero action labels changed');
      }
      const reviews = one(hero.markup, 'div', 'hero-review-proof', 'Home numeric review proof');
      if (reviews) expect(['4.7 on Google', '419 reviews', '5.0 on Mindbody', '7,160 reviews'].every(value => text(reviews.inner).includes(value)), 'Home: approved numeric review proof missing or changed');
    }
    const recurring = one(home, 'section', 'section-membership-callout', 'Home recurring-care callout');
    if (recurring) {
      expect(/recurring\s+appointments|regular\s+care/i.test(text(recurring.inner)), 'Home: recurring-care explanation missing');
      const actions = one(recurring.markup, 'div', 'care-recurring-actions', 'Home recurring-care actions');
      if (actions) expect(hasLink(actions.markup, PHONE) && hasLink(actions.markup, 'wellness-program/'), 'Home: recurring care needs phone and Wellness Program links');
    }
  });

  await check('programMemberships', () => {
    const cards = elements(program, 'article', 'care-membership-card');
    counts.programMembershipCards = cards.length;
    expect(cards.length === 2, `Program: expected two care-membership-card articles, found ${cards.length}`);
    const massage = cards.find(card => hasClass(card.opening, 'care-membership-card--massage'));
    const float = cards.find(card => hasClass(card.opening, 'care-membership-card--float'));
    expect(Boolean(massage) && Boolean(float), 'Program: separate Massage and Float Membership cards required');
    if (massage) {
      const heading = one(massage.markup, 'h3', null, 'Massage Membership heading');
      if (heading) expect(text(heading.inner) === 'Massage Membership', 'Program: Massage Membership heading changed');
      const copy = text(massage.inner);
      expect(/\$115\b/.test(copy) && monthly.test(copy) && oneMassage.test(copy), 'Program: Massage Membership must be $115/month with one 60-minute massage');
      expect(hasLink(massage.markup, PHONE), 'Program: Massage Membership needs an inquiry phone link');
    }
    if (float) {
      const heading = one(float.markup, 'h3', null, 'Float Membership heading');
      if (heading) expect(text(heading.inner) === 'Float Membership', 'Program: Float Membership heading changed');
      expect(hasLink(float.markup, PHONE) && /\b(?:call|ask|talk|inquir)/i.test(text(float.inner)), 'Program: Float Membership must remain a separate inquiry');
      const copy = text(float.inner);
      expect(!/[$€£]\s*\d|\b(?:USD|dollars?)\s*\d|\d\s*dollars?\b/i.test(copy), 'Program: Float Membership must not invent a dollar amount');
      expect(!/roll[ -]?over|carry[ -]?over|unused[ -]session/i.test(copy), 'Program: Float Membership must not invent rollover terms');
      // Telephone labels are not quantities. Inspect the remaining visible copy.
      const withoutPhone = text(float.inner.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, link => attribute(link.match(/^<a\b[^>]*>/i)?.[0] || '', 'href') === PHONE ? '' : link));
      expect(!/\d|\b(?:unlimited|unrestricted|complimentary|free)\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b(?:\s+\S+){0,3}\s+(?:floats?|sessions?|visits?|minutes?)\b/i.test(withoutPhone), 'Program: Float Membership must not invent session quantities, duration, or free inclusions');
      for (const tag of ['p', 'li', 'strong', 'small']) {
        for (const item of elements(float.markup, tag)) {
          const sentence = text(item.inner);
          const inclusion = /\b(?:includes?|included|inclusions?|provides?|receive|comes with|entitles?|per month|each month)\b/i.test(sentence);
          const inquiry = /\b(?:ask|call|confirm|discuss|which|what|whether|details|find out|learn)\b|\?/i.test(sentence);
          expect(!inclusion || inquiry, `Program: unsupported Float Membership inclusion claim: ${sentence}`);
        }
      }
    }
    const comparison = one(program, 'div', 'care-rate-comparison', 'Program rate comparison');
    if (comparison) {
      const standard = one(comparison.markup, 'div', 'care-rate--standard', 'Program standard rate');
      const member = one(comparison.markup, 'div', 'care-rate--member', 'Program member rate');
      if (standard) expect(/standard/i.test(text(standard.inner)) && sixty.test(text(standard.inner)) && /\$145\b/.test(text(standard.inner)), 'Program: standard 60-minute $145 comparison missing');
      if (member) expect(/\$115\b/.test(text(member.inner)) && monthly.test(text(member.inner)) && oneMassage.test(text(member.inner)), 'Program: $115/month, one 60-minute member comparison missing');
    }
    const description = programDescriptions(program, 'Program');
    if (description) expect(/\$115\b/.test(description) && monthly.test(description) && oneMassage.test(description) && /float membership/i.test(description) && /call|ask|inquir/i.test(description), 'Program: description must accurately explain Massage Membership and the unpriced Float inquiry');
  });

  await check('programRecurringCare', () => {
    const section = one(program, 'section', 'section-plan', 'Program recurring-care section');
    if (!section) return;
    const steps = one(section.markup, 'ol', 'care-recurring-steps', 'Program ordered recurring-care steps');
    if (steps) {
      const items = elements(steps.markup, 'li');
      counts.recurringCareSteps = items.length;
      expect(items.length === 3, `Program: expected three ordered recurring-care steps, found ${items.length}`);
      const topics = [/therapist/i, /rhythm|schedule|day|time/i, /changes|adjust|discuss/i];
      items.forEach((item, index) => expect(topics[index]?.test(text(item.inner)), `Program: recurring-care step ${index + 1} is missing its ordered topic`));
    }
    for (const href of ['../meet-the-massage-therapists/', PHONE, '../first-visit/']) expect(hasLink(section.markup, href), `Program: recurring-care link missing: ${href}`);
    const copy = text(section.inner);
    expect(/separate|separately|does not automatically/i.test(copy) && /availab|not guaranteed/i.test(copy), 'Program: distinguish membership from recurring scheduling and avoid an appointment guarantee');
  });

  await check('providerPlacement', async () => {
    const files = await htmlFiles(docs);
    // The 404 utility document is scanned for leakage, not counted as a page.
    counts.sitePages = files.filter(file => /(?:^|[\\/])index\.html$/i.test(file)).length;
    counts.htmlFilesScanned = files.length;
    expect(counts.sitePages === 18, `Site: expected 18 index.html content pages, found ${counts.sitePages}`);
    let occurrences = 0;
    for (const file of files) {
      const html = normalize(await readFile(file, 'utf8'));
      const count = html.split(PROVIDER).length - 1;
      occurrences += count;
      if (resolve(file) !== resolve(join(docs, 'index.html'))) {
        expect(count === 0 && !/app\.locbox\.com\/website_plugins\//i.test(html), `Provider must be homepage-only: ${relative(docs, file)}`);
        expect(!html.includes('gift-provider.css') && !html.includes('gift-provider.js'), `Provider adapter must be homepage-only: ${relative(docs, file)}`);
      }
    }
    counts.providerOccurrences = occurrences;
    expect(occurrences === 1, `Provider URL must appear exactly once across the site, found ${occurrences}`);
    const scripts = elements(home, 'script').filter(item => attribute(item.opening, 'src') === PROVIDER);
    expect(scripts.length === 1, `Home: expected one script using the exact provider URL, found ${scripts.length}`);
    expect((home.match(/app\.locbox\.com\/website_plugins\//gi) || []).length === 1, 'Home: unexpected additional provider plugin URL');
    if (scripts.length === 1) {
      const footer = one(home, 'footer', null, 'Home footer before provider');
      const bodyEnd = home.lastIndexOf('</body>');
      expect(footer && scripts[0].start > footer.end && bodyEnd > scripts[0].end, 'Home: provider script must be near the bottom, after the footer and before </body>');
      expect(!scripts[0].inner.trim(), 'Home: provider script must not contain inline code');
      const tail = home.slice(scripts[0].end, bodyEnd).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      expect(quietGap(tail), 'Home: provider script must follow all page content');
    }
  });

  await check('providerUsabilityAdapter', async () => {
    expect(home.includes('gift-provider.css?v=20261218-call-refinements'), 'Home: missing responsive provider stylesheet');
    expect(home.includes('gift-provider.js?v=20261218-call-refinements'), 'Home: missing provider keyboard adapter');
    const css = normalize(await readFile(join(docs, 'gift-provider.css'), 'utf8'));
    const js = normalize(await readFile(join(docs, 'gift-provider.js'), 'utf8'));
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0, ruleCount = 0;
    for (const character of clean) {
      if (character === '{') depth++;
      if (character === '}') depth--;
      expect(depth >= 0, 'Provider CSS closes before opening');
    }
    expect(depth === 0, 'Provider CSS braces must balance');
    for (const match of clean.matchAll(/([^{}]+)\{/g)) {
      const header = match[1].trim();
      if (header.startsWith('@')) {
        expect(header.startsWith('@media'), 'Provider CSS only permits @media');
        continue;
      }
      ruleCount++;
      for (const selector of splitTopLevel(header, ',')) expect(selector.startsWith('body .lb-0c2ea0f2217c0069d1a1a39afc5f0f8cc810c0a8 '), `Provider CSS must stay account-scoped: ${selector}`);
    }
    expect(ruleCount > 0, 'Provider CSS must have scoped rules');
    expect(css.includes('100vw - 32px') && css.includes('100dvh - 48px'), 'Provider modal must fit viewport width and height');
    expect(css.includes('focus-visible') && css.includes('min-height: 44px'), 'Provider controls need visible focus and touch targets');
    expect(js.includes("document.querySelector('main.care-refinements')") && js.includes('lb-0c2ea0f2217c0069d1a1a39afc5f0f8cc810c0a8'), 'Provider adapter must guard the homepage and exact account');
    for (const required of ["'dialog'", "'Close offers'", "'Escape'", "'Tab'", 'previousFocus', 'MutationObserver']) expect(js.includes(required), `Provider adapter missing ${required}`);
    expect(!/\b(?:fetch|XMLHttpRequest|eval)\s*\(/.test(js), 'Local provider adapter must not introduce network calls or evaluation');
  });

  await check('homepageProviderCsp', async () => {
    const headers = normalize(await readFile(join(docs, '_headers'), 'utf8'));
    const routes = [];
    const policies = [];
    let route = null;
    for (const [index, raw] of headers.split('\n').entries()) {
      if (!raw.trim() || raw.trimStart().startsWith('#')) continue;
      if (!/^\s/.test(raw)) {
        route = raw.trim();
        routes.push(route);
        expect(route === '/', `_headers: policy must be rooted only at /, not ${route}`);
        continue;
      }
      const header = raw.trim().match(/^([^:]+):\s*(.+)$/);
      expect(Boolean(header) && route !== null, `_headers: malformed or unrooted header on line ${index + 1}`);
      if (header && /^Content-Security-Policy$/i.test(header[1])) policies.push({ route, value: header[2] });
    }
    expect(routes.length === 1 && routes[0] === '/', '_headers: exactly one homepage / route is required; no global /* or other-page policy');
    expect(policies.length === 1 && policies[0]?.route === '/', '_headers: one enforced homepage Content-Security-Policy is required');
    if (policies.length !== 1) return;
    const directives = new Map();
    for (const part of policies[0].value.split(';').map(value => value.trim()).filter(Boolean)) {
      const [name, ...sources] = part.split(/\s+/);
      expect(!directives.has(name.toLowerCase()), `_headers: duplicate CSP directive ${name}`);
      directives.set(name.toLowerCase(), sources);
    }
    // The original provider uses jQuery 1.11 globalEval while inserting its
    // markup. This homepage-only exception does not allow pixel network hosts.
    const permitted = {
      'script-src': ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://app.locbox.com', 'https://ajax.googleapis.com'],
      'img-src': ["'self'", 'data:', 'https://cdn.hownd.com', 'https://hownd-campaignimages.s3.us-west-2.amazonaws.com', 'https://app.locbox.com'],
      'connect-src': ["'self'", 'https://app.locbox.com'],
    };
    for (const [name, required] of Object.entries(permitted)) {
      const sources = directives.get(name) || [];
      expect(directives.has(name), `_headers: explicit ${name} is required to contain the legacy pixel`);
      for (const source of required) expect(sources.includes(source), `_headers: ${name} must allow ${source}`);
      for (const source of sources) expect(required.includes(source), `_headers: ${name} must not broaden access with ${source}`);
    }
    for (const [name, sources] of directives) {
      expect(!sources.some(source => /facebook|fbcdn|fbsbx|facebook\.net|^\*$|^(?:https?|wss?):$/i.test(source)), `_headers: ${name} must not allow Facebook or a broad network source`);
      // More specific directives override script-src; they cannot reopen pixel access.
      if (/^script-src-(?:elem|attr)$/.test(name)) expect(sources.every(source => permitted['script-src'].includes(source) || source === "'none'"), `_headers: ${name} broadens script access`);
    }
    counts.homepageCspPolicies = policies.length;
  });

  await check('combinedWellnessRefinements', () => {
    expect(combined.includes('<main id="main" class="wellness-design">'), 'Combined: isolated main class must remain exactly wellness-design');
    const headline = one(combined, 'h1', null, 'Combined approved H1');
    if (headline) expect(headline.markup === '<h1>Relax, Restore &amp;<br>Reconnect With Yourself</h1>', 'Combined: approved H1 changed');
    const hero = one(combined, 'section', 'wellness-destination-hero', 'Combined hero');
    if (hero) {
      const actions = one(hero.markup, 'div', 'hero-actions', 'Combined hero buttons');
      const guidance = one(hero.markup, 'p', 'booking-guidance', 'Combined hero booking guidance');
      const reviews = one(hero.markup, 'div', 'wellness-review-links', 'Combined hero review links');
      const tank = one(hero.markup, 'figure', 'wellness-hero-tank', 'Combined hero tank');
      const details = one(hero.markup, 'div', 'wellness-hero-details', 'Combined location details');
      if (actions && guidance && reviews && tank && details) {
        expect(actions.end <= guidance.start && guidance.end <= tank.start, 'Combined: booking guidance must follow buttons and precede the tank');
        expect(actions.end <= reviews.start && reviews.end <= tank.start, 'Combined: review links must follow buttons and precede the tank');
        expect(details.start >= tank.end, 'Combined: location hero-details must remain after the tank');
        expect(/Serving Arlington|Smokey Point|Marysville/i.test(text(details.inner)), 'Combined: hero-details must retain the location note');
        expect(!/booking-guidance|wellness-review-links/.test(details.inner), 'Combined: booking guidance/reviews must move out of post-tank location details');
        const links = anchors(reviews.markup);
        expect(links.length === 2 && links.some(link => link.href?.startsWith('https://www.google.com/maps/')) && links.some(link => link.href === BOOKING), 'Combined: preserve Google and Mindbody review links');
      }
    }
    const choices = elements(combined, 'article', 'wellness-choice');
    counts.wellnessChoices = choices.length;
    expect(choices.length === 2, `Combined: expected two service choices, found ${choices.length}`);
    choices.forEach((choice, index) => {
      const heading = one(choice.markup, 'h3', null, `Combined choice ${index + 1} heading`);
      if (heading) expect(text(heading.inner) === ['Float Therapy', 'Infrared Sauna'][index], 'Combined: service choice order/name changed');
      decorativeSvg(choice, `Combined choice ${index + 1}`);
      expect(!/<span\b[^>]*>\s*0[12]\s*<\/span>/i.test(choice.markup), 'Combined: replace numbered choice marks with decorative icons');
    });
  });

  await check('faqAndFirstFloatStructure', () => {
    counts.faqs = {};
    for (const [page, count] of [['float-therapy-infrared-sauna', 15], ['float-therapy', 8], ['infrared-sauna', 7]]) {
      const actual = elements(pages[page], 'details').length;
      counts.faqs[page] = actual;
      expect(actual === count, `${page}: expected exactly ${count} FAQ details, found ${actual}`);
    }
    for (const page of ['float-therapy-infrared-sauna', 'float-therapy']) {
      const steps = one(pages[page], 'ol', 'wellness-steps', `${page} first-float steps`);
      if (steps) expect(elements(steps.markup, 'li').length === 5, `${page}: first-float guide must retain five steps`);
    }
    for (const page of ['float-therapy', 'infrared-sauna']) one(pages[page], 'div', 'service-hero-conversion', `${page} preserved hero conversion`);
  });

  let rules = [];
  await check('scopedCss', () => { rules = cssRules(css); counts.cssRules = rules.length; });
  await check('wellnessCssOverrides', () => {
    const wellness = rules.filter(rule => rule.selectors.some(selector => selector.startsWith('.wellness-design')));
    expect(wellness.length > 0, 'CSS: appended wellness-design overrides missing');
    const nav = wellness.filter(rule => rule.selectors.some(selector => /\.wellness-jump-nav(?![\w-])/.test(selector) && !/\.wellness-jump-nav(?![\w-])[\s>+~]/.test(selector)));
    const position = nav.map(rule => rule.declarations.get('position')).filter(Boolean);
    expect(position.length > 0 && /^(?:static|relative)(?:\s*!important)?$/i.test(position.at(-1)), 'CSS: wellness jump navigation needs an explicit nonsticky position override');
    expect(!position.some(value => /\b(?:sticky|fixed)\b/i.test(value)), 'CSS: refinement stylesheet must not reintroduce sticky/fixed jump navigation');
    expect(wellness.some(rule => rule.selectors.some(selector => /\.wellness-jump-(?:nav|inner)(?![\w-])/.test(selector) && /(?:\s|>)a(?=[\s.:[>+~]|$)/.test(selector)) && rule.declarations.has('border-radius')), 'CSS: jump-navigation links need pill styling');
    expect(wellness.some(rule => rule.selectors.some(selector => /\.booking-guidance(?![\w-])|\.wellness-hero-(?:guidance|support)(?![\w-])/.test(selector))), 'CSS: compact hero booking-guidance treatment missing');
    expect(wellness.some(rule => rule.selectors.some(selector => /\.wellness-review-links(?![\w-])|\.wellness-hero-(?:guidance|support)(?![\w-])/.test(selector))), 'CSS: compact hero review-proof treatment missing');
    expect(wellness.some(rule => rule.selectors.some(selector => /\.wellness-choice-(?:mark|icon)(?![\w-])/.test(selector))), 'CSS: decorative service-choice icon treatment missing');
  });

  if (baselineDir) {
    const baseline = {};
    await check('baselineInputs', async () => {
      for (const page of Object.keys(PAGES)) baseline[page] = normalize(await readFile(join(baselineDir, `${page}.html`), 'utf8'));
    });
    if (!checks.baselineInputs) return;
    await check('baselineChromeHeadAndImages', () => {
      for (const [page, html] of Object.entries(pages)) {
        const previous = baseline[page];
        for (const tag of ['h1', 'header', 'footer']) sameSingle(html, previous, tag, null, `${page} ${tag}`);
        const images = source => [...source.matchAll(/<img\b[^>]*>/gi)].map(match => match[0]);
        expect(images(previous).length > 0, `${page}: baseline image matches missing`);
        expect(JSON.stringify(images(html)) === JSON.stringify(images(previous)), `${page}: existing image markup or order changed`);
        const nowHead = preservationHead(html, page === 'wellness-program', `${page} current`);
        const oldHead = preservationHead(previous, page === 'wellness-program', `${page} baseline`);
        if (nowHead !== null && oldHead !== null) expect(nowHead === oldHead, `${page}: head changed beyond stylesheet links${page === 'wellness-program' ? ' and the program description' : ''}`);
        const jsonScripts = source => elements(source, 'script').filter(item => attribute(item.opening, 'type') === 'application/ld+json').map(item => item.markup);
        let nowJson = jsonScripts(html);
        let oldJson = jsonScripts(previous);
        expect(nowJson.length > 0 && oldJson.length > 0, `${page}: current/baseline JSON-LD match missing`);
        if (page === 'wellness-program') {
          nowJson = nowJson.map(value => maskWebPageDescription(value, 'Program current JSON-LD'));
          oldJson = oldJson.map(value => maskWebPageDescription(value, 'Program baseline JSON-LD'));
        }
        expect(JSON.stringify(nowJson) === JSON.stringify(oldJson), `${page}: JSON-LD changed beyond the permitted program WebPage description`);
      }
      const oldDescription = programDescriptions(baseline['wellness-program'], 'Program baseline');
      const newDescription = programDescriptions(program, 'Program current');
      if (oldDescription && newDescription) expect(oldDescription !== newDescription, 'Program: all four descriptions must be consistently updated from the baseline');
    });
    await check('baselineFaqsAndFirstFloatSteps', () => {
      for (const [page, count] of [['float-therapy-infrared-sauna', 15], ['float-therapy', 8], ['infrared-sauna', 7]]) sameList(pages[page], baseline[page], 'details', count, `${page} FAQs`);
      for (const page of ['float-therapy-infrared-sauna', 'float-therapy']) sameSingle(pages[page], baseline[page], 'ol', 'wellness-steps', `${page} first-float steps`);
    });
    await check('baselineHeroActionsAndConversions', () => {
      sameSingle(home, baseline.home, 'div', 'hero-actions', 'Homepage hero actions');
      sameSingle(home, baseline.home, 'div', 'hero-review-proof', 'Homepage numeric review proof');
      for (const page of ['float-therapy', 'infrared-sauna']) sameSingle(pages[page], baseline[page], 'div', 'service-hero-conversion', `${page} hero conversion`);
      // The combined conversion may move guidance, but existing link markup stays.
      const nowHero = one(combined, 'section', 'wellness-destination-hero', 'Combined current hero links');
      const oldHero = one(baseline['float-therapy-infrared-sauna'], 'section', 'wellness-destination-hero', 'Combined baseline hero links');
      if (nowHero && oldHero) {
        for (const className of ['hero-actions', 'wellness-review-links']) sameSingle(nowHero.markup, oldHero.markup, 'div', className, `Combined ${className}`);
        sameSingle(nowHero.markup, oldHero.markup, 'p', 'booking-guidance', 'Combined booking guidance');
        sameSingle(nowHero.markup, oldHero.markup, 'p', 'hero-note', 'Combined location note');
      }
    });
  }
}

try { await main(); }
catch (error) { errors.push(`Unexpected checker error: ${error.message}`); }
console.log(JSON.stringify({ careRefinementsChecks: errors.length === 0, baselineRequested: Boolean(process.argv[3]), checks, counts, errors }, null, 2));
if (errors.length) process.exitCode = 1;
