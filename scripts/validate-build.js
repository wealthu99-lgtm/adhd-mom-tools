const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');
const { TOOLS, PAGES } = require('./tools-content.js');
let failed = false;
const fail = message => { console.error('FAIL: ' + message); failed = true; };
const exists = file => fs.existsSync(file);
const postDir = 'blog/posts';
const postFiles = fs.readdirSync(postDir).filter(name => name.endsWith('.md') && !/ \(\d+\)\.md$/i.test(name));
const posts = postFiles.map(file => {
  const parsed = matter(fs.readFileSync(path.join(postDir, file), 'utf8'));
  const slug = parsed.data.slug || file.replace(/\.md$/, '');
  const body = parsed.content || '';
  const words = (body.match(/[\p{L}\p{N}’'-]+/gu) || []).length;
  return { slug, file, data: parsed.data, words };
});
const slugs = posts.map(post => post.slug);
if (new Set(slugs).size !== slugs.length) fail('Duplicate canonical blog slugs');
for (const post of posts) {
  if (post.words < 650) fail(post.file + ' is too short (' + post.words + ' words; minimum 650)');
  if (!post.data.title || !post.data.description || !post.data.short_answer) fail(post.file + ' is missing title, description or short_answer');
  if (!post.data.category || !Array.isArray(post.data.keywords) || !post.data.keywords.length) fail(post.file + ' is missing topic category or keyword metadata');
  if (!post.data.updated) fail(post.file + ' is missing updated date metadata');
  if (!Array.isArray(post.data.related) || post.data.related.length < 2) fail(post.file + ' needs at least two topical related links');
}
for (const tool of TOOLS) if (!exists(tool.slug + '/index.html')) fail('Missing tool page ' + tool.slug);
for (const page of PAGES) if (!exists(page.slug + '/index.html')) fail('Missing information/product page ' + page.slug);
for (const post of posts) {
  const file = 'blog/' + post.slug + '/index.html';
  if (!exists(file)) { fail('Missing generated article ' + post.slug); continue; }
  const html = fs.readFileSync(file, 'utf8');
  const canonical = 'https://adhdmomtools.netlify.app/blog/' + post.slug + '/';
  if (!html.includes('<link rel="canonical" href="' + canonical + '">')) fail(post.slug + ' has missing or incorrect canonical URL');
  if (!html.includes('name="robots" content="index, follow')) fail(post.slug + ' is not indexable');
  if (!html.includes('"@type":"Article"') && !html.includes('"@type": "Article"')) fail(post.slug + ' is missing Article structured data');
  if (!html.includes('"datePublished":"' + String(post.data.date).slice(0,10) + '"') && !html.includes('"datePublished": "' + String(post.data.date).slice(0,10) + '"')) fail(post.slug + ' schema is missing datePublished');
  if (!html.includes('itemprop="articleBody"')) fail(post.slug + ' is missing semantic article body');
  const h1 = (html.match(/<h1(?:\s|>)/gi) || []).length;
  if (h1 !== 1) fail(post.slug + ' should contain exactly one H1 (found ' + h1 + ')');
}
if (!exists('sitemap.xml')) fail('Missing sitemap.xml');
else {
  const xml = fs.readFileSync('sitemap.xml', 'utf8');
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
  const expected = TOOLS.length + PAGES.length + posts.length + 2;
  if (urls.length !== expected) fail('Sitemap should contain ' + expected + ' unique canonical URLs; found ' + urls.length);
  if (new Set(urls).size !== urls.length) fail('Sitemap contains duplicate URLs');
  for (const post of posts) {
    const url = 'https://adhdmomtools.netlify.app/blog/' + post.slug + '/';
    if (!urls.includes(url)) fail('Sitemap missing article ' + post.slug);
    if (!xml.includes('<loc>' + url + '</loc>\n    <lastmod>2026-12-27</lastmod>')) fail('Sitemap is missing the article update date for ' + post.slug);
  }
  for (const tool of TOOLS) if (!urls.includes('https://adhdmomtools.netlify.app/' + tool.slug + '/')) fail('Sitemap missing tool ' + tool.slug);
  for (const page of PAGES) if (!urls.includes('https://adhdmomtools.netlify.app/' + page.slug + '/')) fail('Sitemap missing page ' + page.slug);
}
for (const file of ['feed.xml', 'llms.txt']) if (!exists(file)) fail('Missing discovery file ' + file);
if (exists('feed.xml')) {
  const feed = fs.readFileSync('feed.xml', 'utf8');
  if (!feed.includes('<feed xmlns="http://www.w3.org/2005/Atom">')) fail('Atom feed root is missing');
  const entries = (feed.match(/<entry>/g) || []).length;
  if (entries !== posts.length) fail('Atom feed entry count does not match article count');
}
if (exists('llms.txt')) {
  const llms = fs.readFileSync('llms.txt', 'utf8');
  for (const post of posts) if (!llms.includes('/blog/' + post.slug + '/')) fail('llms.txt missing article ' + post.slug);
  for (const tool of TOOLS) if (!llms.includes('/' + tool.slug + '/')) fail('llms.txt missing tool ' + tool.slug);
}
const robots = fs.readFileSync('robots.txt', 'utf8');
const botNames = ['Googlebot','Google-Extended','Bingbot','GPTBot','OAI-SearchBot','ChatGPT-User','ClaudeBot','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User','CCBot'];
for (const bot of botNames) if (!robots.includes('User-agent: ' + bot)) fail('robots.txt is missing ' + bot);
if (!robots.includes('Disallow: /admin/')) fail('robots.txt must block /admin/');
const policyLines = robots.split('Sitemap:')[0].split('\n').map(line => line.trim()).filter(Boolean);
const firstRule = policyLines.findIndex(line => /^(?:Allow|Disallow):/i.test(line));
if (firstRule < 0 || policyLines.slice(firstRule).some(line => /^User-agent:/i.test(line))) fail('robots user-agent declarations must share a single rule group');
if (!robots.includes('Sitemap: https://adhdmomtools.netlify.app/sitemap.xml')) fail('robots.txt must reference the canonical sitemap');
const home = fs.readFileSync('index.html', 'utf8');
for (const title of ['ADHD Mom Reset System: 30-Day Planner','ADHD Mom Survival Manual','Complete ADHD Mom Reset Bundle']) if (!home.includes(title)) fail('Homepage missing ' + title);
if (!home.includes('application/atom+xml')) fail('Homepage is missing its Atom feed discovery link');
const htmlFiles = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(file.replace(/\\/g, '/'));
  }
}
walk('.');
const origin = 'https://adhdmomtools.netlify.app';
const htmlCache = new Map(htmlFiles.map(file => ['/' + file.replace(/^\.\//, ''), fs.readFileSync(file, 'utf8')]));
for (const file of htmlFiles) {
  if (file.endsWith('/_template.html')) continue;
  const html = fs.readFileSync(file, 'utf8');
  const refs = [...html.matchAll(/\b(?:href|src|poster)=["']([^"']+)["']/gi)].map(match => match[1]);
  for (const raw of refs) {
    if (!raw || /^(?:#|mailto:|tel:|sms:|javascript:|data:|blob:)/i.test(raw)) continue;
    let url;
    try { url = new URL(raw.replace(/&amp;/g, '&'), origin + '/' + file.replace(/^\.\//, '')); }
    catch (error) { fail('Invalid URL in ' + file + ': ' + raw); continue; }
    if (url.origin !== origin) continue;
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); }
    catch (error) { fail('Invalid encoded path in ' + file + ': ' + raw); continue; }
    let target = pathname;
    if (target.endsWith('/')) target += 'index.html';
    if (target === '/') target = '/index.html';
    if (!exists('.' + target)) { fail('Broken same-site reference in ' + file + ': ' + raw + ' -> ' + target); continue; }
    if (url.hash && /\.html?$/.test(target)) {
      const dest = htmlCache.get(target);
      if (dest) {
        let id = ''; try { id = decodeURIComponent(url.hash.slice(1)); } catch (error) {}
        const found = dest.includes('id="' + id + '"') || dest.includes("id='" + id + "'") || dest.includes('name="' + id + '"') || dest.includes("name='" + id + "'");
        if (id && !found) fail('Missing anchor #' + id + ' referenced by ' + file + ': ' + raw);
      }
    }
  }
}
if (failed) process.exit(1);
console.log('PASS: ' + TOOLS.length + ' tools, ' + PAGES.length + ' info/product pages, ' + posts.length + ' expanded canonical articles, sitemap, feed, llms.txt, crawler rules, schema and internal links.');
