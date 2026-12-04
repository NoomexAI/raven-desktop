import { pythonVersion, ravenVersion, type BootstrapState } from '../shared/bootstrap'
import { getBootstrapDirectories } from './bootstrap'

export function createBootstrapPreview(install: string): BootstrapState {
  const { paths } = getBootstrapDirectories(install)
  const wheel = `noomexai_raven-${ravenVersion}-py3-none-any.whl`
  return {
    stage: 'packages',
    repair: false,
    paths,
    startedAt: Date.now(),
    output: [
      'Setup preview. No installation is running.',
      `Installed CPython ${pythonVersion}`,
      'Created the virtual environment',
      `Downloading ${wheel}`
    ],
    download: {
      filename: wheel,
      received: 768 * 1024,
      total: 2 * 1024 ** 2,
      bytesPerSecond: 256 * 1024
    }
  }
}
