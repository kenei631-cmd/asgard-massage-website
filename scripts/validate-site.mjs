import { access, readdir, readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';

const project = process.argv[2];
if (!project) throw new Error('Usage: node validate-asgard-deploy.mjs <project-root>');
const root = join(project, 'docs');
const origin = 'https://asgardmassage.com';
const businessId = `${origin}/#business`;
const routes = [
  { path: '/', file: 'index.html', type: 'WebPage' },
  { path: '/services/', file: 'services/index.html', type: 'CollectionPage' },
  { path: '/wellness-massage/', file: 'wellness-massage/index.html', type: 'WebPage' },
  { path: '/deep-tissue-massage/', file: 'deep-tissue-massage/index.html', type: 'WebPage' },
  { path: '/sports-massage/', file: 'sports-massage/index.html', type: 'WebPage' },
  { path: '/prenatal-massage/', file: 'prenatal-massage/index.html', type: 'WebPage' },
  { path: '/swedish-massage/', file: 'swedish-massage/index.html', type: 'WebPage' },
  { path: '/float-therapy-infrared-sauna/', file: 'float-therapy-infrared-sauna/index.html', type: 'CollectionPage' },
  { path: '/float-therapy/', file: 'float-therapy/index.html', type: 'WebPage' },
  { path: '/infrared-sauna/', file: 'infrared-sauna/index.html', type: 'WebPage' },
  { path: '/medical-massage/', file: 'medical-massage/index.html', type: 'WebPage' },
  { path: '/wellness-program/', file: 'wellness-program/index.html', type: 'WebPage' },
  { path: '/meet-the-massage-therapists/', file: 'meet-the-massage-therapists/index.html', type: 'CollectionPage' },
  { path: '/about/', file: 'about/index.html', type: 'AboutPage' },
  { path: '/first-visit/', file: 'first-visit/index.html', type: 'WebPage' },
  { path: '/reviews/', file: 'reviews/index.html', type: 'CollectionPage' },
  { path: '/gift-certificates/', file: 'gift-certificates/index.html', type: 'WebPage' },
  { path: '/contact/', file: 'contact/index.html', type: 'ContactPage' }
];
const errors = [];
const serviceRoutes = new Set(['/wellness-massage/', '/deep-tissue-massage/', '/sports-massage/', '/prenatal-massage/', '/swedish-massage/', '/medical-massage/', '/float-therapy/', '/infrared-sauna/']);
const exists = async (file) => { try { await access(file); return true; } catch { return false; } };
const isLocal = (url) => !/^(?:https?:|mailto:|tel:|#|javascript:|data:)/i.test(url) && !url.startsWith('//');
const normalizedRoot = normalize(root);

for (const file of ['netlify.toml', 'README.md', 'plan.md', 'TODO.md']) if (!await exists(join(project, file))) errors.push(`Missing root project file: ${file}`);
for (const file of ['404.html', '_redirects', 'site.css', 'site.js', 'favicon.svg', 'robots.txt', 'sitemap.xml', 'manus-routes.json', 'assets/asgard-massage-logo-transparent.png', 'assets/asgard-massage-logo-reverse.png']) if (!await exists(join(root, file))) errors.push(`Missing public file: docs/${file}`);
for (const route of routes) if (!await exists(join(root, route.file))) errors.push(`Missing canonical route file: docs/${route.file}`);
for (const oldHtml of ['services.html', 'wellness-massage.html', 'medical-massage.html', 'membership.html', 'therapists.html', 'about.html', 'first-visit.html', 'reviews.html', 'gift-certificates.html', 'contact.html']) if (await exists(join(root, oldHtml))) errors.push(`Obsolete duplicate static page remains: docs/${oldHtml}`);
for (const legacy of ['index.html', 'site.css', 'site.js', 'styles.css', 'script.js', 'assets']) if (await exists(join(project, legacy))) errors.push(`Unexpected obsolete public item at repository root: ${legacy}`);

const titleSet = new Set();
for (const route of routes) {
  const pagePath = join(root, route.file);
  if (!await exists(pagePath)) continue;
  const html = await readFile(pagePath, 'utf8');
  if (!html.trimStart().toLowerCase().startsWith('<!doctype html>')) errors.push(`${route.file}: missing doctype`);
  if (!/<html\s+lang="en"/i.test(html)) errors.push(`${route.file}: missing lang=en`);
  if (!/<meta\s+name="description"/i.test(html)) errors.push(`${route.file}: missing meta description`);
  if (!/<main\s+id="main"/i.test(html)) errors.push(`${route.file}: missing main landmark`);
  if (!/<h1[\s>]/i.test(html)) errors.push(`${route.file}: missing h1`);
  const title = (html.match(/<title>([^<]+)<\/title>/i) || [])[1];
  if (!title) errors.push(`${route.file}: missing title`);
  else if (titleSet.has(title)) errors.push(`${route.file}: duplicate title`);
  else titleSet.add(title);
  if (/\u00e2|\u26f5/i.test(html)) errors.push(`${route.file}: mojibake or decorative sailboat emoji is present`);
  if (/styles\.css|script\.js/.test(html)) errors.push(`${route.file}: obsolete prototype reference`);
  if (/href="[^"#]*\.html(?:[#?][^"]*)?"/i.test(html)) errors.push(`${route.file}: internal .html link remains`);
  const canonical = `${origin}${route.path}`;
  if (!html.includes(`<link rel="canonical" href="${canonical}">`)) errors.push(`${route.file}: missing or incorrect canonical ${canonical}`);
  if (!html.includes(`<meta property="og:url" content="${canonical}">`)) errors.push(`${route.file}: missing or incorrect og:url`);
  for (const field of ['og:title', 'og:description', 'og:image', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) if (!new RegExp(`<meta (?:property|name)="${field}"`, 'i').test(html)) errors.push(`${route.file}: missing ${field}`);
  if (!html.includes(`"@type": "${route.type}"`)) errors.push(`${route.file}: missing ${route.type} page schema`);
  if (!html.includes(`"@id": "${canonical}#webpage"`)) errors.push(`${route.file}: missing page schema @id`);
  if (!new RegExp(`"about"\\s*:\\s*\\{\\s*"@id"\\s*:\\s*"${origin}/#business"`).test(html)) errors.push(`${route.file}: page schema does not reference the shared business`);
  if (serviceRoutes.has(route.path) && (!html.includes('"@type": "Service"') || !html.includes(`"@id": "${canonical}#service"`))) errors.push(`${route.file}: missing Service schema`);
  if (/(?:asgard-back-massage|schedule-massage-asgard)/i.test(html)) errors.push(`${route.file}: legacy CTA image remains`);
  if (html.includes('asgard-massage-logo-reverse.png')) errors.push(`${route.file}: obsolete low-detail reverse footer logo remains`);
  if (/\blive site\b|source site|current published roster|final production launch|future production launch/i.test(html)) errors.push(`${route.file}: public copy retains staging or launch-reference language`);
  if (!html.includes('class="mega-menu-heading"') || html.includes('class="mega-menu-intro"')) errors.push(`${route.file}: navigation does not use the compact Services menu markup`);
  const links = [...html.matchAll(/(?:src|href)="([^"]+)"/gi)].map((match) => match[1]);
  const pageDir = join(root, route.path === '/' ? '' : route.path.slice(1));
  for (const reference of links) {
    const clean = reference.replace(/[?#].*$/, '');
    if (!clean || !isLocal(clean)) continue;
    const resolved = normalize(join(pageDir, clean));
    if (!resolved.startsWith(normalizedRoot) || !await exists(resolved)) errors.push(`${route.file}: broken local reference ${reference}`);
  }
  if ([...html.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/gi)].length) errors.push(`${route.file}: image without alt attribute`);
}

const localServiceMetadata = {
  '/wellness-massage/': { title: 'Wellness Massage for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Wellness Massage for Arlington, Marysville, Smokey Point, and Stanwood, WA. Share your goals, comfort, and preferred pacing with Asgard Massage.' },
  '/swedish-massage/': { title: 'Swedish Massage for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Swedish Massage for Arlington, Marysville, Smokey Point, and Stanwood, WA. Choose a customized session around your comfort, pacing, and pressure preferences.' },
  '/deep-tissue-massage/': { title: 'Deep Tissue Massage for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Deep Tissue Massage for Arlington, Marysville, Smokey Point, and Stanwood, WA. Discuss focused areas, pressure preferences, and the right next step.' },
  '/sports-massage/': { title: 'Sports Massage for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Sports Massage for Arlington, Marysville, Smokey Point, and Stanwood, WA. Share your activity, timing, and preferences before you book.' },
  '/prenatal-massage/': { title: 'Prenatal Massage for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Prenatal Massage for Arlington, Marysville, Smokey Point, and Stanwood, WA. Call Asgard Massage to discuss your preferred appointment and next step.' },
  '/medical-massage/': { title: 'Medical Massage Information for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Medical Massage information for Arlington, Marysville, Smokey Point, and Stanwood, WA. Call before booking to discuss qualifying care and next steps.' },
  '/float-therapy/': { title: 'Float Therapy for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Float Therapy for Arlington, Marysville, Smokey Point, and Stanwood, WA. View current availability in Mindbody or call Asgard Massage with booking questions.' },
  '/infrared-sauna/': { title: 'Infrared Sauna for Arlington, Marysville, Smokey Point, Stanwood WA', description: 'Infrared Sauna availability for Arlington, Marysville, Smokey Point, and Stanwood, WA. Check the current Mindbody schedule or call for session details.' }
};
const localAreaNames = ['Arlington, Washington', 'Marysville, Washington', 'Smokey Point, Washington', 'Stanwood, Washington'];
for (const [path, expected] of Object.entries(localServiceMetadata)) {
  const route = routes.find((entry) => entry.path === path);
  const html = await readFile(join(root, route.file), 'utf8');
  if (!html.includes(`<title>${expected.title}</title>`)) errors.push(`${route.file}: missing exact local service title`);
  if (!html.includes(`<meta name="description" content="${expected.description}">`)) errors.push(`${route.file}: missing exact local service meta description`);
  if (!html.includes(`<meta property="og:title" content="${expected.title}">`) || !html.includes(`<meta name="twitter:title" content="${expected.title}">`)) errors.push(`${route.file}: social titles do not match local service title`);
  if (!html.includes(`<meta property="og:description" content="${expected.description}">`) || !html.includes(`<meta name="twitter:description" content="${expected.description}">`)) errors.push(`${route.file}: social descriptions do not match local service description`);
  if (!new RegExp(`"mainEntity"\\s*:\\s*\\{\\s*"@id"\\s*:\\s*"${origin}${path}#service"`).test(html)) errors.push(`${route.file}: WebPage schema missing Service mainEntity`);
  if (!/"areaServed"\s*:\s*\[/.test(html)) errors.push(`${route.file}: Service schema missing areaServed`);
  for (const area of localAreaNames) if (!html.includes(`"name": "${area}"`)) errors.push(`${route.file}: Service areaServed missing ${area}`);
}

const notFound = await readFile(join(root, '404.html'), 'utf8');
if (!/<meta name="robots" content="noindex, nofollow">/i.test(notFound)) errors.push('404.html must include noindex, nofollow');
if (/<link rel="canonical"/i.test(notFound)) errors.push('404.html must not claim a canonical content URL');

const routeData = JSON.parse(await readFile(join(root, 'manus-routes.json'), 'utf8'));
const manifestRoutes = routeData.routes?.map((route) => route.path) || [];
const expectedRoutes = routes.map((route) => route.path);
for (const route of expectedRoutes) if (!manifestRoutes.includes(route)) errors.push(`Route manifest missing ${route}`);
if (manifestRoutes.length !== expectedRoutes.length) errors.push('Route manifest count does not match canonical page count');
if (manifestRoutes.some((route) => route !== '/' && (!route.endsWith('/') || route.includes('.html')))) errors.push('Route manifest contains a noncanonical non-trailing-slash path');

const rootFiles = await readdir(root);
if (rootFiles.some((file) => /\.md$/i.test(file))) errors.push('docs contains a Markdown document that should not be public');
const robots = await readFile(join(root, 'robots.txt'), 'utf8');
if (!/^User-agent: \*\r?\nDisallow: \/\r?\n?$/i.test(robots)) errors.push('docs/robots.txt must block staging crawl before domain cutover');
const sitemap = await readFile(join(root, 'sitemap.xml'), 'utf8');
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((match) => match[1]);
if (locations.length !== expectedRoutes.length) errors.push('Sitemap URL count does not match canonical page count');
for (const route of expectedRoutes) if (!locations.includes(`${origin}${route}`)) errors.push(`Sitemap missing canonical ${origin}${route}`);
if (locations.some((url) => url.includes('.html') || (!url.endsWith('/') && url !== origin))) errors.push('Sitemap contains a noncanonical non-trailing-slash URL');

const redirects = await readFile(join(root, '_redirects'), 'utf8');
const temporaryHtmlRoutes = {
  '/float-therapy-infrared-sauna/': 'float-therapy-infrared-sauna.html',
  '/services/': 'services.html', '/wellness-massage/': 'wellness-massage.html', '/deep-tissue-massage/': 'deep-tissue-massage.html', '/sports-massage/': 'sports-massage.html', '/prenatal-massage/': 'prenatal-massage.html', '/swedish-massage/': 'swedish-massage.html', '/float-therapy/': 'float-therapy.html', '/infrared-sauna/': 'infrared-sauna.html', '/medical-massage/': 'medical-massage.html', '/wellness-program/': 'membership.html', '/meet-the-massage-therapists/': 'therapists.html', '/about/': 'about.html', '/first-visit/': 'first-visit.html', '/reviews/': 'reviews.html', '/gift-certificates/': 'gift-certificates.html', '/contact/': 'contact.html'
};
for (const route of routes.filter((route) => route.path !== '/')) {
  const legacy = temporaryHtmlRoutes[route.path];
  if (!legacy || !redirects.includes(`/${legacy}  ${route.path}  301!`)) errors.push(`Missing temporary .html redirect for ${legacy ?? route.path}`);
}
for (const legacy of ['/schedule-an-appointment/', '/team/', '/steffen-emard/', '/meet-the-massage-therapists/tom/', '/meet-the-massage-therapists/lori-sykas/']) if (!redirects.includes(legacy)) errors.push(`Missing legacy redirect ${legacy}`);
if (/\n\/services\/?\s+\/services\//.test(redirects)) errors.push('Redirects must not attempt trailing-slash normalization');

const netlify = await readFile(join(project, 'netlify.toml'), 'utf8');
if (!/publish = "docs"/.test(netlify)) errors.push('netlify.toml must publish docs');
if (/immutable|max-age=31536000/.test(netlify)) errors.push('netlify.toml must not use immutable year-long caches on named assets');
const home = await readFile(join(root, 'index.html'), 'utf8');
for (const required of ['asgard-massage-logo-transparent.png', 'clients.mindbodyonline.com', 'app.locbox.com', 'HealthAndBeautyBusiness', businessId, 'WebSite']) if (!home.includes(required)) errors.push(`Homepage missing ${required}`);
if ((home.match(/asgard-massage-logo-transparent\.png/g) || []).length < 2) errors.push('Homepage must use the transparent master logo in both its header and footer');
if (home.includes('aggregateRating')) errors.push('Unsupported aggregate review markup found');
for (const required of ['asgard-wellness-session.jpg', 'asgard-reception-optimized.webp', 'asgard-founders.webp']) if (!home.includes(required)) errors.push(`Homepage missing proprietary image-rotation asset: ${required}`);
if ((home.match(/asgard-wellness-session\.jpg/g) || []).length !== 1) errors.push('Homepage must use the wellness-session image only once');
if (home.includes('membership-photo--regular-care') || home.includes('assets/massage-service.jpg') || home.includes('asgard-founders.jpg')) errors.push('Homepage retains a superseded or repeated image in the Membership or team section');
if (!home.includes('<h2 class="body-carrying-heading">Your body has been<br>carrying a lot.</h2>')) errors.push('Homepage decision headline must retain its intentional two-line phrase');

const services = await readFile(join(root, 'services/index.html'), 'utf8');
for (const required of ['wellness-options-grid', 'wellness-option-card', 'wellness-option-photo', '../assets/asgard-float-therapy-optimized.webp', 'href="../float-therapy/"', 'href="../infrared-sauna/"']) if (!services.includes(required)) errors.push(`Services hub missing equal wellness-card requirement: ${required}`);
if (services.includes('float-feature')) errors.push('Services hub retains the superseded one-sided Float feature');
const wellnessProgram = await readFile(join(root, 'wellness-program/index.html'), 'utf8');
for (const required of ['plan-photo--membership', '../assets/asgard-reception-optimized.webp', 'alt="Reception area at Asgard Massage"']) if (!wellnessProgram.includes(required)) errors.push(`Wellness Program missing complete studio-panel requirement: ${required}`);
if (wellnessProgram.includes('../assets/massage-hero.jpg')) errors.push('Wellness Program retains the partial wide massage image in its membership panel');
const about = await readFile(join(root, 'about/index.html'), 'utf8');
for (const required of ['asgard-founders.webp', 'https://asgardmassage.com/assets/asgard-founders.webp', 'Steffen and his wife outdoors by a river']) if (!about.includes(required)) errors.push(`About page missing optimized founders-photo replacement: ${required}`);
if (about.includes('asgard-founders.jpg')) errors.push('About page retains the superseded founders JPG');
const therapists = await readFile(join(root, 'meet-the-massage-therapists/index.html'), 'utf8');
for (const required of ['therapist-profile--steffen', '../assets/steffen-emard.webp', 'width="960" height="1200"', 'alt="Steffen Emard, licensed massage therapist and Asgard Massage founder"', 'Founder and owner', 'Published license: MA60319956', 'His approach blends deep tissue and relaxation massage']) if (!therapists.includes(required)) errors.push(`Team page missing Steffen headshot-profile requirement: ${required}`);
if (therapists.includes('therapist-profile-text"><p class="therapist-role">Founder and owner')) errors.push('Team page retains Steffen’s superseded text-only profile card');
for (const required of ['therapist-profile--lori', '../assets/lori-lynn-sykas.webp', 'alt="Lori Lynn Sykas, licensed massage therapist"', 'Medical and therapeutic massage', 'Lori brings more than two decades of experience', 'Published license: MA16175']) if (!therapists.includes(required)) errors.push(`Team page missing Lori Lynn headshot-profile requirement: ${required}`);
if (therapists.includes('lori-sykas.jpg')) errors.push('Team page retains Lori Lynn’s superseded image');
for (const required of ['therapist-profile--emily', '../assets/emily-farmer.webp', 'width="1178" height="1200"', 'alt="Emily Farmer, licensed massage therapist"', 'https://asgardmassage.com/assets/emily-farmer-social.webp', '<meta name="twitter:image:alt" content="Emily Farmer, licensed massage therapist">', 'Pain-relief focused care', 'Emily is a Stillwater’s Massage graduate', 'Published license: 60716375']) if (!therapists.includes(required)) errors.push(`Team page missing Emily headshot-profile requirement: ${required}`);
if (therapists.includes('emily-farmer.png')) errors.push('Team page retains Emily’s superseded image');
if (therapists.includes('published profile')) errors.push('Team page retains published-profile framing in its featured therapist biographies');
const serviceHeroPages = {
  'wellness-massage': ['service-hero', 'service-hero-conversion', 'First Visit:</span> <strong>1 Hour Massage for $115', '>Book a Massage<span', '>Buy a Gift Certificate<span'],
  'swedish-massage': ['service-hero', 'service-hero-conversion', 'First Visit:</span> <strong>1 Hour Massage for $115', '>Book a Massage<span', '>Buy a Gift Certificate<span'],
  'deep-tissue-massage': ['service-hero', 'service-hero-conversion', 'First Visit:</span> <strong>1 Hour Massage for $115', '>Book a Massage<span', '>Buy a Gift Certificate<span'],
  'sports-massage': ['service-hero', 'service-hero-conversion', 'First Visit:</span> <strong>1 Hour Massage for $115', '>Book a Massage<span', '>Buy a Gift Certificate<span'],
  'prenatal-massage': ['service-hero', 'service-hero-conversion', 'Prenatal Massage:</span> <strong>Start with a call', '>Call the Studio<span', '>Buy a Gift Certificate<span'],
  'medical-massage': ['service-hero', 'service-hero-conversion', 'Medical Massage:</span> <strong>Call before you book', '>Call about Medical Massage<span', '>View Massage Services<span'],
  'float-therapy': ['service-hero', 'service-hero-conversion', '>View Float Availability', '>Call the Studio'],
  'infrared-sauna': ['service-hero', 'service-hero-conversion', '>View Sauna Availability', '>Call the Studio']
};
const conciseServiceHeadlines = {
  'wellness-massage': 'Wellness Massage, your way.',
  'swedish-massage': 'Swedish Massage, made yours.',
  'deep-tissue-massage': 'Deep Tissue Massage, in focus.',
  'sports-massage': 'Sports Massage, in motion.',
  'prenatal-massage': 'Prenatal Massage, with care.',
  'medical-massage': 'Medical Massage, call first.',
  'float-therapy': 'Float Therapy, made simple.',
  'infrared-sauna': 'Infrared Sauna, start here.'
};
const sharedServiceHeroProof = ['hero-review-proof', '4.7 on Google', '419 reviews', '5.0 on Mindbody', '7,160 reviews', 'Serving Arlington, Smokey Point, Marysville, Stanwood, Camano Island, and nearby communities.'];
for (const [route, required] of Object.entries(serviceHeroPages)) {
  const page = await readFile(join(root, route, 'index.html'), 'utf8');
  for (const expected of [...required, ...sharedServiceHeroProof]) if (!page.includes(expected)) errors.push(`${route} missing service-hero conversion requirement: ${expected}`);
  if (!page.includes(`<h1>${conciseServiceHeadlines[route]}</h1>`)) errors.push(`${route} missing concise service-inclusive H1 tagline`);
}
for (const route of ['float-therapy', 'infrared-sauna']) {
  const page = await readFile(join(root, route, 'index.html'), 'utf8');
  if (page.includes('1 Hour Massage for $115')) errors.push(`${route} must not reuse the massage-only first-visit offer`);
  if (page.includes('inner-hero--single')) errors.push(`${route} must use a balanced visual hero rather than the empty single-column layout`);
}
const floatHero = await readFile(join(root, 'float-therapy/index.html'), 'utf8');
for (const required of ['inner-hero-photo inner-hero-photo--float', '../assets/asgard-float-therapy-optimized.webp', 'alt="Float therapy tank at Asgard Massage"', 'fetchpriority="high"']) if (!floatHero.includes(required)) errors.push(`Float Therapy missing balanced no-crop hero-photo requirement: ${required}`);
if ((floatHero.match(/<img\b[^>]*\bsrc="\.\.\/assets\/asgard-float-therapy-optimized\.webp"/g) ?? []).length !== 1) errors.push('Float Therapy must use the verified tank image once as the primary hero visual, without a repeated lower panel');
if (!floatHero.includes('inner-hero wellness-hero service-hero') || !floatHero.includes('button button-secondary" href="tel:+13606539600"')) errors.push('Float Therapy must use the shared light CTA surface with a secondary call action');
const infraredHero = await readFile(join(root, 'infrared-sauna/index.html'), 'utf8');
for (const required of ['inner-hero-art wellness-option-visual--sauna inner-hero-art--sauna', 'aria-hidden="true"']) if (!infraredHero.includes(required)) errors.push(`Infrared Sauna missing decorative ambient hero-art requirement: ${required}`);
if (!infraredHero.includes('inner-hero wellness-hero service-hero')) errors.push('Infrared Sauna must use the shared light CTA surface');
const styles = await readFile(join(root, 'site.css'), 'utf8');
if (!styles.includes('.start-heading h2.body-carrying-heading { max-width: 22ch; text-wrap: balance; }')) errors.push('Shared styles missing the scoped two-line homepage decision headline measure');
for (const required of ['.mega-menu-heading', 'left: 50%;', 'width: min(35.5rem, calc(100vw - 2.5rem));', 'max-height: calc(100vh - 6rem);', '.mega-menu-group + .mega-menu-group']) if (!styles.includes(required)) errors.push(`Shared styles missing compact safe Services-menu treatment: ${required}`);
for (const required of ['.wellness-options-grid', '.wellness-option-card', 'grid-template-columns: repeat(2, minmax(0, 1fr))', 'object-fit: contain']) if (!styles.includes(required)) errors.push(`Shared styles missing equal wellness-card requirement: ${required}`);
if (!styles.includes('.plan-photo--membership { min-height: 0; aspect-ratio: 4 / 3;')) errors.push('Shared styles missing the complete 4:3 Wellness Program visual panel');
if (!styles.includes('.footer-brand img { display: block; width: 11.75rem; max-width: 100%; height: auto; padding: .58rem .72rem; border: 1px solid rgba(214, 233, 244, .8); border-radius: .45rem; background: #fff;')) errors.push('Shared styles missing the full-color footer-logo panel treatment');
if (styles.includes('filter: brightness(0) invert(1)')) errors.push('Shared styles retain the flawed filtered-white footer-logo treatment');
if (!styles.includes('.inner-hero-photo--about { --photo-focus-desktop: center 45%; --photo-focus-mobile: center 42%; }')) errors.push('Shared styles missing the face-safe About hero focal point for the new founders photo');
if (!styles.includes('.therapist-profile--steffen > img { object-position: center top; }') || !styles.includes('.therapist-profile--steffen > div { background: var(--navy); }')) errors.push('Shared styles missing Steffen’s face-safe headshot and navy founder-panel treatment');
for (const required of ['.therapist-profile { display: flex; flex-direction: column; height: 100%; }', '.therapist-profile > div { display: flex; flex: 1 1 auto; flex-direction: column; }', '.therapist-profile .license { margin-top: auto; padding-top: 1rem; }', 'object-fit: contain; object-position: center bottom; background: var(--mist);', '@media (max-width: 760px) { .therapist-profile--steffen { grid-column: auto; }']) if (!styles.includes(required)) errors.push(`Shared styles missing responsive no-crop team-profile treatment: ${required}`);
for (const required of ['.inner-hero.service-hero .hero-offer', '.inner-hero.service-hero .hero-review-proof', '.inner-hero.service-hero .hero-note', '.inner-hero.service-hero .button-secondary', '@media (max-width: 600px) { .inner-hero.service-hero .hero-offer']) if (!styles.includes(required)) errors.push(`Shared styles missing service-hero conversion treatment: ${required}`);
if (!styles.includes('.inner-hero.service-hero h1 { max-width: 14ch; text-wrap: balance; }')) errors.push('Shared styles missing scoped three-line service headline treatment');
for (const required of ['.inner-hero-art--sauna { min-height: 26rem;', '@media (max-width: 760px) { .inner-hero-art--sauna { min-height: 18rem;']) if (!styles.includes(required)) errors.push(`Shared styles missing responsive Infrared hero-art treatment: ${required}`);
for (const required of ['.inner-hero.service-hero.wellness-hero .hero-offer', '.inner-hero.service-hero.wellness-hero .button-secondary', '.inner-hero.service-hero.wellness-hero .hero-review-proof', '.inner-hero.service-hero.wellness-hero .hero-note']) if (!styles.includes(required)) errors.push(`Shared styles missing light wellness CTA-layout treatment: ${required}`);


// Expansion-specific checks preserve all prior brand, service, and staging safeguards.
const combined = await readFile(join(root, 'float-therapy-infrared-sauna/index.html'), 'utf8');
for (const required of ['Float Therapy &amp; Infrared Sauna in Arlington, WA | Asgard Massage', 'wellness-destination-hero', 'wellness-choice-grid', 'wellness-first-visit', 'wellness-steps', 'wellness-combination', 'wellness-combination-graphic', 'wellness-faq-grid', 'View Float Availability', 'View Sauna Availability', 'Select <strong>Float Therapy</strong>', 'Studio-wide reviews', 'href="tel:+13606539600"', 'href="../wellness-program/"', 'href="../services/"', '"@type": "ItemList"', '"numberOfItems": 2']) if (!combined.includes(required)) errors.push('Combined wellness page missing ' + required);
for (const route of ['float-therapy', 'infrared-sauna']) if (!combined.includes(origin + '/' + route + '/#service')) errors.push('Combined schema missing existing Service reference: ' + route);
const faqCounts = { 'float-therapy-infrared-sauna': 15, 'float-therapy': 8, 'infrared-sauna': 7 };
for (const [route, count] of Object.entries(faqCounts)) {
  const html = await readFile(join(root, route, 'index.html'), 'utf8');
  if ((html.match(/<details(?:\s|>)/g) || []).length !== count) errors.push(route + ': FAQ count must be ' + count);
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) errors.push(route + ': must have one H1');
  if (/listed in Asgard|current online booking experience/i.test(html)) errors.push(route + ': retains thin scheduler framing');
  if (!html.includes('Mindbody') || !html.includes('Float Therapy') || !html.includes('Infrared Sauna')) errors.push(route + ': missing scheduler category guidance');
  if (html.includes('1 Hour Massage for $115')) errors.push(route + ': contains massage-only offer');
  if (!html.includes('float-therapy-infrared-sauna/')) errors.push(route + ': combined route discovery missing');
}
for (const [label, html] of [['Home', home], ['Services', services], ['Wellness Program', wellnessProgram]]) if (!html.includes('float-therapy-infrared-sauna/')) errors.push(label + ': combined destination link missing');
for (const route of routes) {
  const html = await readFile(join(root, route.file), 'utf8');
  if (!html.includes('site.css?v=20261218-wellness-expansion')) errors.push(route.file + ': inconsistent CSS cache version');
  if (!html.includes('Float &amp; Sauna</span>')) errors.push(route.file + ': missing compact menu combined entry');
  if (!html.includes('data-protected-email')) errors.push(route.file + ': missing protected email control');
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(html) || /mailto:/i.test(html)) errors.push(route.file + ': public static email exposure');
  for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(match[1]); } catch { errors.push(route.file + ': invalid JSON-LD'); } }
}
for (const required of ['.wellness-destination-inner', '.wellness-choice-grid', '.wellness-faq-grid', 'width: min(100%, 457px);', '.wellness-steps']) if (!styles.includes(required)) errors.push('Shared wellness styles missing ' + required);

console.log(JSON.stringify({ publicPages: routes.length, declaredRoutes: manifestRoutes.length, canonicalOrigin: origin, errors, valid: errors.length === 0 }, null, 2));
if (errors.length) process.exit(1);
