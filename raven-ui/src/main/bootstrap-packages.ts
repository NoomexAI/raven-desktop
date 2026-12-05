import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { devNull } from 'node:os'
import { join } from 'node:path'
import type { BootstrapDownload } from '../shared/bootstrap'

const packageInstallTimeout = 45 * 60_000
const progressUpdateInterval = 200

export interface BootstrapCommandOptions {
  timeout?: number
  env?: NodeJS.ProcessEnv
  reportOutput?: (line: string) => void
}

type RunCommand = (
  command: string,
  args: string[],
  options?: BootstrapCommandOptions
) => Promise<string>

interface PackageSetup {
  uv: string
  python: string
  runtime: string
  wheels: string
  requirements: string
  signal: AbortSignal
  run: RunCommand
  reportOutput: (line: string) => void
  reportDownload: (download?: BootstrapDownload) => void
}

async function requiredDownloads(
  uv: string,
  syncArgs: string[],
  run: RunCommand,
  signal: AbortSignal
): Promise<Set<string> | undefined> {
  const packages = new Set<string>()
  let expected = 0
  try {
    // This is the pinned uv release's install plan, including its cache and platform checks.
    await run(uv, ['-v', ...syncArgs, '--offline', '--dry-run'], {
      env: { RUST_LOG: 'debug' },
      reportOutput: (line) => {
        const missing = /^DEBUG Identified uncached distribution: ([^\s]+)$/.exec(line)
        if (missing) packages.add(missing[1])
        const count = /^Would download (\d+) package/.exec(line)
        if (count) expected = Number(count[1])
      }
    })
    return packages.size === expected ? packages : undefined
  } catch {
    signal.throwIfAborted()
    // A fresh or incomplete index cache cannot resolve the offline plan.
    return undefined
  }
}

export async function installLockedPackages({
  uv,
  python,
  runtime,
  wheels,
  requirements,
  signal,
  run,
  reportOutput,
  reportDownload
}: PackageSetup): Promise<void> {
  await mkdir(wheels, { recursive: true })
  const syncArgs = [
    'pip',
    'sync',
    '--python',
    python,
    // NLTK refuses to read corpus data with more than one hard link.
    '--link-mode',
    'copy',
    '--require-hashes',
    '--only-binary',
    ':all:',
    '--find-links',
    wheels
  ]
  const missing = await requiredDownloads(uv, [...syncArgs, requirements], run, signal)
  if (!missing || missing.size > 0) {
    const lock = await readFile(requirements, 'utf8')
    const entries = lock.match(/^[a-z\d][\w.-]*==[^\r\n]*(?:\r?\n[ \t]+--hash=[^\r\n]*)*/gim) ?? []
    const indexes =
      lock.match(/^--(?:index-url|extra-index-url|find-links|no-index)\b[^\r\n]*/gm) ?? []
    const selected = missing
      ? entries.filter((entry) => missing.has(entry.match(/^[^\s;]+/)?.[0] ?? ''))
      : []
    const useSubset = missing !== undefined && selected.length === missing.size
    const downloads = useSubset ? selected : entries
    if (downloads.length === 0) throw new Error('The Raven package lock contains no pinned wheels.')

    const work = await mkdtemp(join(runtime, '.package-download-'))
    try {
      reportOutput('Preparing the package downloader…')
      await run(python, ['-I', '-B', '-m', 'ensurepip', '--upgrade'])
      const request = join(work, 'wheel.txt')
      const env = {
        ...Object.fromEntries(
          Object.keys(process.env)
            .filter((name) => /^PIP_/i.test(name))
            .map((name) => [name, undefined])
        ),
        PIP_CONFIG_FILE: devNull
      }
      // pip saves a batch only after preparing all of it. Complete and verify one wheel per job.
      for (const entry of downloads) {
        signal.throwIfAborted()
        await writeFile(request, [...indexes, entry].join('\n') + '\n')
        await downloadWheel(python, request, wheels, run, env, reportOutput, reportDownload)
      }

      const downloadRequirements = useSubset ? join(work, 'requirements.txt') : requirements
      if (useSubset) {
        await writeFile(downloadRequirements, [...indexes, ...downloads].join('\n') + '\n')
      }
      reportOutput('Installing the downloaded packages…')
      await run(uv, [...syncArgs, '--offline', '--no-index', downloadRequirements], {
        timeout: packageInstallTimeout,
        reportOutput
      })
      if (!useSubset) return
    } finally {
      await rm(work, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined)
    }
  }
  reportOutput('Installing the cached packages…')
  await run(uv, [...syncArgs, '--offline', requirements], {
    timeout: packageInstallTimeout,
    reportOutput
  })
}

async function downloadWheel(
  python: string,
  requirements: string,
  wheels: string,
  run: RunCommand,
  env: NodeJS.ProcessEnv,
  reportOutput: PackageSetup['reportOutput'],
  reportDownload: PackageSetup['reportDownload']
): Promise<void> {
  let filename: string | undefined
  let startedAt = 0
  let lastUpdate = 0
  await run(
    python,
    [
      '-I',
      '-B',
      '-u',
      '-m',
      'pip',
      '--disable-pip-version-check',
      '--no-input',
      'download',
      '--no-deps',
      '--only-binary=:all:',
      '--require-hashes',
      '--no-cache-dir',
      '--index-url',
      'https://pypi.org/simple',
      '--progress-bar',
      'raw',
      '--dest',
      wheels,
      '-r',
      requirements
    ],
    {
      timeout: packageInstallTimeout,
      env,
      reportOutput: (line) => {
        const progress = /^Progress (\d+) of (\d+)$/.exec(line)
        if (progress) {
          if (!filename) return
          const now = Date.now()
          const received = Number(progress[1])
          const total = Number(progress[2])
          if (now - lastUpdate < progressUpdateInterval && (!total || received < total)) return
          const seconds = (now - startedAt) / 1000
          reportDownload({
            filename,
            received,
            total,
            bytesPerSecond: seconds >= 1 ? received / seconds : undefined
          })
          lastUpdate = now
          return
        }
        if (/^(?:Downloading|Resuming download) /.test(line)) {
          const download = /^(?:Downloading|Resuming download) \S*?([^/\s]+\.whl)(?:\s|$)/.exec(
            line
          )
          if (download && download[1] !== filename) {
            filename = download[1]
            startedAt = Date.now()
            lastUpdate = 0
            reportDownload({ filename, received: 0, total: 0 })
          }
        }
        reportOutput(line)
      }
    }
  ).finally(() => reportDownload())
}
