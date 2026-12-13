import changelog from '../../../../CHANGELOG.md?raw'
import { changelogForSite } from '../site/changelog'
import { MarkdownPage } from './MarkdownPages'

// Its own module, so its chunk (ChangelogPage-*.js) carries the release notes alone; check:website reads
// every other chunk for demo wording, which past release notes quote.
const CHANGELOG = changelogForSite(changelog)

export function ChangelogPage() {
  return <MarkdownPage title="Changelog" markdown={CHANGELOG} />
}
