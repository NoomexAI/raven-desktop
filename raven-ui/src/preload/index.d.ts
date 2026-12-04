import { ElectronAPI } from '@electron-toolkit/preload'
import type { BackendApi } from '../shared/backend'
import type { BootstrapApi } from '../shared/bootstrap'

declare global {
  interface Window {
    electron: ElectronAPI
    api: BackendApi
    bootstrap: BootstrapApi
  }
}
