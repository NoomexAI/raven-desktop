import { useEffect, useState, type FormEvent } from 'react'
import type { ProfileSnapshot } from '../../../shared/profiles'
import { errorMessage } from '../backend/errorMessage'
import { ProfileDetails } from './ProfileDetails'
import './profiles-page.css'

export function ProfilesPage(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<ProfileSnapshot>()
  const [name, setName] = useState('')
  const [copyRuntime, setCopyRuntime] = useState(false)
  const [creating, setCreating] = useState(false)
  const [switching, setSwitching] = useState<string>()
  const [error, setError] = useState('')
  const [previewId, setPreviewId] = useState<string>()
  const preview =
    snapshot?.profiles.find((profile) => profile.id === previewId) ??
    snapshot?.profiles.find((profile) => profile.id === snapshot.activeId)
  useEffect(() => {
    if (switching) return
    let current = true
    const load = (): void => {
      void window.api.getProfiles().then(
        (value) => {
          if (current) setSnapshot(value)
        },
        (failure) => {
          if (current) setError(errorMessage(failure))
        }
      )
    }
    load()
    const interval = window.setInterval(load, 2000)
    return () => {
      current = false
      window.clearInterval(interval)
    }
  }, [switching])
  async function create(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (creating || switching || !name.trim()) return
    setCreating(true)
    setError('')
    try {
      setSnapshot(await window.api.createProfile(name.trim(), copyRuntime))
      setName('')
      setCopyRuntime(false)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setCreating(false)
    }
  }
  async function select(id: string): Promise<void> {
    if (switching || creating) return
    setSwitching(id)
    setError('')
    try {
      await window.api.switchProfile(id)
    } catch (failure) {
      setError(errorMessage(failure))
      setSwitching(undefined)
    }
  }
  return (
    <main className="workspace profiles-page" aria-labelledby="profiles-title">
      <div className="profiles-page__content">
        <header>
          <h1 id="profiles-title">Profiles</h1>
          <p>Keep separate libraries and conversations in local profiles.</p>
        </header>
        {error && (
          <p className="profiles-page__error" role="alert">
            {error}
          </p>
        )}
        <section aria-label="Available profiles">
          <h2>Your profiles</h2>
          <p className="profiles-page__hint">
            Switching refreshes the workspace and closes open tabs and unsent drafts. Electron and
            the backend keep running. Appearance stays shared; model configuration belongs to each
            profile.
          </p>
          {snapshot?.switchBlockedReason && (
            <p className="profiles-page__hint" role="status">
              {snapshot.switchBlockedReason}
            </p>
          )}
          {!snapshot && <p className="profiles-page__hint">Loading profiles…</p>}
          <ul className="profiles-page__list">
            {snapshot?.profiles.map((profile) => (
              <li
                key={profile.id}
                tabIndex={0}
                aria-label={`View details for ${profile.name}`}
                data-selected={preview?.id === profile.id}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setPreviewId(profile.id)
                  }
                }}
                onClick={() => setPreviewId(profile.id)}
              >
                <div className="profiles-page__identity">
                  <strong>{profile.name}</strong>
                </div>
                {snapshot.activeId === profile.id ? (
                  <span className="profiles-page__active">Active</span>
                ) : (
                  <button
                    type="button"
                    disabled={!!switching || creating || !!snapshot.switchBlockedReason}
                    onClick={() => void select(profile.id)}
                  >
                    {switching === profile.id ? 'Switching…' : 'Switch profile'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="create-profile-title">
          <h2 id="create-profile-title">Create profile</h2>
          <form onSubmit={(event) => void create(event)}>
            <label className="profiles-page__field">
              <span>Profile name</span>
              <input
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Research"
                disabled={creating || !!switching}
              />
            </label>
            <label className="profiles-page__checkbox">
              <input
                type="checkbox"
                checked={copyRuntime}
                onChange={(event) => setCopyRuntime(event.target.checked)}
                disabled={creating || !!switching}
              />
              Copy runtime settings from the current profile
            </label>
            <p className="profiles-page__hint">
              Your new profile starts with an empty library and no conversations. Leave unchecked to
              use Raven’s runtime defaults.
            </p>
            <div className="profiles-page__actions">
              <button type="submit" disabled={creating || !!switching || !name.trim()}>
                {creating ? 'Creating…' : 'Create profile'}
              </button>
            </div>
          </form>
        </section>
      </div>
      <ProfileDetails profile={preview} active={preview?.id === snapshot?.activeId} />
    </main>
  )
}
