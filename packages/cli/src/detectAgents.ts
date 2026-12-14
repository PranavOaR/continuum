import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Where to look for installed agents; injectable so tests need no real installs. */
export interface DetectEnvironment {
  /** The PATH to search, as the process sees it. */
  path: string
  /** The user's home directory, where agents keep their settings. */
  home: string
  platform: NodeJS.Platform
  /** Windows' PATHEXT: the extensions a bare command name may have there. */
  pathExt?: string
  exists: (path: string) => boolean
}

/** How each agent shows it is installed: a command on PATH, or its settings folder in the home directory. */
const SIGNS: Record<string, { commands: readonly string[]; folders: readonly string[] }> = {
  'claude-code': { commands: ['claude'], folders: ['.claude'] },
  codex: { commands: ['codex'], folders: ['.codex'] },
  cursor: { commands: ['cursor'], folders: ['.cursor'] },
  vscode: { commands: ['code', 'code-insiders'], folders: ['.vscode'] },
  // No folder: Antigravity CLI's settings location is not documented, so only its command counts.
  antigravity: { commands: ['agy'], folders: [] },
}

function onPath(command: string, env: DetectEnvironment): boolean {
  const extensions = env.platform === 'win32' ? ['', ...(env.pathExt ?? '.COM;.EXE;.BAT;.CMD').split(';').map((ext) => ext.toLowerCase())] : ['']
  // The described machine's separator, not the host's: a test may describe Linux while running on Windows.
  const pathDelimiter = env.platform === 'win32' ? ';' : ':'
  return env.path
    .split(pathDelimiter)
    .filter(Boolean)
    .some((dir) => extensions.some((ext) => env.exists(join(dir, `${command}${ext}`))))
}

/** The setup targets whose agent is installed on this machine, in setup's own order. */
export function detectAgents(targets: readonly string[], env: DetectEnvironment): string[] {
  return targets.filter((target) => {
    const signs = SIGNS[target]
    if (!signs) return false
    return signs.commands.some((command) => onPath(command, env)) || signs.folders.some((folder) => env.exists(join(env.home, folder)))
  })
}

/** This machine, as the running process sees it. */
export function machineEnvironment(): DetectEnvironment {
  return { path: process.env.PATH ?? '', home: homedir(), platform: process.platform, pathExt: process.env.PATHEXT, exists: existsSync }
}
