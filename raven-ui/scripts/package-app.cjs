/* eslint @typescript-eslint/no-require-imports: "off", @typescript-eslint/explicit-function-return-type: "off" -- Node runs this CommonJS entry point directly. */
const { spawnSync } = require('node:child_process')
const {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  rmdirSync
} = require('node:fs')
const { dirname, join, resolve } = require('node:path')
const { version } = require('../package.json')

const platformTargets = { win32: 'win', darwin: 'mac', linux: 'linux' }
const target = platformTargets[process.platform]
const requested = process.argv[2]
const arch = process.arch

if (!target || !['x64', 'arm64'].includes(arch)) {
  console.error('Raven builds support Windows, macOS, and Linux on x64 or ARM64.')
  process.exit(1)
}
if (requested && requested !== target) {
  console.error(
    'This build command targets ' + requested + '. On this host, run npm run build:' + target + '.'
  )
  process.exit(1)
}
if (!process.env.npm_execpath) {
  console.error('Start packaging with npm run package.')
  process.exit(1)
}

const project = resolve(__dirname, '..')
const cache = join(project, 'node_modules', '.cache', 'raven-build')
const temp = join(cache, 'temp')
mkdirSync(temp, { recursive: true })
const env = {
  ...process.env,
  ELECTRON_BUILDER_CACHE: join(cache, 'builder'),
  ELECTRON_CACHE: join(cache, 'electron'),
  TEMP: temp,
  TMP: temp,
  TMPDIR: temp
}

function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: project, env, stdio: 'inherit' })
  if (result.error) console.error(result.error.message)
  return result.status ?? 1
}

const compileStatus = run([process.env.npm_execpath, 'run', 'build'])
if (compileStatus !== 0) process.exit(compileStatus)

const workspace = realpathSync(resolve(project, '..'))
const releaseRoot = join(workspace, 'dist')
mkdirSync(releaseRoot, { recursive: true })
const dist = realpathSync(releaseRoot)
if (dirname(dist) !== workspace) {
  throw new Error('The release folder must be inside the project root.')
}
const staging = mkdtempSync(join(dist, '.raven-package-'))
const electron = join(dirname(require.resolve('electron/package.json')), 'dist')

try {
  const status = run([
    require.resolve('electron-builder/cli.js'),
    '--' + target,
    '--' + arch,
    '--publish',
    'never',
    '-c.directories.output=' + staging,
    '-c.electronDist=' + electron
  ])
  if (status === 0) {
    let artifact = staging
    if (target === 'win') {
      const unpacked = readdirSync(staging, { withFileTypes: true }).find(
        (entry) => entry.isDirectory() && /^win(?:-[\w]+)?-unpacked$/.test(entry.name)
      )
      if (!unpacked || !existsSync(join(staging, unpacked.name, 'raven.exe'))) {
        throw new Error('The Windows package is missing raven.exe.')
      }
      artifact = join(staging, unpacked.name)
    }

    const prefix = ['raven-desktop', version.replaceAll('.', '-'), target, arch].join('-')
    // Reserve a unique release path so rebuilding preserves earlier Raven data.
    const output = mkdtempSync(join(dist, prefix + '-'))
    rmdirSync(output)
    renameSync(artifact, output)
    console.log('Raven build saved to ' + output)
  } else {
    process.exitCode = status
  }
} finally {
  rmSync(staging, { recursive: true, force: true, maxRetries: 3 })
}
