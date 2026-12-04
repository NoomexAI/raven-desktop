import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

export function configureDevelopmentPaths(projectRoot: string): void {
  configurePaths(join(projectRoot, '.raven-electron'))
}

export function configurePortablePaths(root: string): void {
  configurePaths(join(root, '.raven', 'electron'))
  const cache = join(root, '.raven', 'electron', 'cache')
  process.env.NLTK_DATA = join(cache, 'nltk')
  process.env.TIKTOKEN_CACHE_DIR = join(cache, 'tiktoken')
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

  // The Python child inherits these locations for temporary files and model caches.
  process.env.TEMP = temp
  process.env.TMP = temp
  process.env.TMPDIR = temp
  process.env.XDG_CACHE_HOME = join(profile, 'cache')
  process.env.HF_HOME = join(profile, 'cache', 'huggingface')
  process.env.TORCH_HOME = join(profile, 'cache', 'torch')
}
