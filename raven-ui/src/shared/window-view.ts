export const windowViewChannels = {
  change: 'desktop:window-view:change',
  fullScreen: 'desktop:window-view:full-screen',
  fullScreenChanged: 'desktop:window-view:full-screen-changed'
} as const

export type WindowViewAction = 'zoom-in' | 'zoom-reset' | 'zoom-out' | 'toggle-full-screen'

export interface WindowViewApi {
  changeWindowView(action: WindowViewAction): Promise<void>
  getWindowFullScreen(): Promise<boolean>
  onWindowFullScreenChanged(listener: (fullScreen: boolean) => void): () => void
}
