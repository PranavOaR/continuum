import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { HtmlTagDescriptor, Plugin } from 'vite'

import { HOME_DESCRIPTION as DESCRIPTION, HOME_TITLE as TITLE, SITE_URL } from './src/site/siteIdentity.ts'

export { SITE_URL }

/**
 * The share image's address, with a fingerprint of its content: WhatsApp, Slack and others cache
 * previews by image address, so a changed image gets a new address and is fetched again.
 */
function shareImage(): string {
  const digest = createHash('sha256').update(readFileSync(new URL('./site-public/og.png', import.meta.url))).digest('hex').slice(0, 10)
  return `${SITE_URL}/og.png?v=${digest}`
}

/** What search engines read about the product itself (schema.org SoftwareApplication). */
const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Continuum',
  description: DESCRIPTION,
  url: `${SITE_URL}/`,
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Windows, macOS, Linux',
  softwareRequirements: 'Node.js 22.13 or newer, git',
  installUrl: `${SITE_URL}/docs`,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
}

const meta = (attribute: 'name' | 'property', key: string, content: string): HtmlTagDescriptor => ({ tag: 'meta', attrs: { [attribute]: key, content }, injectTo: 'head' })

/**
 * Tags only the website needs: what link previews (WhatsApp, Slack, X,
 * LinkedIn) and search engines read. The dashboard is local and gets none.
 */
export function siteHead(): Plugin {
  return {
    name: 'continuum-site-head',
    transformIndexHtml: () => {
      const image = shareImage()
      return [
      { tag: 'link', attrs: { rel: 'canonical', href: `${SITE_URL}/` }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }, injectTo: 'head' },
      meta('name', 'theme-color', '#fafaf7'),
      meta('property', 'og:type', 'website'),
      meta('property', 'og:site_name', 'Continuum'),
      meta('property', 'og:url', `${SITE_URL}/`),
      meta('property', 'og:title', TITLE),
      meta('property', 'og:description', DESCRIPTION),
      meta('property', 'og:image', image),
      meta('property', 'og:image:secure_url', image),
      meta('property', 'og:image:type', 'image/png'),
      meta('property', 'og:image:width', '1200'),
      meta('property', 'og:image:height', '630'),
      meta('property', 'og:image:alt', 'Continuum: your work continues, your agents change. Works with Claude Code, Codex, Cursor, Copilot in VS Code and Antigravity CLI.'),
      meta('name', 'twitter:card', 'summary_large_image'),
      meta('name', 'twitter:title', TITLE),
      meta('name', 'twitter:description', DESCRIPTION),
      meta('name', 'twitter:image', image),
      // A data block, not a script: the Content-Security-Policy's script-src does not apply to it.
      { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(STRUCTURED_DATA), injectTo: 'head' },
      ]
    },
  }
}
