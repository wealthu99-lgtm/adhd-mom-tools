// Runs automatically on every Netlify deploy (npm run build).
// Generates: one page per tool, every blog post, the blog index, the home page
// header/footer/tool grid/latest posts, a 404 page and sitemap.xml.
// You should never need to edit this file. Tool wording lives in scripts/tools-content.js.

const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');
const { marked } = require('marked');
const { TOOLS, LINKS, PAGES } = require('./tools-content.js');

const ROOT = process.cwd();
const BLOG_DIR = path.join(ROOT, 'blog');
const POSTS_DIR = path.join(BLOG_DIR, 'posts');
const SITE_URL = 'https://adhdmomtools.netlify.app';
const SITE_NAME = 'ADHD Mom Tools';
const OG_IMAGE = SITE_URL + '/images/ebook-mockup.jpg';

// Old blog links used "/#timer" style anchors. Map them to the real pages.
const LEGACY = {
  '/#timer': '/adhd-focus-timer/', '/#braindump': '/adhd-brain-dump/', '/#threemusts': '/todays-3-musts/',
  '/#nextaction': '/what-should-i-do-now/', '/#timeblock': '/adhd-time-blocker/', '/#routine': '/adhd-routine-builder/'
};

function esc(str) {
  return String(str === undefined || str === null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escXml(str) {
  return String(str === undefined || str === null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;').replace(/'/g, '&apos;');
}
function countWords(markdown) {
  const plain = String(markdown || '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`{1,3}[^`]*`{1,3}/g, ' ')
    .replace(/[#>*_~|]/g, ' ');
  return (plain.match(/[\p{L}\p{N}’'-]+/gu) || []).length;
}
function jsonLd(obj) { return '<script type="application/ld+json">' + JSON.stringify(obj).replace(/</g, '\\u003c') + '</script>'; }
function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}
function fill(template, map) {
  return template.replace(/\{\{(\w+)\}\}/g, (m, k) => (map[k] !== undefined ? map[k] : m));
}
function write(rel, content) {
  const full = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}
function toolUrl(t) { return '/' + t.slug + '/'; }
function toolById(id) { return TOOLS.find(t => t.id === id); }

/* ---------- shared layout ---------- */
function headerHtml(activeKey) {
  const links = TOOLS.map(t => `<a class="nav-link" href="${toolUrl(t)}"${activeKey === t.id ? ' aria-current="page"' : ''}>${esc(t.nav)}</a>`).join('');
  return `<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="container header-inner">
    <a href="/" class="logo"><span class="logo-mark" aria-hidden="true">🌿</span><span>${SITE_NAME}</span></a>
    <button class="menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="main-nav">☰</button>
    <nav id="main-nav" class="main-nav" aria-label="Main">
      ${links}<a class="nav-link" href="/adhd-planner-for-moms/">Planner</a><a class="nav-link" href="/adhd-mom-survival-manual/">Manual</a><a class="nav-link" href="/blog/"${activeKey === 'blog' ? ' aria-current="page"' : ''}>Blog</a>
    </nav>
  </div>
</header>`;
}

function footerHtml() {
  const tools = TOOLS.map(t => `<li><a href="${toolUrl(t)}">${esc(t.name)}</a></li>`).join('');
  return `<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-brand">
        <a href="/" class="logo"><span class="logo-mark" aria-hidden="true">🌿</span><span>${SITE_NAME}</span></a>
        <p>Free, calm tools for moms with ADHD. No signup, no ads, and everything stays on your device.</p>
        <button id="install-btn" type="button" class="btn btn-secondary btn-sm hidden">📲 Install the app</button>
      </div>
      <div><h4>Free tools</h4><ul>${tools}</ul></div>
      <div><h4>Resources</h4><ul>
        <li><a href="/blog/">Blog</a></li>
        <li><a href="${LINKS.reset}" target="_blank" rel="noopener">Free 7-Day Reset</a></li>
        <li><a href="/adhd-planner-for-moms/">ADHD Planner for Moms</a></li>
        <li><a href="/adhd-mom-survival-manual/">Survival Manual</a></li>
        <li><a href="/adhd-mom-reset-bundle/">Complete Bundle</a></li>
        <li><a href="/about-adhd-mom-tools/">About ADHD Mom Tools</a></li>
        <li><a href="/editorial-policy/">Editorial Policy</a></li>
        <li><a href="/privacy/">Privacy</a></li>
      </ul></div>
    </div>
    <p class="footer-note">These tools are for support and organization only. They are not medical advice, diagnosis or treatment. If you are struggling, please talk to a doctor or therapist. In the US you can call or text 988 at any time.</p>
  </div>
</footer>`;
}

function headBlock(o) {
  const url = SITE_URL + o.path;
  return `<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<meta name="robots" content="${o.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'}">
<meta name="theme-color" content="#3f7d68">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="ADHD Tools">
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/atom+xml" title="ADHD Mom Tools Blog" href="/feed.xml">
<meta name="author" content="ADHD Mom Tools Editorial Team">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:type" content="${o.ogType || 'website'}">
<meta property="og:url" content="${url}">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:image" content="${o.image || OG_IMAGE}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.description)}">
<meta name="twitter:image" content="${o.image || OG_IMAGE}">
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">
<meta name="application-name" content="ADHD Mom Tools">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@600;700;800;900&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/style.css">
${(o.jsonLd || []).map(jsonLd).join('\n')}`;
}

function crumbLd(items) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: SITE_URL + it[1] }))
  };
}
function faqLd(faq) {
  return {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: faq.map(f => ({ '@type': 'Question', name: f[0], acceptedAnswer: { '@type': 'Answer', text: f[1] } }))
  };
}

/* ---------- tool pages ---------- */
function ctaBox(cta) {
  const btns = cta.buttons.map(b => `<a class="btn btn-${b[2]}" href="${b[1]}"${b[1].charAt(0) === '/' ? '' : ' target="_blank" rel="noopener"'}>${esc(b[0])}</a>`).join('');
  return `<div class="cta-box"><h3>${esc(cta.title)}</h3><p>${esc(cta.text)}</p><div class="btn-row">${btns}</div></div>`;
}

function renderTool(t, posts) {
  const steps = t.steps.map(s => `<li><strong>${esc(s[0])}</strong><span>${esc(s[1])}</span></li>`).join('');
  const why = t.why.map(w => `<li>${esc(w)}</li>`).join('');
  const faq = t.faq.map(f => `<details><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`).join('');
  const related = t.related.map(id => toolById(id)).filter(Boolean).map(r =>
    `<a class="related-card" href="${toolUrl(r)}"><span class="tool-icon ${r.tint}" aria-hidden="true">${r.icon}</span>${esc(r.name)}</a>`).join('');
  const guidePosts = (t.guides || []).map(slug => posts.find(p => p.slug === slug)).filter(Boolean);
  const guides = guidePosts.length
    ? `<h2>Read more</h2><ul class="guide-links">${guidePosts.map(p => `<li><a href="/blog/${p.slug}/">${esc(p.title)}</a></li>`).join('')}</ul>` : '';

  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'WebApplication', name: t.name, url: SITE_URL + toolUrl(t),
      description: t.description, applicationCategory: 'LifestyleApplication', operatingSystem: 'Any (web browser)',
      isAccessibleForFree: true, inLanguage: 'en', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL }
    },
    faqLd(t.faq),
    crumbLd([['Home', '/'], [t.name, toolUrl(t)]])
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
${headBlock({ title: t.title, description: t.description, path: toolUrl(t), jsonLd: ld })}
</head>
<body>
${headerHtml(t.id)}
<main id="main">
  <section class="tool-hero">
    <div class="container">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>${esc(t.name)}</span></nav>
      <div class="tool-icon ${t.tint}" aria-hidden="true">${t.icon}</div>
      <h1>${esc(t.h1)}</h1>
      <p class="tool-lead">${esc(t.lead)}</p>
    </div>
  </section>
  <div class="container narrow">
    ${t.app}
    <div class="prose">
      <h2>${esc(t.stepsTitle)}</h2>
      <ol class="steps">${steps}</ol>
      <h2>${esc(t.whyTitle)}</h2>
      <ul>${why}</ul>
      ${ctaBox(t.cta)}
      <h2>Frequently asked questions</h2>
      <div class="faq">${faq}</div>
      ${guides}
      <h2>More free tools</h2>
      <div class="related-grid">${related}</div>
    </div>
  </div>
</main>
${footerHtml()}
<noscript><p style="text-align:center;padding:1rem">These tools need JavaScript. Please turn it on in your browser.</p></noscript>
<script src="/js/app.js" defer></script>
</body>
</html>
`;
}


function renderInfoPage(pg) {
  const faq = pg.faq.map(f => `<details><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`).join('');
  const related = pg.related.map(id => toolById(id)).filter(Boolean).map(r =>
    `<a class="related-card" href="${toolUrl(r)}"><span class="tool-icon ${r.tint}" aria-hidden="true">${r.icon}</span>${esc(r.name)}</a>`).join('');
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebPage', name: pg.title, url: SITE_URL + '/' + pg.slug + '/', description: pg.description, isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL + '/' } },
    faqLd(pg.faq),
    crumbLd([['Home', '/'], [pg.nav, '/' + pg.slug + '/']])
  ];
  return `<!DOCTYPE html>
<html lang="en">
<head>
${headBlock({ title: pg.title, description: pg.description, path: '/' + pg.slug + '/', jsonLd: ld })}
</head>
<body>
${headerHtml('')}
<main id="main">
  <section class="tool-hero">
    <div class="container">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>${esc(pg.nav)}</span></nav>
      <div class="tool-icon ${pg.tint}" aria-hidden="true">${pg.icon}</div>
      <h1>${esc(pg.h1)}</h1>
      <p class="tool-lead">${esc(pg.lead)}</p>
    </div>
  </section>
  <div class="container narrow">
    <div class="prose">
      ${pg.body}
      <h2>Frequently asked questions</h2>
      <div class="faq">${faq}</div>
      <h2>More free tools</h2>
      <div class="related-grid">${related}</div>
    </div>
  </div>
</main>
${footerHtml()}
<script src="/js/app.js" defer></script>
</body>
</html>
`;
}

/* ---------- blog ---------- */
function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];
  const files = fs.readdirSync(POSTS_DIR).filter(f => f.endsWith('.md') && !/ \(\d+\)\.md$/i.test(f));
  const posts = files.map(file => {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
    const { data, content } = matter(raw);
    const slug = data.slug || file.replace(/\.md$/, '');
    let date = data.date;
    if (date instanceof Date) date = date.toISOString().slice(0, 10);
    return Object.assign({}, data, { slug: slug, date: String(date || '2026-01-01').slice(0, 10), body: content });
  });
  // If the same post was uploaded twice (for example "post (1).md"), keep only one copy per slug.
  const seen = {};
  const unique = posts.filter(p => {
    if (seen[p.slug]) { console.log('Skipping duplicate post file for slug:', p.slug); return false; }
    seen[p.slug] = true;
    return true;
  });
  unique.sort((a, b) => (a.date < b.date ? 1 : -1));
  return unique;
}

function postCard(p, tag) {
  const h = tag || 'h3';
  return `<a class="post-card" href="/blog/${p.slug}/"><p class="blog-meta">${formatDate(p.date)}</p><${h}>${esc(p.title)}</${h}><p>${esc(p.description)}</p></a>`;
}

function renderPost(post, template, posts) {
  const url = SITE_URL + '/blog/' + post.slug + '/';
  const faq = post.faq && post.faq.length ? post.faq : [];
  const faqHtml = faq.length
    ? `<h2>Frequently asked questions</h2><dl class="blog-faq">${faq.map(f => `<dt>${esc(f.question)}</dt><dd>${esc(f.answer)}</dd>`).join('')}</dl>` : '';
  const toolLink = LEGACY[post.tool_link] || post.tool_link;
  const cta = post.tool_label && toolLink
    ? `<div class="blog-cta"><strong>Try it yourself:</strong> our free ${esc(post.tool_label)} is built for exactly this.<br><a class="btn btn-primary" href="${esc(toolLink)}">Open the ${esc(post.tool_label)} →</a></div>` : '';
  const selectedRelated = (post.related || []).map(slug => posts.find(p => p.slug === slug)).filter(Boolean);
  const others = selectedRelated.length ? selectedRelated : posts.filter(p => p.slug !== post.slug).slice(0, 3);
  const relatedPosts = others.length ? `<h2>Related reading</h2><div class="post-list">${others.map(p => postCard(p)).join('')}</div>` : '';
  const pin = 'https://www.pinterest.com/pin/create/button/?url=' + encodeURIComponent(url) + '&media=' + encodeURIComponent(OG_IMAGE) + '&description=' + encodeURIComponent(post.title);

  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'Article', headline: post.title, description: post.description,
      image: [OG_IMAGE], datePublished: post.date, dateModified: post.updated || post.date,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url }, articleSection: post.category || 'ADHD and family life',
      keywords: post.keywords || [], wordCount: countWords(post.body), inLanguage: 'en', isAccessibleForFree: true,
      author: { '@type': 'Organization', name: 'ADHD Mom Tools Editorial Team', url: SITE_URL + '/about-adhd-mom-tools/' },
      publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL }
    },
    crumbLd([['Home', '/'], ['Blog', '/blog/'], [post.title, '/blog/' + post.slug + '/']])
  ];
  if (faq.length) ld.push(faqLd(faq.map(f => [f.question, f.answer])));

  return fill(template, {
    HEAD: headBlock({ title: (post.title.length + SITE_NAME.length + 3 <= 62 ? post.title + ' – ' + SITE_NAME : post.title), description: post.description, path: '/blog/' + post.slug + '/', ogType: 'article', jsonLd: ld }),
    HEADER: headerHtml('blog'),
    FOOTER: footerHtml(),
    TITLE: esc(post.title),
    SLUG: post.slug,
    DATE_ISO: post.date,
    DATE_DISPLAY: formatDate(post.date),
    UPDATED_META: post.updated && post.updated > post.date ? ' · Updated <time datetime="' + esc(post.updated) + '">' + formatDate(post.updated) + '</time>' : '',
    SHORT_ANSWER: esc(post.short_answer),
    TOOL_CTA_BLOCK: cta,
    FAQ_HTML_BLOCK: faqHtml,
    PIN_URL: esc(pin),
    RELATED_POSTS: relatedPosts,
    BODY_HTML: marked.parse(post.body || '')
  });
}

function renderBlogIndex(posts) {
  const title = 'ADHD Mom Blog – Practical Guides on Focus, Overwhelm & Routines';
  const desc = 'Short, practical reads on ADHD time blindness, task paralysis, brain dumps, routines and executive function for overwhelmed moms.';
  const ld = [crumbLd([['Home', '/'], ['Blog', '/blog/']])];
  return `<!DOCTYPE html>
<html lang="en">
<head>
${headBlock({ title: title, description: desc, path: '/blog/', jsonLd: ld })}
</head>
<body>
${headerHtml('blog')}
<main id="main">
  <section class="blog-hero"><div class="container narrow"><h1>The ADHD Mom Blog</h1><p>Short, practical reads on focus, overwhelm and routines.</p></div></section>
  <div class="container narrow" style="padding-top:2rem">
    <div class="post-list">${posts.map(p => postCard(p, 'h2')).join('')}</div>
  </div>
</main>
${footerHtml()}
<script src="/js/app.js" defer></script>
</body>
</html>
`;
}

/* ---------- home injection, 404, sitemap ---------- */
function toolGrid() {
  return TOOLS.map(t => `<a class="tool-card" href="${toolUrl(t)}">
  <span class="tool-icon ${t.tint}" aria-hidden="true">${t.icon}</span>
  <h3>${esc(t.name)}</h3>
  <p>${esc(t.cardText)}</p>
  <span class="card-cta">${esc(t.cardCta)}</span>
</a>`).join('\n');
}

function buildHome(posts) {
  const file = path.join(ROOT, 'index.html');
  if (!fs.existsSync(file)) return;
  let html = fs.readFileSync(file, 'utf8');
  const latest = posts.slice(0, 3).map(p => postCard(p)).join('');
  const map = { '<!--NEXT_WIDGET-->': toolById('next').app, '<!--SITE_HEADER-->': headerHtml(''), '<!--SITE_FOOTER-->': footerHtml(), '<!--TOOL_GRID-->': toolGrid(), '<!--LATEST_POSTS-->': latest };
  Object.keys(map).forEach(k => { html = html.split(k).join(map[k]); });
  fs.writeFileSync(file, html);
}

function build404() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
${headBlock({ title: 'Page not found – ' + SITE_NAME, description: 'That page could not be found. Try one of our free ADHD tools.', path: '/404.html', noindex: true })}
</head>
<body>
${headerHtml('')}
<main id="main">
  <section class="tool-hero"><div class="container">
    <h1>That page wandered off</h1>
    <p class="tool-lead">No worries, it happens. Here are the tools you were probably looking for.</p>
  </div></section>
  <div class="container" style="padding:1.5rem 1.25rem 3rem"><div class="tool-grid">${toolGrid()}</div></div>
</main>
${footerHtml()}
<script src="/js/app.js" defer></script>
</body>
</html>
`;
  write('404.html', html);
}

function buildSitemap(posts) {
  const urls = [
    { loc: SITE_URL + '/' },
    ...TOOLS.map(t => ({ loc: SITE_URL + toolUrl(t) })),
    ...PAGES.map(pg => ({ loc: SITE_URL + '/' + pg.slug + '/' })),
    { loc: SITE_URL + '/blog/', lastmod: posts[0] ? (posts[0].updated || posts[0].date) : undefined },
    ...posts.map(p => ({ loc: SITE_URL + '/blog/' + p.slug + '/', lastmod: p.updated || p.date }))
  ];
  const uniqueUrls = Array.from(new Map(urls.map(u => [u.loc, u])).values());
  const body = uniqueUrls.map(u => '  <url>\n    <loc>' + escXml(u.loc) + '</loc>\n' + (u.lastmod ? '    <lastmod>' + escXml(u.lastmod) + '</lastmod>\n' : '') + '  </url>').join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '\n</urlset>\n';
}

function buildFeed(posts) {
  const latest = posts.reduce((date, p) => { const value = p.updated || p.date; return value > date ? value : date; }, '2026-01-01');
  const entries = posts.map(p => {
    const url = SITE_URL + '/blog/' + p.slug + '/';
    const published = new Date(p.date + 'T00:00:00Z').toISOString();
    const updated = new Date((p.updated || p.date) + 'T00:00:00Z').toISOString();
    return '  <entry>\n    <id>' + escXml(url) + '</id>\n    <title>' + escXml(p.title) + '</title>\n    <link rel="alternate" href="' + escXml(url) + '"/>\n    <published>' + published + '</published>\n    <updated>' + updated + '</updated>\n    <summary type="text">' + escXml(p.short_answer || p.description) + '</summary>\n  </entry>';
  }).join('\n');
  return '<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n  <title>' + SITE_NAME + '</title>\n  <id>' + SITE_URL + '/</id>\n  <link rel="self" type="application/atom+xml" href="' + SITE_URL + '/feed.xml"/>\n  <link rel="alternate" href="' + SITE_URL + '/blog/"/>\n  <updated>' + new Date(latest + 'T00:00:00Z').toISOString() + '</updated>\n  <author><name>ADHD Mom Tools Editorial Team</name></author>\n' + entries + '\n</feed>\n';
}

function buildLlms(posts) {
  const lines = [
    '# ADHD Mom Tools', '',
    '> Free, browser-based organization and time-management tools for ADHD moms and caregivers, plus practical guides about routines, focus, planning and household mental load.',
    '', '## Main pages',
    '- [Home](' + SITE_URL + '/): Start with a quick next step and browse the free tools.',
    '- [Blog](' + SITE_URL + '/blog/): Practical guides and explainers.',
    '- [About](' + SITE_URL + '/about-adhd-mom-tools/)',
    '- [Editorial policy](' + SITE_URL + '/editorial-policy/)',
    '- [Privacy](' + SITE_URL + '/privacy/)', '', '## Free tools'
  ];
  TOOLS.forEach(t => lines.push('- [' + t.name + '](' + SITE_URL + toolUrl(t) + '): ' + t.description));
  lines.push('', '## Products and resources');
  PAGES.forEach(p => lines.push('- [' + p.nav + '](' + SITE_URL + '/' + p.slug + '/): ' + p.description));
  lines.push('', '## Articles');
  posts.forEach(p => lines.push('- [' + p.title + '](' + SITE_URL + '/blog/' + p.slug + '/): ' + p.description));
  lines.push('', '## Feeds and discovery', '- [XML sitemap](' + SITE_URL + '/sitemap.xml)', '- [Atom feed](' + SITE_URL + '/feed.xml)', '', '## Editorial and safety notes', '- Content is educational and practical, not medical advice or a diagnosis.', '- The free browser tools are intended to support planning and organization; they do not replace professional care.', '- Use the canonical page URLs above when referencing this site.');
  return lines.join('\n') + '\n';
}

function buildManifest() {
  const shortcut = (id, name) => { const t = toolById(id); return { name: name, url: toolUrl(t), icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] }; };
  return JSON.stringify({
    name: SITE_NAME, short_name: 'ADHD Tools',
    description: 'Free, calm tools for moms with ADHD: focus timer, brain dump, daily top 3 and more.',
    start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#f7f5f0', theme_color: '#3f7d68',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
    ],
    shortcuts: [shortcut('timer', 'Focus timer'), shortcut('brain', 'Brain dump'), shortcut('musts', 'Today’s 3 Musts')]
  }, null, 2);
}

// Offline support. The cache name changes on every deploy, so visitors always get fresh files.
function buildServiceWorker(posts) {
  const urls = ['/', '/blog/'].concat(TOOLS.map(toolUrl), PAGES.map(pg => '/' + pg.slug + '/'), posts.map(p => '/blog/' + p.slug + '/'), ['/css/style.css', '/js/app.js', '/manifest.webmanifest', '/icons/icon-192.png']);
  return `// Generated at build time. Do not edit.
const CACHE = 'adhd-mom-tools-${Date.now()}';
const PRECACHE = ${JSON.stringify(urls)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  const data = e.data || {};
  if (data.type === 'ADHD_TIMER_NOTICE') {
    e.waitUntil(self.registration.showNotification(data.title || 'Focus timer', {
      body: data.body || 'Your focus session is running.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'adhd-focus-running',
      renotify: false,
      silent: true,
      requireInteraction: true,
      timestamp: Date.now(),
      data: { url: '/adhd-focus-timer/' }
    }));
  } else if (data.type === 'ADHD_TIMER_NOTICE_CLEAR') {
    e.waitUntil(self.registration.getNotifications({ tag: 'adhd-focus-running' }).then(items => items.forEach(n => n.close())));
  }
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || '/adhd-focus-timer/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
    for (const client of clients) {
      if (new URL(client.url).origin !== self.location.origin) continue;
      try { if (client.navigate) await client.navigate(target); } catch (err) {}
      return client.focus();
    }
    return self.clients.openWindow(target);
  }));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/admin') === 0 || url.pathname.indexOf('/.netlify') === 0) return;
  const isImage = /\\.(png|jpe?g|gif|webp|svg|ico|woff2?)$/i.test(url.pathname);
  if (isImage) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(req, c)); }
      return res;
    })));
    return;
  }
  // Pages, CSS and JS: ask the server first so updates show on the first reload; use the saved copy only when offline.
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res && res.ok) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(req, c)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((r) => r || (req.mode === 'navigate' ? caches.match('/') : Response.error()))));
});
`;
}

function main() {
  const posts = loadPosts();
  const template = fs.readFileSync(path.join(BLOG_DIR, '_template.html'), 'utf8');

  TOOLS.forEach(t => { write(t.slug + '/index.html', renderTool(t, posts)); console.log('Built tool:', t.slug); });
  PAGES.forEach(pg => { write(pg.slug + '/index.html', renderInfoPage(pg)); console.log('Built page:', pg.slug); });
  posts.forEach(p => { write('blog/' + p.slug + '/index.html', renderPost(p, template, posts)); console.log('Built post:', p.slug); });
  write('blog/index.html', renderBlogIndex(posts));
  buildHome(posts);
  build404();
  write('sitemap.xml', buildSitemap(posts));
  write('feed.xml', buildFeed(posts));
  write('llms.txt', buildLlms(posts));
  write('manifest.webmanifest', buildManifest());
  write('sw.js', buildServiceWorker(posts));
  console.log('Done: ' + TOOLS.length + ' tools, ' + PAGES.length + ' information/product pages, ' + posts.length + ' canonical posts, home, blog index, 404, sitemap, Atom feed, llms.txt and PWA files.');
}

main();
