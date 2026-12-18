import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const project=process.argv[2];
if(!project)throw new Error('Usage: node scripts/check-wellness-design.mjs <project-root> [baseline-html]');
const html=(await readFile(join(project,'docs','float-therapy-infrared-sauna','index.html'),'utf8')).replaceAll('\r\n','\n');
const css=await readFile(join(project,'docs','wellness-destination.css'),'utf8');
const errors=[];
const assert=(condition,message)=>{if(!condition)errors.push(message);};
assert(html.includes('<main id="main" class="wellness-design">'),'Missing isolated main design scope');
assert(html.includes('../wellness-destination.css?v=20261218-wellness-design'),'Missing versioned design stylesheet');
assert((html.match(/<h1[\s>]/g)||[]).length===1,'Incorrect H1 count');
assert(html.includes('<h1>Relax, Restore &amp;<br>Reconnect With Yourself</h1>'),'Changed approved headline');
assert((html.match(/<details[\s>]/g)||[]).length===15,'Incorrect full FAQ count');
const jump=html.match(/<nav class="wellness-jump-nav"[^]*?<\/nav>/)?.[0]||'';
for(const id of ['float-experience','sauna-experience','first-visit','wellness-faqs']){
 assert(jump.includes(`href="#${id}"`),'Missing jump link '+id);
 assert(html.includes(`id="${id}"`),'Missing jump target '+id);
}
assert((jump.match(/<a /g)||[]).length===4,'Jump navigation must have four direct links');
assert((html.match(/class="section wellness-overview(?: wellness-overview--warm)?"/g)||[]).length===2,'Expected two merged service overviews');
assert((html.match(/class="wellness-highlights"/g)||[]).length===2,'Expected highlights for both services');
assert(!html.includes('class="section section-light wellness-education"'),'Duplicate education section remains');
const steps=html.match(/<ol class="wellness-steps">[^]*?<\/ol>/)?.[0]||'';
assert((steps.match(/<li>/g)||[]).length===5,'Five-step first-float guide changed');
const hero=html.match(/<section class="wellness-destination-hero">[^]*?<\/section>/)?.[0]||'';
assert(hero.indexOf('wellness-hero-tank')>hero.indexOf('hero-actions'),'Hero photo must follow booking actions in DOM');
assert(hero.indexOf('wellness-hero-details')>hero.indexOf('wellness-hero-tank'),'Location details must follow authentic photo');
assert(hero.indexOf('booking-guidance')>hero.indexOf('hero-actions')&&hero.indexOf('booking-guidance')<hero.indexOf('wellness-hero-tank'),'Booking guidance must follow actions before the photo');
assert(hero.indexOf('wellness-review-links')>hero.indexOf('booking-guidance')&&hero.indexOf('wellness-review-links')<hero.indexOf('wellness-hero-tank'),'Review links must follow guidance before the photo');
assert((html.match(/src="[^\"]*asgard-float-therapy-optimized.webp"/g)||[]).length===1,'Tank photo should appear once');
assert(hero.includes('width="457" height="342"'),'Tank dimensions changed');
assert(html.includes('wellness-visit-photo'),'Reception missing from first-visit context');
assert(html.includes('wellness-combination-plus'),'Combined graphic lacks unordered plus');
assert(!html.includes('wellness-combination-tile"><span aria-hidden="true">01'),'Combined graphic suggests sequence');
const clean=css.replace(/\/\*[^]*?\*\//g,'');
let depth=0;
for(const char of clean){if(char==='{')depth++;if(char==='}')depth--;assert(depth>=0,'CSS closes before open');}
assert(depth===0,'CSS braces are unbalanced');
const selectorList=header=>{
 const parts=[];let nested=0,start=0,quote=null;
 for(let i=0;i<header.length;i++){
  const c=header[i];
  if(quote){if(c===quote&&header[i-1]!=='\\')quote=null;continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='('||c==='[')nested++;
  if(c===')'||c===']')nested--;
  if(c===','&&nested===0){parts.push(header.slice(start,i));start=i+1;}
 }
 parts.push(header.slice(start));return parts;
};
for(const match of clean.matchAll(/([^{}]+)\{/g)){
 const header=match[1].trim();
 if(header.startsWith('@')){assert(header.startsWith('@media'),'Unexpected global CSS directive');continue;}
 for(const selector of selectorList(header))assert(selector.trim().startsWith('.wellness-design'),'Unscoped CSS selector: '+selector.trim());
}
assert(!/\b(?:site-header|site-nav|footer-brand|site-footer)\b/.test(clean),'Design stylesheet changes shared header/footer');
assert(/457(?:px)?/.test(clean),'Natural-size tank cap missing');
assert(/focus-visible/.test(clean),'Keyboard focus treatment missing');
if(process.argv[3]){
 const previous=(await readFile(process.argv[3],'utf8')).replaceAll('\r\n','\n');
 for(const pattern of [/<header\b[^]*?<\/header>/,/<footer\b[^]*?<\/footer>/,/<script type="application\/ld\+json">[^]*?<\/script>/])assert(html.match(pattern)?.[0]===previous.match(pattern)?.[0],'Shared chrome or JSON-LD changed');
 const details=s=>[...s.matchAll(/<details\b[^]*?<\/details>/g)].map(m=>m[0]).join('\n');
 assert(details(html)===details(previous),'Original FAQ text changed');
 const head=s=>s.match(/<head>[^]*?<\/head>/)?.[0].replace(/\s*<link rel="stylesheet"[^>]+>/g,'');
 assert(head(html)===head(previous),'SEO head changed beyond stylesheet links');
 assert(steps===previous.match(/<ol class="wellness-steps">[^]*?<\/ol>/)?.[0],'Original first-float steps changed');
}
console.log(JSON.stringify({designChecks:!errors.length,faqCount:15,sectionJumpLinks:4,isolatedStyles:true,errors},null,2));
if(errors.length)process.exit(1);
