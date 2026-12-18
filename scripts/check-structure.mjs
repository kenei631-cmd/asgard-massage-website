import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const root=join(process.argv[2],'docs');
const {routes}=JSON.parse(await readFile(join(root,'manus-routes.json'),'utf8'));
const errors=[];
const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
for(const route of routes){
 const file=join(root,route.path,'index.html');
 const html=await readFile(file,'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 if(new Set(ids).size!==ids.length)errors.push(route.path+': duplicate id');
 for(const m of html.matchAll(/href="#([^"]+)"/g)) if(!ids.includes(m[1]))errors.push(route.path+': broken anchor '+m[1]);
 if((html.match(/<h1[\s>]/g)||[]).length!==1)errors.push(route.path+': H1 count');
 const stack=[];
 const clean=html.replace(/<!--[^]*?-->/g,'').replace(/<script\b[^]*?<\/script>/g,'');
 for(const match of clean.matchAll(/<(\/?)([a-z][a-z0-9-]*)(\s[^>]*|)>/gi)){
   const [,closing,tagRaw,attrs]=match,tag=tagRaw.toLowerCase();
   if(voids.has(tag)||/\/$/.test(attrs))continue;
   if(closing){const previous=stack.pop();if(previous!==tag)errors.push(route.path+': tag mismatch '+previous+' / '+tag);}
   else stack.push(tag);
 }
 if(stack.length)errors.push(route.path+': unclosed tags '+stack.join(','));
}
console.log(JSON.stringify({pages:routes.length,structuralErrors:errors,valid:!errors.length},null,2));
if(errors.length)process.exit(1);
