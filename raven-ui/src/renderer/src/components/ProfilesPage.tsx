import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { defaultProfileId, type Profile, type ProfileSnapshot } from '../../../shared/profiles'
import { errorMessage } from '../backend/errorMessage'
import { ProfileDetails } from './ProfileDetails'
import { ProfileActionsMenu } from './ProfileActionsMenu'
import { ResourceCreationDialog } from './ResourceCreationDialog'
import './profiles-page.css'

export function ProfilesPage(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<ProfileSnapshot>()
  const [name, setName] = useState('')
  const [copyRuntime, setCopyRuntime] = useState(false)
  const [creating, setCreating] = useState(false)
  const [switching, setSwitching] = useState<string>()
  const [error, setError] = useState('')
  const [previewId, setPreviewId] = useState<string>()
  const [menu, setMenu] = useState<{ profile: Profile; x: number; y: number }>()
  const [action, setAction] = useState<{ kind: 'rename' | 'delete'; profile: Profile }>()
  const [actionName, setActionName] = useState('')
  const [actionError, setActionError] = useState('')
  const [mutating, setMutating] = useState(false)
  const busy = creating || !!switching || mutating
  const closeMenu = useCallback(() => setMenu(undefined), [])
  const preview =
    snapshot?.profiles.find((profile) => profile.id === previewId) ??
    snapshot?.profiles.find((profile) => profile.id === snapshot.activeId)
  useEffect(() => {
    if (switching || mutating) return
    let current = true
    let revision = 0
    const load = (): void => {
      const requestRevision = revision
      void window.api.getProfiles().then(
        (value) => {
          if (current && requestRevision === revision) setSnapshot(value)
        },
        (failure) => {
          if (current) setError(errorMessage(failure))
        }
      )
    }
    const unsubscribe = window.api.onProfilesChanged((value) => {
      revision++
      if (current)
        setSnapshot((previous) => ({
          ...value,
          switchBlockedReason: previous?.switchBlockedReason
        }))
    })
    load()
    const interval = window.setInterval(load, 2000)
    return () => {
      current = false
      window.clearInterval(interval)
      unsubscribe()
    }
  }, [switching, mutating])
  async function create(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy || !name.trim()) return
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
    if (busy) return
    setSwitching(id)
    setError('')
    try {
      await window.api.switchProfile(id)
    } catch (failure) {
      setError(errorMessage(failure))
      setSwitching(undefined)
    }
  }
  function openAction(kind: 'rename' | 'delete', profile: Profile): void {
    if (busy || profile.id === defaultProfileId) return
    setAction({ kind, profile })
    setActionName(profile.name)
    setActionError('')
  }
  async function applyAction(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (!action || busy) return
    setMutating(true)
    setActionError('')
    try {
      const next =
        action.kind === 'rename'
          ? await window.api.renameProfile(action.profile.id, actionName.trim())
          : await window.api.deleteProfile(action.profile.id)
      setSnapshot(next)
      setAction(undefined)
    } catch (failure) {
      setActionError(errorMessage(failure))
    } finally {
      setMutating(false)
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
                onContextMenu={(event) => {
                  event.preventDefault()
                  if (busy) return
                  event.currentTarget.focus({ preventScroll: true })
                  setPreviewId(profile.id)
                  const bounds = event.currentTarget.getBoundingClientRect()
                  setMenu({
                    profile,
                    x: event.clientX || bounds.left,
                    y: event.clientY || bounds.bottom
                  })
                }}
              >
                <div className="profiles-page__identity">
                  <strong>{profile.name}</strong>
                </div>
                {snapshot.activeId === profile.id ? (
                  <span className="profiles-page__active">Active</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !!snapshot.switchBlockedReason}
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
                disabled={busy}
              />
            </label>
            <label className="profiles-page__checkbox">
              <input
                type="checkbox"
                checked={copyRuntime}
                onChange={(event) => setCopyRuntime(event.target.checked)}
                disabled={busy}
              />
              Copy runtime settings from the current profile
            </label>
            <p className="profiles-page__hint">
              Your new profile starts with an empty library and no conversations. Leave unchecked to
              use Raven’s runtime defaults.
            </p>
            <div className="profiles-page__actions">
              <button type="submit" disabled={busy || !name.trim()}>
                {creating ? 'Creating…' : 'Create profile'}
              </button>
            </div>
          </form>
        </section>
      </div>
      <ProfileDetails profile={preview} active={preview?.id === snapshot?.activeId} />
      {menu && (
        <ProfileActionsMenu
          {...menu}
          disabled={busy}
          onClose={closeMenu}
          onRename={() => openAction('rename', menu.profile)}
          onDelete={() => openAction('delete', menu.profile)}
        />
      )}
      {action && (
        <ResourceCreationDialog
          title={action.kind === 'rename' ? 'Rename profile' : 'Delete profile'}
          creating={mutating}
          onClose={() => setAction(undefined)}
        >
          <form className="profile-action-form" onSubmit={(event) => void applyAction(event)}>
            {action.kind === 'rename' ? (
              <label>
                Profile name
                <input
                  autoFocus
                  required
                  maxLength={80}
                  value={actionName}
                  disabled={mutating}
                  onChange={(event) => setActionName(event.target.value)}
                />
              </label>
            ) : (
              <>
                <p>
                  Delete “{action.profile.name}” and move its library, conversations, and profile
                  settings to the OS trash?
                </p>
                {action.profile.id === snapshot?.activeId && (
                  <p>Raven will switch to Default first and close the current workspace.</p>
                )}
                <p className="profiles-page__hint">
                  The backend briefly restarts to release open files. Models may need to be applied
                  again.
                </p>
                {snapshot?.switchBlockedReason && (
                  <p role="status">{snapshot.switchBlockedReason}</p>
                )}
              </>
            )}
            {actionError && (
              <p className="profiles-page__error" role="alert">
                {actionError}
              </p>
            )}
            <div className="profile-action-form__buttons">
              <button type="button" disabled={mutating} onClick={() => setAction(undefined)}>
                Cancel
              </button>
              <button
                type="submit"
                data-danger={action.kind === 'delete'}
                aria-busy={mutating}
                disabled={
                  busy ||
                  (action.kind === 'rename' ? !actionName.trim() : !!snapshot?.switchBlockedReason)
                }
              >
                {mutating && <span className="status-bar__activity" aria-hidden="true" />}
                {action.kind === 'rename'
                  ? mutating
                    ? 'Saving…'
                    : 'Save'
                  : mutating
                    ? 'Deleting…'
                    : 'Delete profile'}
              </button>
            </div>
          </form>
        </ResourceCreationDialog>
      )}
    </main>
  )
}
