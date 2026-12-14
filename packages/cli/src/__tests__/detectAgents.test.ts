import { describe, expect, it } from 'vitest'
import { detectAgents, type DetectEnvironment } from '../detectAgents'

const TARGETS = ['claude-code', 'codex', 'cursor', 'vscode', 'antigravity']
const env = (overrides: Partial<DetectEnvironment> & { files: string[] }): DetectEnvironment => ({
  path: '/usr/bin:/opt/bin',
  home: '/home/dev',
  platform: 'linux',
  exists: (path) => overrides.files.includes(path.replaceAll('\\', '/')),
  ...overrides,
})

describe('detectAgents', () => {
  it('finds agents by a command on PATH or a settings folder, in setup order', () => {
    expect(detectAgents(TARGETS, env({ files: ['/opt/bin/code', '/home/dev/.cursor', '/usr/bin/claude'] }))).toEqual(['claude-code', 'cursor', 'vscode'])
  })

  it('finds nothing on a bare machine, and ignores unknown targets', () => {
    expect(detectAgents([...TARGETS, 'windsurf'], env({ files: [] }))).toEqual([])
  })

  it('on Windows, reads PATH with semicolons and tries PATHEXT extensions', () => {
    const windows = env({ platform: 'win32', path: 'C:/Tools;C:/Node', pathExt: '.EXE;.CMD', home: 'C:/Users/dev', files: ['C:/Node/codex.cmd'] })
    expect(detectAgents(TARGETS, windows)).toEqual(['codex'])
  })

  it('finds Antigravity CLI only by its command, never by a folder', () => {
    expect(detectAgents(['antigravity'], env({ files: ['/home/dev/.antigravity', '/home/dev/.gemini'] }))).toEqual([])
    expect(detectAgents(['antigravity'], env({ files: ['/usr/bin/agy'] }))).toEqual(['antigravity'])
  })
})
