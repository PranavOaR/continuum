import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..', '..', '..', '..')
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8')

/** The tools the MCP server registers, read from its source so a new tool can't be missed. */
function registeredTools(): string[] {
  const sources = ['packages/mcp/src/server.ts', 'packages/mcp/src/taskTools.ts'].map(read).join('\n')
  return [...sources.matchAll(/registerTool\(\s*'([a-z_]+)'/g)].map((match) => match[1]).sort()
}

const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

describe('the docs describe the MCP tools the server actually has', () => {
  const tools = registeredTools()

  it('finds the registered tools', () => {
    expect(tools.length).toBeGreaterThan(0)
  })

  it('ARCHITECTURE.md names every tool', () => {
    const architecture = read('docs/ARCHITECTURE.md')
    for (const tool of tools) expect(architecture, `ARCHITECTURE.md should name ${tool}`).toContain(`\`${tool}\``)
  })

  it('the docs that count the tools give the right number', () => {
    const right = COUNT_WORDS[tools.length]
    for (const path of ['docs/ARCHITECTURE.md', 'docs/CLOUD_PLAN.md']) {
      const text = read(path)
      const counted = [...text.matchAll(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:MCP )?tools\b/gi)].map((match) => match[1].toLowerCase())
      for (const word of counted) expect(word, `${path} says "${word} tools"; the server has ${tools.length}`).toBe(right)
    }
  })
})
