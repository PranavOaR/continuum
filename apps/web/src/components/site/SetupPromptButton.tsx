import { Check, Clipboard } from 'lucide-react'
import { useState } from 'react'
import { copyToClipboard } from '../../utils/clipboard'
import { SITE_URL } from '../../site/siteIdentity'

const COPIED_MS = 2000

/** A prompt to paste into any coding agent: it connects itself and reports what doctor finds. */
export const SETUP_PROMPT = `Set up Continuum (${SITE_URL}) in this repository. Run \`npx getcontinuum setup <agent>\` with the name of the agent you are: claude-code, codex, cursor, vscode (GitHub Copilot) or antigravity. Then run \`npx getcontinuum doctor\` and tell me what it reports, including any next step it prints.`

/** Copies SETUP_PROMPT, for people who would rather ask their agent to install Continuum. */
export function SetupPromptButton() {
  const [isCopied, setCopied] = useState(false)
  const copy = async () => {
    const result = await copyToClipboard(SETUP_PROMPT)
    if (!result.ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), COPIED_MS)
  }
  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="inline-flex items-center gap-1.5 rounded-full text-[13.5px] font-medium text-accent underline-offset-4 hover:underline [&_svg]:size-3.5"
    >
      {isCopied ? <Check aria-hidden /> : <Clipboard aria-hidden />}
      <span aria-live="polite">{isCopied ? 'Copied: paste it into your agent' : 'Or copy a setup prompt for your agent'}</span>
    </button>
  )
}
