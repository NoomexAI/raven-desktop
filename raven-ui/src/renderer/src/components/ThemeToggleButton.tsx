import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '../backend/errorMessage'
import { UiIcon } from './UiIcon'

export function ThemeToggleButton(): React.JSX.Element {
  const [dark, setDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const update = (): void => setDark(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  async function toggle(): Promise<void> {
    if (pending.current) return
    pending.current = true
    setSaving(true)
    setError('')
    try {
      const settings = await window.api.toggleThemeMode()
      setDark(settings.mode === 'dark')
    } catch (failure) {
      setError(`Could not switch theme: ${errorMessage(failure)}. Click to retry.`)
    } finally {
      pending.current = false
      setSaving(false)
    }
  }
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      className="icon-button title-bar__theme-toggle"
      aria-label={error || label}
      data-tooltip={error || label}
      disabled={saving}
      onClick={() => void toggle()}
    >
      <UiIcon name={dark ? 'sun' : 'moon'} size={20} weight="regular" />
    </button>
  )
}
