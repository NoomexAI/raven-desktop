import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { devNull } from 'node:os'
import { join } from 'node:path'
import type {
  BootstrapDownload,
  BootstrapPackageActivity,
  BootstrapPackageProgress
} from '../shared/bootstrap'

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
  reportOutput: (line: string, packageName?: string) => void
  reportPackage: (item: BootstrapPackageActivity) => void
  reportProgress: (progress: BootstrapPackageProgress) => void
}

const readPackageMarkers = String.raw`
import ensurepip, json, re, sys
from pathlib import Path

# The pinned CPython includes pip's wheel even before setup installs pip.
bundled = Path(ensurepip.__file__).with_name('_bundled')
sys.path.insert(0, str(next(bundled.glob('pip-*.whl'))))
from pip._vendor.packaging.requirements import Requirement

entries = re.findall(r'^[a-z\d][\w.-]*==[^\r\n]*', Path(sys.argv[1]).read_text(encoding='utf-8'), re.I | re.M)
markers = [Requirement(entry.removesuffix('\\').strip()).marker for entry in entries]
print(json.dumps([marker is None or marker.evaluate() for marker in markers]))
`

async function applicableEntries(
  python: string,
  requirements: string,
  entries: string[],
  run: RunCommand,
  signal: AbortSignal
): Promise<string[] | undefined> {
  try {
    const output = await run(python, ['-I', '-B', '-c', readPackageMarkers, requirements], {
      timeout: 15_000
    })
    const matches: unknown = JSON.parse(output)
    if (
      Array.isArray(matches) &&
      matches.length === entries.length &&
      matches.every((match) => typeof match === 'boolean')
    ) {
      return entries.filter((_, index) => matches[index])
    }
  } catch {
    signal.throwIfAborted()
    // The count is optional. uv and pip can still resolve the lock on their own.
  }
  return undefined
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
  reportPackage,
  reportProgress
}: PackageSetup): Promise<void> {
  await mkdir(wheels, { recursive: true })
  const lock = await readFile(requirements, 'utf8')
  const entries = lock.match(/^[a-z\d][\w.-]*==[^\r\n]*(?:\r?\n[ \t]+--hash=[^\r\n]*)*/gim) ?? []
  const applicable = await applicableEntries(python, requirements, entries, run, signal)
  if (applicable) reportProgress({ ready: 0, total: applicable.length })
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
  const packageEntries = applicable ?? entries
  const pin = (entry: string): string => entry.split(/[\s;]/, 1)[0]
  const selected = missing ? packageEntries.filter((entry) => missing.has(pin(entry))) : []
  const useSubset = missing !== undefined && selected.length === missing.size
  let ready = useSubset ? packageEntries.length - selected.length : 0
  const showProgress = (): void => {
    if (applicable) reportProgress({ ready, total: applicable.length })
  }
  const reportInstallOutput = (line: string): void => {
    const installed = /^\+\s+([\w.-]+==[^\s]+)/.exec(line)?.[1]
    if (installed) reportPackage({ name: installed, status: 'installed' })
    reportOutput(line, installed)
  }
  if (ready > 0 && applicable) {
    showProgress()
    reportOutput(ready === 1 ? 'Using 1 cached package.' : 'Using ' + ready + ' cached packages.')
  }
  if (!missing || missing.size > 0) {
    const indexes =
      lock.match(/^--(?:index-url|extra-index-url|find-links|no-index)\b[^\r\n]*/gm) ?? []
    const downloads = useSubset ? selected : packageEntries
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
        await downloadWheel(
          python,
          request,
          wheels,
          run,
          env,
          reportOutput,
          reportPackage,
          pin(entry)
        )
        ready++
        showProgress()
      }

      const downloadRequirements = useSubset ? join(work, 'requirements.txt') : requirements
      if (useSubset) {
        await writeFile(downloadRequirements, [...indexes, ...downloads].join('\n') + '\n')
      }
      reportOutput('Installing the downloaded packages…')
      await run(uv, [...syncArgs, '--offline', '--no-index', downloadRequirements], {
        timeout: packageInstallTimeout,
        reportOutput: reportInstallOutput
      })
      if (!useSubset) return
    } finally {
      await rm(work, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined)
    }
  }
  reportOutput('Installing the cached packages…')
  await run(uv, [...syncArgs, '--offline', requirements], {
    timeout: packageInstallTimeout,
    reportOutput: reportInstallOutput
  })
}

async function downloadWheel(
  python: string,
  requirements: string,
  wheels: string,
  run: RunCommand,
  env: NodeJS.ProcessEnv,
  reportOutput: PackageSetup['reportOutput'],
  reportPackage: PackageSetup['reportPackage'],
  name: string
): Promise<void> {
  let download: BootstrapDownload | undefined
  let startedAt = 0
  let lastUpdate = 0
  reportPackage({ name, status: 'preparing' })
  try {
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
            if (!download) return
            const now = Date.now()
            const received = Number(progress[1])
            const total = Number(progress[2])
            if (now - lastUpdate < progressUpdateInterval && (!total || received < total)) return
            const seconds = (now - startedAt) / 1000
            download = {
              filename: download.filename,
              received,
              total,
              bytesPerSecond: seconds >= 1 ? received / seconds : undefined
            }
            reportPackage({ name, status: 'downloading', download })
            lastUpdate = now
            return
          }
          const filename = /^(?:Downloading|Resuming download) \S*?([^/\s]+\.whl)(?:\s|$)/.exec(
            line
          )?.[1]
          if (filename && filename !== download?.filename) {
            startedAt = Date.now()
            lastUpdate = 0
            download = { filename, received: 0, total: 0 }
            reportPackage({ name, status: 'downloading', download })
          }
          reportOutput(line, name)
        }
      }
    )
    reportPackage({ name, status: download ? 'downloaded' : 'cached', download })
  } catch (error) {
    reportPackage({ name, status: 'failed', download })
    throw error
  }
}
