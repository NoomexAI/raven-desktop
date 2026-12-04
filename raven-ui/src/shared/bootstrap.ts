export const bootstrapChannels = {
  get: 'bootstrap:get',
  changed: 'bootstrap:changed',
  retry: 'bootstrap:retry'
} as const

export const pythonVersion = '3.11.18'
export const ravenVersion = '0.2.4'

export const bootstrapStages = [
  'checking',
  'uv',
  'python',
  'environment',
  'packages',
  'backend'
] as const
export type BootstrapStage = (typeof bootstrapStages)[number]

export type BootstrapDownload = {
  filename: string
  received: number
  total: number
  bytesPerSecond?: number
}

export type BootstrapPaths = {
  install: string
  python: string
  environment: string
  downloads: string
  data: string
}

export type BootstrapState = {
  stage: BootstrapStage
  repair: boolean
  paths?: BootstrapPaths
  startedAt?: number
  output?: string[]
  download?: BootstrapDownload
  error?: string
  failureLog?: { text: string; path?: string }
}

export interface BootstrapApi {
  getState(): Promise<BootstrapState>
  onChange(listener: (state: BootstrapState) => void): () => void
  retry(): Promise<void>
}
