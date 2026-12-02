export function focusFind(activeTabId: string | undefined): void {
  const leftPanel = document.querySelector(
    '#left-panel[data-open="true"]:not([hidden]):has([data-find-toggle])'
  )
  const tab = activeTabId ? document.getElementById('panel-' + activeTabId) : null
  const scope = leftPanel?.contains(document.activeElement) ? leftPanel : (tab ?? leftPanel)
  const field = scope?.querySelector<HTMLInputElement>('[data-find-field]')
  if (field) {
    field.focus({ preventScroll: true })
    field.select()
  } else {
    scope?.querySelector<HTMLButtonElement>('[data-find-toggle]')?.click()
  }
}
