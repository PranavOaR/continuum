import { describe, expect, it } from 'vitest'
import changelog from '../../../../CHANGELOG.md?raw'
import { changelogForSite } from '../site/changelog'

describe('the changelog page', () => {
  it('turns release headings into a version and a written date', () => {
    const page = changelogForSite('# Changelog\n\n## [Unreleased]\n\n- Next\n\n## [0.8.0] - 2026-11-11\n\n- Replay\n')
    expect(page).toContain('## Not yet released')
    expect(page).toContain('## 0.8.0 · 11 November 2026')
    expect(page.match(/^# Changelog$/gm)).toHaveLength(1)
  })

  it('leaves no bracketed release heading in the real changelog', () => {
    const page = changelogForSite(changelog)
    expect(page).not.toMatch(/^## \[/m)
    expect(page).toMatch(/^## 0\.1\.0 · 18 October 2026$/m)
  })
})
