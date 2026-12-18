import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const project = process.argv[2];
if (!project) throw new Error('Usage: node add-asgard-services-mega-menu.mjs <project-root>');
const docs = join(project, 'docs');
const cacheVersion = '20261218-wellness-expansion';
const bookingUrl = 'https://clients.mindbodyonline.com/classic/ws?studioid=146663&amp;stype=-9';

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await htmlFiles(path));
    else if (entry.isFile() && entry.name === 'index.html') files.push(path);
  }
  return files;
}

function link(prefix, path, label, description) {
  return `<a href="${prefix}${path}"><span>${label}</span><small>${description}</small></a>`;
}

function nav(prefix, homeHref, route) {
  const isService = new Set(['services', 'wellness-massage', 'deep-tissue-massage', 'sports-massage', 'prenatal-massage', 'swedish-massage', 'float-therapy', 'infrared-sauna', 'float-therapy-infrared-sauna', 'medical-massage']).has(route);
  const current = (match) => route === match ? ' aria-current="page"' : '';
  const serviceCurrent = isService ? ' aria-current="page"' : '';
  const massageLinks = [
    ['wellness-massage/', 'Wellness Massage', 'Flexible care guided by your goals.'],
    ['swedish-massage/', 'Swedish Massage', 'A familiar approach, made personal.'],
    ['deep-tissue-massage/', 'Deep Tissue Massage', 'Focused care for particular areas.'],
    ['sports-massage/', 'Sports Massage', 'Care shaped around the way you move.'],
    ['prenatal-massage/', 'Prenatal Massage', 'Start with a supportive conversation.'],
    ['medical-massage/', 'Medical Massage', 'Call first for qualifying care.']
  ].map(([path, label, description]) => link(prefix, path, label, description)).join('');
  const wellnessLinks = [
    ['float-therapy-infrared-sauna/', 'Float &amp; Sauna', 'Two ways to relax. Start here.'],
    ['float-therapy/', 'Float Therapy', 'Explore buoyancy and stillness.'],
    ['infrared-sauna/', 'Infrared Sauna', 'Plan a warmer pause.']
  ].map(([path, label, description]) => link(prefix, path, label, description)).join('');

  return `<nav class="site-nav" id="site-navigation" aria-label="Primary navigation" data-navigation>
        <a href="${homeHref}"${current('')}>Home</a>
        <div class="nav-services">
          <a href="${prefix}services/"${serviceCurrent}>Services</a>
          <div class="mega-menu" role="group" aria-label="Browse massage and wellness services">
            <div class="mega-menu-heading">
              <p class="mega-menu-kicker">Explore services</p>
              <a class="mega-menu-overview" href="${prefix}services/">View all services <span aria-hidden="true">→</span></a>
            </div>
            <div class="mega-menu-groups">
              <div class="mega-menu-group"><p>Massage care</p>${massageLinks}</div>
              <div class="mega-menu-group"><p>Wellness options</p>${wellnessLinks}</div>
            </div>
          </div>
        </div>
        <a href="${prefix}wellness-program/"${current('wellness-program')}>Membership</a><a href="${prefix}meet-the-massage-therapists/"${current('meet-the-massage-therapists')}>Therapists</a><a href="${prefix}about/"${current('about')}>About</a><a href="${prefix}contact/"${current('contact')}>Contact</a>
        <a class="button button-small button-primary" href="${bookingUrl}" target="_blank" rel="noopener">Book a Massage<span aria-hidden="true">↗</span></a>
      </nav>`;
}

const files = await htmlFiles(docs);
for (const file of files) {
  const relativePath = relative(docs, file).split(sep).join('/');
  const route = relativePath === 'index.html' ? '' : relativePath.replace('/index.html', '');
  const prefix = route ? '../' : '';
  const homeHref = route ? '../' : './';
  const source = await readFile(file, 'utf8');
  if (!/<nav class="site-nav" id="site-navigation" aria-label="Primary navigation" data-navigation>[\s\S]*?<\/nav>/.test(source)) {
    throw new Error(`Primary navigation block not found for ${relativePath}`);
  }
  const replacement = nav(prefix, homeHref, route);
  const updated = source
    .replace(/<nav class="site-nav" id="site-navigation" aria-label="Primary navigation" data-navigation>[\s\S]*?<\/nav>/, replacement)
    .replace(/site\.css\?v=[^"'\s>]+/g, `site.css?v=${cacheVersion}`);
  if (updated !== source) await writeFile(file, updated, 'utf8');
}

console.log(JSON.stringify({ updatedPages: files.length, cacheVersion }, null, 2));
