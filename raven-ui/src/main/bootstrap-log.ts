import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { pythonVersion, ravenVersion, type BootstrapState } from '../shared/bootstrap'

export function cleanSetupOutput(text: string): string {
  return stripVTControlCharacters(text)
    .replace(/(https?:\/\/)[^\s/]+@/g, '$1[redacted]@')
    .trim()
}

export async function saveBootstrapFailure(
  directory: string,
  desktopVersion: string,
  state: BootstrapState & { error: string }
): Promise<NonNullable<BootstrapState['failureLog']>> {
  const text =
    [
      `Raven Desktop ${desktopVersion} setup failed`,
      `Time: ${new Date().toISOString()}`,
      `Platform: ${process.platform} ${process.arch}`,
      `Python: ${pythonVersion}`,
      `Backend: noomexai-raven ${ravenVersion}`,
      `Setup step: ${state.stage}`,
      `Error: ${state.error}`,
      '',
      'Recent setup output',
      ...(state.output ?? [])
    ].join('\n') + '\n'
  const path = join(directory, 'bootstrap-error.log')
  try {
    await mkdir(directory, { recursive: true })
    await writeFile(path, text, { encoding: 'utf8', mode: 0o600 })
    return { text, path }
  } catch {
    return { text }
  }
}
