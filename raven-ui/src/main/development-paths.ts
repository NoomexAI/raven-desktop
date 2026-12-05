import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

export function configureDevelopmentPaths(projectRoot: string): void {
  configurePaths(join(projectRoot, '.raven-electron'))
}

export function configurePortablePaths(root: string): void {
  configurePaths(join(root, '.raven', 'electron'))
  delete process.env.PYTHONHOME
  delete process.env.PYTHONPATH
}

function configurePaths(profile: string): void {
  const temp = join(profile, 'temp')
  const crashDumps = join(profile, 'crash-dumps')

  mkdirSync(temp, { recursive: true })
  mkdirSync(crashDumps, { recursive: true })
  app.setPath('userData', profile)
  app.setPath('sessionData', profile)
  app.setPath('temp', temp)
  app.setPath('crashDumps', crashDumps)
  app.setAppLogsPath(join(profile, 'logs'))

  // Keep temporary files local to Raven. Libraries choose their own persistent cache paths.
  process.env.TEMP = temp
  process.env.TMP = temp
  process.env.TMPDIR = temp
}
