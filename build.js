/**
 * Huakui Knitting — static site build script (zero dependencies)
 *
 * Reads content JSON + HTML templates, renders 5 language folders into /docs.
 * Mini template engine: partials {{> name}}, variables {{a.b.c}},
 * loops {{#each list}}...{{/each}}, conditionals {{#if key}}...{{/if}}.
 *
 * Usage:  node build.js
 * Env:    BASE_PATH (default "/"), SITE_URL (default https://www.huakuisocks.com)
 */
const fs = require('fs');
const path = require('path');

const LOCALES = ['en', 'zh', 'de', 'es', 'fr'];
const DEFAULT_LOCALE = 'en';
const LOCALE_NAMES = { en: 'English', zh: '中文', de: 'Deutsch', es: 'Español', fr: 'Français' };
const SEO_META = {
  en: {
    home: {
      title: 'Custom Socks Manufacturer in China | Huakui',
      description: 'Direct custom socks manufacturer in Foshan, China. OEM, private-label and custom logo socks for brands, corporate promotions, events and teams.'
    },
    products: {
      title: 'Custom Sock Collections for Brands & Teams | Huakui',
      description: 'Explore promotional, jacquard and sports sock collections from Huakui. Discuss custom designs, samples and private label production with our China factory.'
    }
  },
  zh: {
    home: { title: '华葵织造｜定制袜 OEM / ODM 源头工厂', description: '佛山华葵织造，专注运动袜、商务袜、生活袜及定制袜 OEM / ODM，提供设计、打样、生产、质检与出口服务。' },
    products: { title: '定制袜产品中心｜华葵织造 OEM / ODM', description: '浏览运动袜、商务袜、生活袜、户外袜与定制袜系列。源头工厂提供打样、贴牌与稳定量产服务。' }
  },
  de: {
    home: { title: 'Sockenhersteller in China | OEM & Private Label | Huakui', description: 'OEM- und Private-Label-Sockenhersteller in Foshan, China. Design, Muster, Qualitätskontrolle und Export direkt aus einer integrierten Fabrik.' },
    products: { title: 'Individuelle Socken & Private Label | Huakui', description: 'Sport-, Business-, Lifestyle- und Outdoor-Socken direkt vom Hersteller. Für Muster, Eigenmarke und Serienproduktion.' }
  },
  es: {
    home: { title: 'Fabricante de calcetines en China | OEM y marca privada | Huakui', description: 'Fabricante integrado de calcetines OEM y marca privada en Foshan, China. Diseño, muestras, control de calidad y exportación.' },
    products: { title: 'Calcetines personalizados y marca privada | Huakui', description: 'Calcetines deportivos, de vestir, lifestyle y outdoor fabricados directamente para muestras, marca privada y producción recurrente.' }
  },
  fr: {
    home: { title: 'Fabricant de chaussettes en Chine | OEM et marque blanche | Huakui', description: 'Fabricant intégré de chaussettes OEM et marque blanche à Foshan, Chine. Conception, échantillons, contrôle qualité et export.' },
    products: { title: 'Chaussettes personnalisées et marque blanche | Huakui', description: 'Chaussettes de sport, ville, lifestyle et outdoor fabriquées directement pour échantillons, marque blanche et production série.' }
  }
};
const GUIDES = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'content', 'guides-en.json'), 'utf8'));
// Legacy SEO product pages are optional. Product-line pages below are the current catalogue routes.
const PRODUCT_PAGES_PATH = path.join(__dirname, 'src', 'content', 'product-pages-en.json');
const PRODUCT_PAGES = fs.existsSync(PRODUCT_PAGES_PATH)
  ? JSON.parse(fs.readFileSync(PRODUCT_PAGES_PATH, 'utf8'))
  : [];
const PRODUCT_LINES = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'content', 'product-lines-en.json'), 'utf8'));
const PRODUCT_LINES_I18N = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'content', 'product-lines-i18n.json'), 'utf8'));
const PRIVATE_LABEL = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'content', 'private-label-en.json'), 'utf8'));
const FACTORY_CAPABILITIES = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'content', 'factory-capabilities-en.json'), 'utf8'));
const QUOTE_BRIEF = JSON.parse(fs.readFileSync(path.join(__dirname, 'src', 'content', 'custom-sock-quote-brief-en.json'), 'utf8'));
const SRC = path.join(__dirname, 'src');
const OUT = path.join(__dirname, 'docs');
const BASE = (process.env.BASE_PATH || '/').replace(/\/$/, '') || '';
const SITE_URL = (process.env.SITE_URL || 'https://www.huakuisocks.com').replace(/\/$/, '');

/* ---------- tiny template engine ---------- */
function get(ctx, key) {
  if (key === '.' || key === 'this') return typeof ctx === 'string' ? ctx : '';
  const parts = key.split('.');
  let v = ctx;
  for (const p of parts) {
    if (v == null) return '';
    v = v[p];
  }
  if (v == null) return '';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

function renderVars(tpl, ctx) {
  return tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => escapeHtml(get(ctx, k)));
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// innermost-first block processing (supports single-level nesting realistically used here)
function processBlocks(tpl, ctx) {
  let prev;
  let safety = 0;
  while (tpl !== prev && safety++ < 200) {
    prev = tpl;
    // each
    tpl = tpl.replace(/\{\{#each\s+([\w.]+)\s*\}\}([\s\S]*?)\{\{\/each\}\}/g, (_, key, inner) => {
      const list = get(ctx, key);
      let arr;
      try { arr = JSON.parse(list); } catch { arr = []; }
      if (!Array.isArray(arr)) return '';
      return arr.map((item, idx) => {
        const base = Object.assign({}, ctx, { __i: String(idx + 1) });
        const itemCtx = typeof item === 'object' && item !== null
          ? Object.assign(base, item, { __item: item })
          : Object.assign(base, { '.': item, this: item });
        let out = processBlocks(inner, itemCtx);
        out = renderVars(out, itemCtx);
        return out;
      }).join('');
    });
    // if (truthy)
    tpl = tpl.replace(/\{\{#if\s+([\w.]+)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, key, inner) => {
      const val = get(ctx, key);
      const truthy = val !== '' && val !== '0' && val !== 'false' && val !== 'null';
      return truthy ? inner : '';
    });
  }
  return tpl;
}

function loadPartials(dir) {
  const partials = {};
  if (!fs.existsSync(dir)) return partials;
  for (const f of fs.readdirSync(dir)) {
    if (f.endsWith('.html')) partials[f.slice(0, -5)] = fs.readFileSync(path.join(dir, f), 'utf8');
  }
  return partials;
}

function injectPartials(tpl, partials) {
  let prev, safety = 0;
  do {
    prev = tpl;
    tpl = tpl.replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, n) => partials[n] != null ? partials[n] : `<!-- missing partial: ${n} -->`);
  } while (tpl !== prev && safety++ < 50);
  return tpl;
}

function render(tpl, ctx, partials) {
  tpl = injectPartials(tpl, partials);
  tpl = processBlocks(tpl, ctx);
  tpl = renderVars(tpl, ctx);
  return tpl;
}

/* ---------- helpers ---------- */
function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function prefixBase(p) {
  return p.startsWith('/') ? BASE + p : p;
}

function hreflangTags(page) {
  return LOCALES.map(l => `  <link rel="alternate" hreflang="${l}" href="${SITE_URL}${BASE}/${l}/${page}" />`).join('\n') +
    `\n  <link rel="alternate" hreflang="x-default" href="${SITE_URL}${BASE}/${DEFAULT_LOCALE}/${page}" />`;
}

/* ---------- build ---------- */
function build() {
  // ensure docs exists (overwrite in place; avoids sandbox trash-delete issues)
  ensureDir(OUT);

  // copy static assets
  copyDir(path.join(SRC, 'styles'), path.join(OUT, 'assets', 'css'));
  copyDir(path.join(SRC, 'scripts'), path.join(OUT, 'assets', 'js'));
  copyDir(path.join(SRC, 'assets', 'images'), path.join(OUT, 'assets', 'images'));
  copyDir(path.join(SRC, 'assets', 'video'), path.join(OUT, 'assets', 'video'));

  const partials = loadPartials(path.join(SRC, 'templates', 'partials'));
  const templates = {
    index: fs.readFileSync(path.join(SRC, 'templates', 'index.html'), 'utf8'),
    products: fs.existsSync(path.join(SRC, 'templates', 'products.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'products.html'), 'utf8') : null,
    guides: fs.existsSync(path.join(SRC, 'templates', 'guides.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'guides.html'), 'utf8') : null,
    guide: fs.existsSync(path.join(SRC, 'templates', 'guide.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'guide.html'), 'utf8') : null,
    packagingGuide: fs.existsSync(path.join(SRC, 'templates', 'custom-sock-packaging-guide.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'custom-sock-packaging-guide.html'), 'utf8') : null,
    privateLabel: fs.existsSync(path.join(SRC, 'templates', 'private-label.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'private-label.html'), 'utf8') : null,
    factoryCapabilities: fs.existsSync(path.join(SRC, 'templates', 'factory-capabilities.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'factory-capabilities.html'), 'utf8') : null,
    quoteBrief: fs.existsSync(path.join(SRC, 'templates', 'custom-sock-quote-brief.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'custom-sock-quote-brief.html'), 'utf8') : null,
    productSeo: fs.existsSync(path.join(SRC, 'templates', 'product-seo.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'product-seo.html'), 'utf8') : null,
    productLine: fs.existsSync(path.join(SRC, 'templates', 'product-line.html'))
      ? fs.readFileSync(path.join(SRC, 'templates', 'product-line.html'), 'utf8') : null,
  };

  for (const locale of LOCALES) {
    const contentPath = path.join(SRC, 'content', `${locale}.json`);
    if (!fs.existsSync(contentPath)) {
      console.warn(`[skip] no content for ${locale}`);
      continue;
    }
    const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
    // add runtime meta
    content.__locale = locale;
    content.__locales = LOCALES.map(l => ({ code: l, name: LOCALE_NAMES[l], current: l === locale }));
    content.__base = BASE;
    content.__siteUrl = SITE_URL;
    content.sourcingGuide = locale === 'en';
    content.earlyProducts = locale === 'en';
    content.lateProducts = locale !== 'en';
    // Keep every language on the same four current product lines.
    if (content.products && Array.isArray(content.products.categories)) {
      const translated = PRODUCT_LINES_I18N[locale];
      const currentLines = translated ? translated.lines : PRODUCT_LINES;
      const privateLabel = translated ? translated.privateLabel : {
        name: 'Private Label Socks', image: 'products/private-label-logo-socks.jpg', link: '/en/private-label.html'
      };
      content.products = Object.assign({}, content.products, translated ? translated.products : {}, {
        categories: currentLines.map((line, index) => ({
          key: ['corporate', 'lifestyle', 'sport'][index], name: line.cardName || ['Corporate & Promotional Socks', 'Jacquard & Lifestyle Socks', 'Team, Sport & Everyday Socks'][index],
          image: line.image, link: `/${locale}/products/${line.slug}.html`,
          homeDescription: locale === 'en' ? [
            'For corporate gifts, branded merchandise and events.',
            'For retail collections with custom patterns and everyday styles.',
            'For clubs, teams and brands developing sport or everyday socks.'
          ][index] : ''
        })).concat([{ key: 'private-label', name: privateLabel.name, image: privateLabel.image, link: privateLabel.link }])
      });
    }

    const localeDir = path.join(OUT, locale);
    ensureDir(localeDir);

    // index page
    content.__canonical = `${SITE_URL}${BASE}/${locale}/`;
    content.meta = SEO_META[locale].home;
    let html = render(templates.index, content, partials);
    html = html.replace('<html>', `<html lang="${locale}">`);
    html = html.replace('<!--HREFLANG-->', hreflangTags(''));
    fs.writeFileSync(path.join(localeDir, 'index.html'), html);

    // products page
    if (templates.products) {
      content.__canonical = `${SITE_URL}${BASE}/${locale}/products.html`;
      content.meta = SEO_META[locale].products;
      let phtml = render(templates.products, content, partials);
      phtml = phtml.replace('<html>', `<html lang="${locale}">`);
      phtml = phtml.replace('<!--HREFLANG-->', hreflangTags('products.html'));
      fs.writeFileSync(path.join(localeDir, 'products.html'), phtml);
    }

    if (locale === 'en' && templates.guides && templates.guide) {
      content.__canonical = `${SITE_URL}${BASE}/en/guides.html`;
      content.meta = { title: 'Custom Socks Sourcing Guide: MOQ, Samples & China Factories | Huakui', description: 'Practical guides for buyers sourcing custom, OEM and private-label socks from China: compare factories, plan MOQ, approve samples and prepare production.' };
      content.guides = GUIDES;
      let guidesHtml = render(templates.guides, content, partials);
      guidesHtml = guidesHtml.replace('<html>', '<html lang="en">').replace('<!--HREFLANG-->', '');
      fs.writeFileSync(path.join(localeDir, 'guides.html'), guidesHtml);

      const guideDir = path.join(localeDir, 'guides');
      ensureDir(guideDir);
      for (const guide of GUIDES) {
        const guideContext = Object.assign({}, content, {
          guide,
          __canonical: `${SITE_URL}${BASE}/en/guides/${guide.slug}.html`,
          meta: { title: `${guide.title} | Huakui`, description: guide.description }
        });
        const guideTemplate = guide.slug === 'custom-sock-packaging-guide' && templates.packagingGuide
          ? templates.packagingGuide
          : templates.guide;
        let guideHtml = render(guideTemplate, guideContext, partials);
        guideHtml = guideHtml.replace('<html>', '<html lang="en">').replace('<!--HREFLANG-->', '');
        fs.writeFileSync(path.join(guideDir, `${guide.slug}.html`), guideHtml);
      }
    }

    if (locale === 'en' && templates.productSeo) {
      const productDir = path.join(localeDir, 'products');
      ensureDir(productDir);
      for (const product of PRODUCT_PAGES) {
        const productContext = Object.assign({}, content, {
          product,
          __canonical: `${SITE_URL}${BASE}/en/products/${product.slug}.html`,
          meta: { title: `${product.title} | Huakui`, description: product.description }
        });
        let productHtml = render(templates.productSeo, productContext, partials);
        productHtml = productHtml.replace('<html>', '<html lang="en">').replace('<!--HREFLANG-->', '');
        fs.writeFileSync(path.join(productDir, `${product.slug}.html`), productHtml);
      }
    }

    if (templates.productLine) {
      const productDir = path.join(localeDir, 'products');
      ensureDir(productDir);
      const translated = PRODUCT_LINES_I18N[locale];
      const currentLines = translated ? translated.lines : PRODUCT_LINES;
      for (const line of currentLines) {
        const gallery = Array.from({ length: line.galleryCount || 0 }, (_, index) => ({
          image: `${line.galleryDir}/${index + 1}.webp`,
          alt: `${line.galleryLabel} ${index + 1}`
        }));
        const lineContext = Object.assign({}, content, {
          line: Object.assign({}, line, { gallery, ui: translated ? translated.ui : {
            back: '← Back to product lines', support: 'How we support your programme', portfolio: 'Portfolio examples', portfolioTitle: 'Explore product directions in this line.', portfolioText: 'These examples show the range of designs and constructions we can develop within this product category.', quote: 'Request a Quote', ctaTitle: 'Start with a product brief or reference sample', ctaText: 'Tell us the intended use, target market, materials, branding and packaging requirements. We will help identify the next practical step for your programme.', cta: 'Discuss Your Project'
          } }),
          __canonical: `${SITE_URL}${BASE}/${locale}/products/${line.slug}.html`,
          meta: { title: `${line.title} | Huakui`, description: line.description }
        });
        let lineHtml = render(templates.productLine, lineContext, partials);
        lineHtml = lineHtml.replace('<html>', `<html lang="${locale}">`).replace('<!--HREFLANG-->', hreflangTags(`products/${line.slug}.html`));
        fs.writeFileSync(path.join(productDir, `${line.slug}.html`), lineHtml);
      }
    }

    if (locale === 'en' && templates.privateLabel) {
      const privateLabelContext = Object.assign({}, content, {
        privateLabel: PRIVATE_LABEL,
        __canonical: `${SITE_URL}${BASE}/en/private-label.html`,
        meta: { title: 'Private Label Socks Manufacturer | Huakui', description: PRIVATE_LABEL.description }
      });
      let privateLabelHtml = render(templates.privateLabel, privateLabelContext, partials);
      privateLabelHtml = privateLabelHtml.replace('<html>', '<html lang="en">').replace('<!--HREFLANG-->', '');
      fs.writeFileSync(path.join(localeDir, 'private-label.html'), privateLabelHtml);
    }

    if (locale === 'en' && templates.factoryCapabilities) {
      const factoryCapabilitiesContext = Object.assign({}, content, {
        factoryCapabilities: FACTORY_CAPABILITIES,
        __canonical: `${SITE_URL}${BASE}/en/factory-capabilities.html`,
        meta: {
          title: 'Sock Factory Capabilities in China | Huakui',
          description: 'Explore Huakui’s custom sock development, sampling, jacquard, logo, packaging and finished-goods inspection capabilities in Foshan, China.'
        }
      });
      let factoryCapabilitiesHtml = render(templates.factoryCapabilities, factoryCapabilitiesContext, partials);
      factoryCapabilitiesHtml = factoryCapabilitiesHtml.replace('<html>', '<html lang="en">').replace('<!--HREFLANG-->', '');
      fs.writeFileSync(path.join(localeDir, 'factory-capabilities.html'), factoryCapabilitiesHtml);
    }

    if (locale === 'en' && templates.quoteBrief) {
      const quoteBriefContext = Object.assign({}, content, {
        quoteBrief: QUOTE_BRIEF,
        __canonical: `${SITE_URL}${BASE}/en/custom-sock-quote-brief.html`,
        meta: { title: 'Custom Sock Quote Brief for Buyers | Huakui', description: QUOTE_BRIEF.description }
      });
      let quoteBriefHtml = render(templates.quoteBrief, quoteBriefContext, partials);
      quoteBriefHtml = quoteBriefHtml.replace('<html>', '<html lang="en">').replace('<!--HREFLANG-->', '');
      fs.writeFileSync(path.join(localeDir, 'custom-sock-quote-brief.html'), quoteBriefHtml);
    }
    console.log(`[ok] rendered ${locale}`);
  }

  // Root always opens the English site. Visitors can switch languages in the header.
  const redirectHtml = `<!doctype html><html lang="${DEFAULT_LOCALE}"><head><meta charset="utf-8">
<title>Huakui Knitting — Sustainable Socks Manufacturer</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="canonical" href="${SITE_URL}${BASE}/${DEFAULT_LOCALE}/" />
<!--HREFLANG-->
<meta http-equiv="refresh" content="0; url=${BASE}/${DEFAULT_LOCALE}/">
</head><body>
<script>
(function(){
  var base=${JSON.stringify(BASE)};
  location.replace(base+'/${DEFAULT_LOCALE}/');
})();
</script>
<p>Redirecting… <a href="${BASE}/${DEFAULT_LOCALE}/">Continue</a></p>
</body></html>`;
  fs.writeFileSync(path.join(OUT, 'index.html'), redirectHtml.replace('<!--HREFLANG-->', hreflangTags('')));

  // 404
  const notFound = `<!doctype html><html lang="${DEFAULT_LOCALE}"><head><meta charset="utf-8">
<title>404 — Huakui Knitting</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;font-family:system-ui,sans-serif;background:#F5F8FA;color:#17212B;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center}
a{color:#0878C9}</style></head><body><div><h1 style="font-size:4rem;margin:0;color:#0878C9">404</h1>
<p>This page wandered off the production line.</p><p><a href="${BASE}/${DEFAULT_LOCALE}/">Back to home →</a></p></div></body></html>`;
  fs.writeFileSync(path.join(OUT, '404.html'), notFound);

  // robots.txt
  fs.writeFileSync(path.join(OUT, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}${BASE}/sitemap.xml\n`);

  // sitemap.xml with hreflang
  let sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n`;
  const pages = ['', 'products.html'];
  for (const p of pages) {
    sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/${DEFAULT_LOCALE}/${p}</loc>\n`;
    for (const l of LOCALES) {
      sitemap += `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE_URL}${BASE}/${l}/${p}"/>\n`;
    }
    sitemap += `  </url>\n`;
  }
  for (const guide of GUIDES) sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/en/guides/${guide.slug}.html</loc>\n  </url>\n`;
  sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/en/private-label.html</loc>\n  </url>\n`;
  sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/en/factory-capabilities.html</loc>\n  </url>\n`;
  sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/en/custom-sock-quote-brief.html</loc>\n  </url>\n`;
  for (const product of PRODUCT_PAGES) sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/en/products/${product.slug}.html</loc>\n  </url>\n`;
  for (const line of PRODUCT_LINES) {
    sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/${DEFAULT_LOCALE}/products/${line.slug}.html</loc>\n`;
    for (const locale of LOCALES) sitemap += `    <xhtml:link rel="alternate" hreflang="${locale}" href="${SITE_URL}${BASE}/${locale}/products/${line.slug}.html"/>\n`;
    sitemap += `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}${BASE}/${DEFAULT_LOCALE}/products/${line.slug}.html"/>\n  </url>\n`;
  }
  sitemap += `  <url>\n    <loc>${SITE_URL}${BASE}/en/guides.html</loc>\n  </url>\n`;
  sitemap += `</urlset>\n`;
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap);

  console.log(`\nBuild complete → ${OUT}`);
  console.log(`Base path: ${BASE}   Site URL: ${SITE_URL}`);
  console.log(`Locales: ${LOCALES.join(', ')}`);
}

build();
require('./seo-build')(OUT, SITE_URL, BASE, LOCALES);
require('./catalogue-build')(OUT, SITE_URL, BASE, LOCALES);
