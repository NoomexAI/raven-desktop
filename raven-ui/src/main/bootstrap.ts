import { net } from 'electron'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join, relative } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import {
  pythonVersion,
  ravenVersion,
  type BootstrapPackageActivity,
  type BootstrapPackageProgress,
  type BootstrapPaths,
  type BootstrapStage
} from '../shared/bootstrap'
import { installLockedPackages, type BootstrapCommandOptions } from './bootstrap-packages'
import { cleanSetupOutput } from './bootstrap-log'
import requirementsPath from './bootstrap-requirements.txt?asset&asarUnpack'

const uvVersion = '0.13.10'
// SHA-256 digests for the published archives, pinned with the uv version.
const uvReleases = {
  'win32-x64': [
    'x86_64-pc-windows-msvc',
    '297b3881fe1adfb922becc2c1613202abb41dc83ea5ff43d472aa087ca1f8683'
  ],
  'win32-arm64': [
    'aarch64-pc-windows-msvc',
    'f223bcd3fa010174ffeeb885cc1d5334bb81388640c65baa5b8b42b47017337e'
  ],
  'darwin-x64': [
    'x86_64-apple-darwin',
    '153e03197588204c04fc4c81cc4bafbfa4280222a385e4ee36a87aeec0ae63b4'
  ],
  'darwin-arm64': [
    'aarch64-apple-darwin',
    'e419bf07533bdbf48795fc793601c834dd79db57a8c49ce8e25cfe3a8639958d'
  ],
  'linux-x64': [
    'x86_64-unknown-linux-gnu',
    'bf65ac1a0af10f92c522d91ac096c7c0a39657647b155577e7836c2cbbb4526c'
  ],
  'linux-arm64': [
    'aarch64-unknown-linux-gnu',
    '14590f644805a6234ffe071154340669e38137f38e60aa9629690119704107d2'
  ]
} satisfies Record<string, readonly [string, string]>

const exec = promisify(execFile)
const sha256 = (buffer: Buffer): string => createHash('sha256').update(buffer).digest('hex')
const windows = process.platform === 'win32'
const uvName = windows ? 'uv.exe' : 'uv'

async function localDirectory(path: string): Promise<boolean> {
  const stat = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined
    throw error
  })
  if (!stat) return false
  if (!stat.isDirectory() || stat.isSymbolicLink())
    throw new Error(`Expected a local folder at ${path}.`)
  return true
}

interface RuntimeBootstrap {
  paths: BootstrapPaths
  hasPreviousSetup(): boolean
  readyInterpreter(signal: AbortSignal): Promise<string | undefined>
  install(
    signal: AbortSignal,
    update: (stage: BootstrapStage) => void,
    reportOutput: (line: string, packageName?: string) => void,
    reportPackage: (item: BootstrapPackageActivity) => void,
    reportProgress: (progress: BootstrapPackageProgress) => void
  ): Promise<string>
}

export function getBootstrapDirectories(install: string): { root: string; paths: BootstrapPaths } {
  const root = join(install, 'runtimes')
  return {
    root,
    paths: {
      install,
      python: join(root, 'python'),
      environment: join(root, 'venv'),
      downloads: join(root, 'wheels'),
      data: join(install, 'raven-home')
    }
  }
}

export function createRuntimeBootstrap(appRoot: string): RuntimeBootstrap {
  const { root, paths } = getBootstrapDirectories(appRoot)
  const { python: base, environment, downloads } = paths
  const python = join(environment, ...(windows ? ['Scripts', 'python.exe'] : ['bin', 'python']))
  const readyFile = join(environment, '.raven-runtime.json')
  const platform = `${process.platform}-${process.arch}`
  const release = uvReleases[platform as keyof typeof uvReleases]
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^UV_/i.test(name))
  )
  Object.assign(env, {
    UV_NO_CONFIG: '1',
    UV_CACHE_DIR: join(root, 'cache'),
    UV_PYTHON_INSTALL_DIR: base,
    UV_PYTHON_NO_REGISTRY: '1',
    UV_PYTHON_INSTALL_BIN: '0',
    UV_NO_PROGRESS: '1',
    PYTHONNOUSERSITE: '1'
  })
  delete env.PYTHONHOME
  delete env.PYTHONPATH
  delete env.VIRTUAL_ENV

  async function run(
    command: string,
    args: string[],
    signal: AbortSignal,
    { timeout = 15 * 60_000, reportOutput, env: overrides }: BootstrapCommandOptions = {}
  ): Promise<string> {
    try {
      const execution = exec(command, args, {
        cwd: appRoot,
        env: { ...env, ...overrides },
        signal,
        timeout,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true
      })
      if (reportOutput) {
        const { stdout, stderr } = execution.child
        for (const input of [stdout, stderr]) {
          if (!input) continue
          createInterface({ input, crlfDelay: Infinity }).on('line', (line) => {
            const message = cleanSetupOutput(line)
            if (message && !signal.aborted) reportOutput(message)
          })
        }
      }
      const { stdout } = await execution
      return stdout.trim()
    } catch (error) {
      signal.throwIfAborted()
      const failure = error as Error & { stderr?: string }
      const details = cleanSetupOutput(failure.stderr?.trim() || failure.message)
      throw new Error(details.slice(-3000), {
        cause: error
      })
    }
  }

  async function metadata(): Promise<string> {
    return JSON.stringify({
      appRoot,
      platform,
      pythonVersion,
      ravenVersion,
      uvVersion,
      requirements: sha256(await readFile(requirementsPath))
    })
  }

  async function validateInterpreter(signal: AbortSignal): Promise<void> {
    const output = await run(
      python,
      [
        '-I',
        '-B',
        '-c',
        [
          'import sys, json',
          'from importlib.metadata import version',
          'from importlib.util import find_spec',
          'assert sys.implementation.name == "cpython"',
          'assert all(find_spec(name) for name in ("nraven", "uvicorn", "fastapi", "python_multipart"))',
          'print(json.dumps([".".join(map(str, sys.version_info[:3])), version("noomexai-raven"), sys.base_prefix]))'
        ].join('\n')
      ],
      signal,
      { timeout: 15_000 }
    )
    const [installedPython, installedRaven, prefix] = JSON.parse(output) as [string, string, string]
    const basePath = relative(await realpath(base), await realpath(prefix))
    if (
      installedPython !== pythonVersion ||
      installedRaven !== ravenVersion ||
      !basePath ||
      basePath.startsWith('..') ||
      isAbsolute(basePath)
    ) {
      throw new Error('The virtual environment is linked to a different Python installation.')
    }
  }

  async function readyInterpreter(signal: AbortSignal): Promise<string | undefined> {
    try {
      if (!(await localDirectory(root)) || !(await localDirectory(environment))) return
      if ((await readFile(readyFile, 'utf8')) !== (await metadata())) return
      await validateInterpreter(signal)
      return python
    } catch {
      signal.throwIfAborted()
      return undefined
    }
  }

  async function installUv(signal: AbortSignal): Promise<string> {
    if (!release) throw new Error(`Setup is unavailable for ${process.platform} (${process.arch}).`)
    const [target, expected] = release
    const installed = join(root, `uv-${uvVersion}-${target}`)
    const executable = (path: string): string => {
      const topLevel = join(path, uvName)
      return existsSync(topLevel) ? topLevel : join(path, `uv-${target}`, uvName)
    }
    const check = async (path: string): Promise<boolean> =>
      (await run(executable(path), ['--version'], signal, { timeout: 15_000 })).split(/\s+/)[1] ===
      uvVersion
    if (await localDirectory(installed)) {
      if (await check(installed).catch(() => false)) return executable(installed)
      signal.throwIfAborted()
      await rm(installed, { recursive: true, force: true, maxRetries: 3 })
    }

    const work = await mkdtemp(join(root, '.uv-download-'))
    try {
      const name = `uv-${target}.${windows ? 'zip' : 'tar.gz'}`
      const archive = join(work, name)
      const payload = join(work, 'payload')
      const response = await net.fetch(
        `https://github.com/astral-sh/uv/releases/download/${uvVersion}/${name}`,
        {
          signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)])
        }
      )
      if (!response.ok) throw new Error(`The uv download failed with HTTP ${response.status}.`)
      const bytes = Buffer.from(await response.arrayBuffer())
      if (sha256(bytes) !== expected)
        throw new Error('The uv download did not match its expected SHA-256 checksum.')
      await mkdir(payload)
      await writeFile(archive, bytes)
      await run(windows ? 'tar.exe' : 'tar', ['-xf', archive, '-C', payload], signal, {
        timeout: 30_000
      })
      if (!(await check(payload)))
        throw new Error('The downloaded uv executable has the wrong version.')
      await rename(payload, installed)
      return executable(installed)
    } finally {
      await rm(work, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined)
    }
  }

  return {
    paths,
    hasPreviousSetup: (): boolean => existsSync(environment),
    readyInterpreter,
    async install(signal, update, reportOutput, reportPackage, reportProgress): Promise<string> {
      const existing = await readyInterpreter(signal)
      if (existing) return existing
      await localDirectory(root)
      await mkdir(root, { recursive: true })
      await localDirectory(base)
      await localDirectory(env.UV_CACHE_DIR!)
      update('uv')
      const uv = await installUv(signal)
      update('python')
      await run(uv, ['python', 'install', `cpython@${pythonVersion}`, '--no-bin'], signal, {
        reportOutput
      })
      const basePython = await run(
        uv,
        ['python', 'find', '--managed-python', '--no-python-downloads', `cpython@${pythonVersion}`],
        signal
      )
      update('environment')
      if (await localDirectory(environment)) {
        await rm(environment, { recursive: true, force: true, maxRetries: 3 })
      }
      await run(uv, ['venv', '--python', basePython, '--no-project', environment], signal, {
        reportOutput
      })
      update('packages')
      await localDirectory(downloads)
      await installLockedPackages({
        uv,
        python,
        runtime: root,
        wheels: downloads,
        requirements: requirementsPath,
        signal,
        run: (command, args, options) => run(command, args, signal, options),
        reportOutput,
        reportPackage,
        reportProgress
      })
      await validateInterpreter(signal)
      await writeFile(readyFile, await metadata(), 'utf8')
      return python
    }
  }
}
