const fs=require('fs');
const matter=require('gray-matter');
const {TOOLS,PAGES}=require('./tools-content.js');
let failed=false;
const fail=m=>{console.error('FAIL: '+m);failed=true;};
const exists=p=>fs.existsSync(p);
const dir='blog/posts';
const slugs=fs.readdirSync(dir).filter(n=>n.endsWith('.md')&&!/ \(\d+\)\.md$/i.test(n)).map(n=>{const p=matter(fs.readFileSync(dir+'/'+n,'utf8'));return p.data.slug||n.replace(/\.md$/,'');});
const unique=[...new Set(slugs)];
for(const t of TOOLS)if(!exists(t.slug+'/index.html'))fail('Missing tool '+t.slug);
for(const p of PAGES)if(!exists(p.slug+'/index.html'))fail('Missing page '+p.slug);
for(const s of unique)if(!exists('blog/'+s+'/index.html'))fail('Missing article '+s);
if(!exists('sitemap.xml'))fail('Missing sitemap');
else{
 const xml=fs.readFileSync('sitemap.xml','utf8');
 const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
 if(urls.length<TOOLS.length+PAGES.length+unique.length+2)fail('Sitemap URL count is too low');
 if(new Set(urls).size!==urls.length)fail('Duplicate sitemap URLs');
 for(const p of PAGES)if(!urls.includes('https://adhdmomtools.netlify.app/'+p.slug+'/'))fail('Sitemap missing '+p.slug);
 for(const t of TOOLS)if(!urls.includes('https://adhdmomtools.netlify.app/'+t.slug+'/'))fail('Sitemap missing tool '+t.slug);
 for(const s of unique)if(!urls.includes('https://adhdmomtools.netlify.app/blog/'+s+'/'))fail('Sitemap missing article '+s);
}

// Validate generated pages for broken same-site links and referenced assets.
const htmlFiles=[];
function walk(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(entry.name==='node_modules'||entry.name==='.git')continue;
    const p=require('path').join(dir,entry.name);
    if(entry.isDirectory())walk(p);
    else if(entry.isFile()&&entry.name.endsWith('.html'))htmlFiles.push(p.replace(/\\/g,'/'));
  }
}
walk('.');
const siteOrigin='https://adhdmomtools.netlify.app';
const htmlCache=new Map();
for(const file of htmlFiles)htmlCache.set('/'+file.replace(/^\.\//,''),fs.readFileSync(file,'utf8'));
for(const file of htmlFiles){
  // The markdown renderer template is intentionally full of unresolved placeholders.
  if(file.endsWith('/_template.html'))continue;
  const html=htmlCache.get('/'+file.replace(/^\.\//,''));
  const refs=[...html.matchAll(/\b(?:href|src|poster)=["']([^"']+)["']/gi)].map(m=>m[1]);
  for(const raw of refs){
    if(!raw||/^(?:#|mailto:|tel:|sms:|javascript:|data:|blob:)/i.test(raw))continue;
    let url;
    try{url=new URL(raw.replace(/&amp;/g,'&'),siteOrigin+'/'+file.replace(/^\.\//,''));}
    catch(e){fail('Invalid URL in '+file+': '+raw);continue;}
    if(url.origin!==siteOrigin)continue;
    let pathname;
    try{pathname=decodeURIComponent(url.pathname);}catch(e){fail('Invalid encoded path in '+file+': '+raw);continue;}
    let target=pathname;
    if(target.endsWith('/'))target+='index.html';
    if(target==='/')target='/index.html';
    if(!exists('.'+target)){
      fail('Broken same-site reference in '+file+': '+raw+' -> '+target);
      continue;
    }
    if(url.hash&&/\.html?$/.test(target)){
      const dest=htmlCache.get(target);
      if(dest){
        let id='';
        try{id=decodeURIComponent(url.hash.slice(1));}catch(e){}
        const anchorFound=dest.includes('id="'+id+'"')||dest.includes("id='"+id+"'")||dest.includes('name="'+id+'"')||dest.includes("name='"+id+"'");
        if(id&&!anchorFound)fail('Missing anchor #'+id+' referenced by '+file+': '+raw);
      }
    }
  }
}

const robots=fs.readFileSync('robots.txt','utf8');
for(const b of ['Googlebot','Google-Extended','Bingbot','GPTBot','OAI-SearchBot','ClaudeBot','PerplexityBot','CCBot'])if(!robots.includes('User-agent: '+b))fail('robots missing '+b);
if(!robots.includes('Disallow: /admin/'))fail('robots must block /admin/ for all listed crawlers');
const policyLines=robots.split('Sitemap:')[0].split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean);
const firstRule=policyLines.findIndex(x=>/^(?:Allow|Disallow):/i.test(x));
if(firstRule<0||policyLines.slice(firstRule).some(x=>/^User-agent:/i.test(x)))fail('robots user-agent declarations must share one rule group so /admin/ remains blocked');
const home=fs.readFileSync('index.html','utf8');
for(const p of ['ADHD Mom Reset System: 30-Day Planner','ADHD Mom Survival Manual','Complete ADHD Mom Reset Bundle'])if(!home.includes(p))fail('Homepage missing '+p);
if(failed)process.exit(1);
console.log('PASS: '+TOOLS.length+' tool pages, '+PAGES.length+' product/info pages, '+unique.length+' unique posts, sitemap and crawler rules.');
