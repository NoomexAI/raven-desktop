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
    packageProgress: { ready: 2, total: 3 },
    activity: [
      {
        kind: 'output',
        lines: [
          'Setup preview. No installation is running.',
          `Installed CPython ${pythonVersion}`,
          'Created the virtual environment'
        ]
      },
      {
        kind: 'package',
        name: 'anyio==4.13.0',
        status: 'cached',
        lines: ['File was already downloaded anyio-4.13.0-py3-none-any.whl']
      },
      {
        kind: 'package',
        name: 'packaging==26.2',
        status: 'downloaded',
        lines: ['Collecting packaging==26.2', 'Downloading packaging-26.2-py3-none-any.whl'],
        download: { filename: 'packaging-26.2-py3-none-any.whl', received: 100_728, total: 100_728 }
      },
      {
        kind: 'package',
        name: `noomexai-raven==${ravenVersion}`,
        status: 'downloading',
        lines: [`Collecting noomexai-raven==${ravenVersion}`, `Downloading ${wheel}`],
        download: {
          filename: wheel,
          received: 768 * 1024,
          total: 2 * 1024 ** 2,
          bytesPerSecond: 256 * 1024
        }
      }
    ]
  }
}
