/**
 * The repository's CHANGELOG.md as the website's changelog page: its own title, and each release heading
 * ("## [0.8.0] - 2026-11-11") as "## 0.8.0 · 11 November 2026". Unreleased work reads "Not yet released".
 */
export function changelogForSite(markdown: string): string {
  const body = markdown.replace(/^# Changelog\s*\n/, '')
  const withReleases = body.replace(/^## \[(\d+\.\d+\.\d+)\] - (\d{4})-(\d{2})-(\d{2})\s*$/gm, (_line, version: string, year: string, month: string, day: string) => {
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
    const label = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    return `## ${version} · ${label}`
  })
  return `# Changelog\n\nEvery release of Continuum, newest first. Update with \`npx getcontinuum@latest update\`.\n\n${withReleases.replace(/^## \[Unreleased\]\s*$/m, '## Not yet released')}`
}
