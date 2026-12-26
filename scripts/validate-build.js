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
}
const robots=fs.readFileSync('robots.txt','utf8');
for(const b of ['Googlebot','Google-Extended','Bingbot','GPTBot','OAI-SearchBot'])if(!robots.includes('User-agent: '+b))fail('robots missing '+b);
const home=fs.readFileSync('index.html','utf8');
for(const p of ['ADHD Mom Reset System: 30-Day Planner','ADHD Mom Survival Manual','Complete ADHD Mom Reset Bundle'])if(!home.includes(p))fail('Homepage missing '+p);
if(failed)process.exit(1);
console.log('PASS: '+TOOLS.length+' tool pages, '+PAGES.length+' product/info pages, '+unique.length+' unique posts, sitemap and crawler rules.');
