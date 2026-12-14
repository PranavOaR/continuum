#!/usr/bin/env node
// Pre-renders the public website after `vite build`, so search engines, link previews and AI assistants
// read each page's content and its own title, description and canonical address without running JavaScript.
//   node apps/web/scripts/prerender.mjs <the website's build directory>
// Writes index.html (home), docs.html, docs/<page>.html, pricing.html, security.html, changelog.html and privacy.html, each served without its
// extension (vercel.json sets cleanUrls), and shell.html: the empty page every other address is
// rewritten to, which renders in the browser (the 404 page, for one).
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const WEB = join(import.meta.dirname, '..')
const outDir = resolve(process.argv[2] ?? join(WEB, 'dist'))

const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** Sets one tag's attribute in the page's head; fails loudly if the tag is missing, so a renamed tag can't slip by. */
function setAttribute(html, tagPattern, attribute, value) {
  const pattern = new RegExp(`(<${tagPattern}[^>]*?\\s${attribute}=")[^"]*(")`)
  if (!pattern.test(html)) throw new Error(`prerender: no <${tagPattern}> with ${attribute} in index.html`)
  return html.replace(pattern, `$1${escapeHtml(value)}$2`)
}

function pageHtml(template, meta, canonical, body) {
  let html = template.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(meta.title)}</title>`)
  html = setAttribute(html, 'meta name="description"', 'content', meta.description)
  html = setAttribute(html, 'link rel="canonical"', 'href', canonical)
  html = setAttribute(html, 'meta property="og:url"', 'content', canonical)
  html = setAttribute(html, 'meta property="og:title"', 'content', meta.title)
  html = setAttribute(html, 'meta property="og:description"', 'content', meta.description)
  html = setAttribute(html, 'meta name="twitter:title"', 'content', meta.title)
  html = setAttribute(html, 'meta name="twitter:description"', 'content', meta.description)
  const root = '<div id="root"></div>'
  if (!html.includes(root)) throw new Error('prerender: index.html has no empty <div id="root">')
  return html.replace(root, `<div id="root" data-prerendered="${escapeHtml(meta.path)}">${body}</div>`)
}

const fileFor = (path) => (path === '/' ? 'index.html' : `${path.slice(1)}.html`)

// Inside node_modules, so the bundle's imports of react and react-router resolve (and git ignores it).
const ssrDir = join(WEB, 'node_modules', '.continuum-prerender')
try {
  // The same code the browser runs, built for Node.
  execFileSync('npx', ['vite', 'build', '--ssr', 'src/site/prerender.ts', '--outDir', ssrDir, '--emptyOutDir'], {
    cwd: WEB,
    env: { ...process.env, VITE_CONTINUUM_SITE: 'website' },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  const { render, PAGE_META, canonicalUrl } = await import(pathToFileURL(join(ssrDir, 'prerender.js')).href)
  const template = readFileSync(join(outDir, 'index.html'), 'utf8')
  writeFileSync(join(outDir, 'shell.html'), template)
  for (const meta of PAGE_META) {
    // The site's Content-Security-Policy (style-src 'self') blocks style attributes in HTML; React sets
    // them through the DOM once the page renders in the browser, which the policy allows.
    const body = (await render(meta.path)).replace(/ style="[^"]*"/g, '')
    const file = join(outDir, fileFor(meta.path))
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, pageHtml(template, meta, canonicalUrl(meta.path), body))
  }
  console.log(`prerender: ${PAGE_META.length} pages and shell.html in ${outDir}`)
} finally {
  rmSync(ssrDir, { recursive: true, force: true })
}
