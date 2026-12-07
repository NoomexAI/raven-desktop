/* eslint @typescript-eslint/no-require-imports: "off", @typescript-eslint/explicit-function-return-type: "off" -- Node runs this CommonJS entry point directly. */
const { spawnSync } = require('node:child_process')
const {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  rmdirSync
} = require('node:fs')
const { createRequire } = require('node:module')
const { basename, dirname, join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { version } = require('../package.json')

const platformTargets = { win32: 'win', darwin: 'mac', linux: 'linux' }
const launchers = { win: 'raven.exe', mac: 'Raven.app', linux: 'raven' }
const target = platformTargets[process.platform]
const requested = process.argv[2]
const arch = process.arch

if (!target || !['x64', 'arm64'].includes(arch)) {
  console.error('Raven builds support Windows, macOS, and Linux on x64 or ARM64.')
  process.exit(1)
}
if (requested && requested !== target) {
  console.error(
    `This packaging command targets ${requested}. On this host, run npm run package:${target}.`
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
Object.assign(process.env, {
  ELECTRON_BUILDER_CACHE: join(cache, 'builder'),
  ELECTRON_CACHE: join(cache, 'electron'),
  TEMP: temp,
  TMP: temp,
  TMPDIR: temp
})

function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: project, stdio: 'inherit' })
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
async function packageRelease() {
  const staging = mkdtempSync(join(dist, '.raven-package-'))
  try {
    const electron = join(dirname(require.resolve('electron/package.json')), 'dist')
    const builder = require.resolve('electron-builder')
    const build = join(staging, 'build')
    const status = run([
      process.env.npm_execpath,
      'exec',
      '--offline',
      '--',
      'electron-builder',
      '--' + target,
      '--' + arch,
      '--publish',
      'never',
      '-c.directories.output=' + build,
      '-c.electronDist=' + electron
    ])
    if (status !== 0) {
      process.exitCode = status
      return
    }

    const launcher = launchers[target]
    const unpacked = readdirSync(build, { withFileTypes: true }).find(
      (entry) => entry.isDirectory() && existsSync(join(build, entry.name, launcher))
    )
    if (!unpacked) throw new Error('The ' + target + ' package is missing ' + launcher + '.')

    const prefix = ['raven-desktop', version.replaceAll('.', '-'), target, arch].join('-')
    const folder = mkdtempSync(join(staging, prefix + '-'))
    const artifact = join(build, unpacked.name)
    if (target === 'mac') {
      renameSync(join(artifact, launcher), join(folder, launcher))
    } else {
      rmdirSync(folder)
      renameSync(artifact, folder)
    }

    const archiveName = basename(folder) + '.zip'
    const stagedZip = join(staging, archiveName)
    // Use Electron Builder's ZIP tool with the named release folder as the archive root.
    const builderLib = dirname(createRequire(builder).resolve('app-builder-lib'))
    const { archive } = await import(pathToFileURL(join(builderLib, 'targets/archive.js')).href)
    console.log('Creating ' + archiveName)
    await archive('zip', stagedZip, folder, {
      withoutDir: false,
      preserveSymlinks: target !== 'win'
    })

    const output = join(dist, archiveName)
    copyFileSync(stagedZip, output, constants.COPYFILE_EXCL)
    console.log('Raven build saved to ' + output)
  } finally {
    rmSync(staging, { recursive: true, force: true, maxRetries: 3 })
  }
}

packageRelease().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
