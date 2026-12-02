import { Check } from '@icon-monks/react/icons/Check'
import { DotsThreeVertical } from '@icon-monks/react/icons/DotsThreeVertical'
import { Plus } from '@icon-monks/react/icons/Plus'
import { StackPlus } from '@icon-monks/react/icons/StackPlus'
import { Tag } from '@icon-monks/react/icons/Tag'
import { User } from '@icon-monks/react/icons/User'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import {
  defaultProfileId,
  type Profile,
  type ProfileResourceCounts,
  type ProfileSnapshot
} from '../../../shared/profiles'
import { errorMessage } from '../backend/errorMessage'
import { ProfileDetails } from './ProfileDetails'
import { ProfileResourceTotals } from './ProfileResourceTotals'
import { ProfileActionsMenu } from './ProfileActionsMenu'
import { ResourceCreationDialog } from './ResourceCreationDialog'
import { UiIcon } from './UiIcon'
import { isEditMenuTarget } from './edit-menu-target'
import './profiles-page.css'

export function ProfilesPage(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<ProfileSnapshot>()
  const [resourceCounts, setResourceCounts] = useState<Record<string, ProfileResourceCounts>>({})
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [copyRuntime, setCopyRuntime] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [switching, setSwitching] = useState<string>()
  const [error, setError] = useState('')
  const [previewId, setPreviewId] = useState<string>()
  const [menu, setMenu] = useState<{ profile: Profile; x: number; y: number }>()
  const [action, setAction] = useState<{ kind: 'rename' | 'delete'; profile: Profile }>()
  const [actionName, setActionName] = useState('')
  const [actionError, setActionError] = useState('')
  const [mutating, setMutating] = useState(false)
  const listHeading = useRef<HTMLHeadingElement>(null)
  const profileList = useRef<HTMLUListElement>(null)
  const createButton = useRef<HTMLButtonElement>(null)
  const createSection = useRef<HTMLElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const busy = creating || !!switching || mutating
  const closeMenu = useCallback(() => setMenu(undefined), [])
  const preview =
    snapshot?.profiles.find((profile) => profile.id === previewId) ??
    snapshot?.profiles.find((profile) => profile.id === snapshot.activeId)
  useEffect(() => {
    if (switching || mutating) return
    let current = true
    let revision = 0
    let loadingCounts = false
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
      if (!loadingCounts) {
        loadingCounts = true
        void window.api
          .getProfileResourceCounts()
          .then(
            (counts) => {
              if (current && requestRevision === revision) setResourceCounts(counts)
            },
            () => {
              // Keep the previous counts during pack operations and profile changes.
            }
          )
          .finally(() => {
            loadingCounts = false
          })
      }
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
  useLayoutEffect(() => {
    if (!createOpen || creating) return
    createSection.current?.scrollTo({ top: 0 })
    nameInput.current?.focus({ preventScroll: true })
  }, [createOpen, creating])

  useEffect(() => {
    if (!createOpen || creating) return

    function dismiss(event: Event): void {
      const target = event.target
      if (
        target instanceof Node &&
        !isEditMenuTarget(target) &&
        !createSection.current?.contains(target) &&
        !createButton.current?.contains(target)
      )
        setCreateOpen(false)
    }
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss)
    }
  }, [createOpen, creating])

  function closeCreate(): void {
    setCreateOpen(false)
    createButton.current?.focus()
  }

  async function create(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (busy || !name.trim()) return
    setCreating(true)
    setCreateError('')
    try {
      setSnapshot(await window.api.createProfile(name.trim(), copyRuntime))
      setName('')
      setCopyRuntime(false)
      closeCreate()
    } catch (failure) {
      setCreateError(errorMessage(failure))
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
  function openMenu(profile: Profile, x: number, y: number): void {
    if (busy) return
    setPreviewId(profile.id)
    setMenu({ profile, x, y })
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
        <div className="profiles-page__main">
          <header className="profiles-page__header">
            <span className="profiles-page__avatar">
              <UiIcon name="layers" size={28} weight="regular" />
            </span>
            <div>
              <h1 id="profiles-title">Profiles</h1>
              <p>Keep separate libraries, conversations, and runtime settings in local profiles.</p>
            </div>
          </header>
          <nav className="profiles-page__jump" aria-label="Profiles page sections">
            <button
              type="button"
              onClick={() => {
                profileList.current?.scrollTo({ top: 0 })
                listHeading.current?.focus({ preventScroll: true })
              }}
            >
              <UiIcon name="layers" />
              Your profiles
            </button>
            <button
              ref={createButton}
              type="button"
              aria-controls="create-profile-section"
              aria-expanded={createOpen}
              onClick={() => {
                if (!busy) setCreateOpen((open) => !open)
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Create profile
            </button>
          </nav>
          {error && (
            <p className="profiles-page__error" role="alert">
              {error}
            </p>
          )}
          <section className="profiles-page__catalog" aria-labelledby="profile-list-title">
            <h2 id="profile-list-title" ref={listHeading} tabIndex={-1}>
              Your profiles
              {snapshot && <span className="profiles-page__count">{snapshot.profiles.length}</span>}
            </h2>
            {snapshot?.switchBlockedReason && (
              <p className="profiles-page__hint" role="status">
                {snapshot.switchBlockedReason}
              </p>
            )}
            {!snapshot && !error && <p className="profiles-page__hint">Loading profiles…</p>}
            <ul ref={profileList} className="profiles-page__list">
              {snapshot?.profiles.map((profile) => {
                const active = snapshot.activeId === profile.id
                const selected = preview?.id === profile.id
                return (
                  <li
                    className="profiles-page__card"
                    key={profile.id}
                    data-selected={selected}
                    onContextMenu={(event) => {
                      event.preventDefault()
                      const bounds = event.currentTarget.getBoundingClientRect()
                      openMenu(
                        profile,
                        event.clientX || bounds.left,
                        event.clientY || bounds.bottom
                      )
                    }}
                  >
                    <button
                      className="profiles-page__card-select"
                      type="button"
                      aria-label={`View details for ${profile.name}`}
                      aria-pressed={selected}
                      onClick={() => setPreviewId(profile.id)}
                    >
                      <span className="profiles-page__avatar">
                        <User size={24} aria-hidden="true" />
                      </span>
                      <span className="profiles-page__identity">
                        <strong>{profile.name}</strong>
                        {profile.id === defaultProfileId && (
                          <span className="profiles-page__subtitle">Main workspace</span>
                        )}
                        <ProfileResourceTotals counts={resourceCounts[profile.id]} variant="card" />
                      </span>
                    </button>
                    <div className="profiles-page__card-actions">
                      {active ? (
                        <span className="profiles-page__active">
                          <Check size={14} aria-hidden="true" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="profiles-page__switch"
                          data-tooltip="Switching closes open tabs and unsent drafts."
                          disabled={busy || !!snapshot.switchBlockedReason}
                          onClick={() => void select(profile.id)}
                        >
                          {switching === profile.id ? 'Switching…' : 'Switch profile'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="profiles-page__icon-button"
                        aria-label={`Actions for ${profile.name}`}
                        aria-haspopup="menu"
                        aria-expanded={menu?.profile.id === profile.id}
                        data-tooltip="Profile actions"
                        disabled={busy}
                        onClick={(event) => {
                          const bounds = event.currentTarget.getBoundingClientRect()
                          openMenu(profile, bounds.left, bounds.bottom + 4)
                        }}
                      >
                        <DotsThreeVertical size={18} weight="bold" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
        <section
          id="create-profile-section"
          ref={createSection}
          aria-labelledby="create-profile-title"
          hidden={!createOpen}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || creating) return
            event.preventDefault()
            closeCreate()
          }}
        >
          <header className="profiles-page__section-header">
            <StackPlus size={21} aria-hidden="true" />
            <div>
              <h2 id="create-profile-title">Create profile</h2>
              <p>Start a new workspace with its own library, conversations, and settings.</p>
            </div>
          </header>
          {createError && (
            <p className="profiles-page__error" role="alert">
              {createError}
            </p>
          )}
          <form className="profiles-page__form" onSubmit={(event) => void create(event)}>
            <label className="profiles-page__field">
              <span className="profiles-page__field-title">Profile name</span>
              <span className="profiles-page__input">
                <Tag size={16} aria-hidden="true" />
                <input
                  ref={nameInput}
                  required
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Research, Writing, Experiments"
                  disabled={busy}
                />
              </span>
            </label>
            <fieldset className="profiles-page__options">
              <legend className="profiles-page__field-title">Options</legend>
              <label className="profiles-page__checkbox">
                <input
                  type="checkbox"
                  checked={copyRuntime}
                  onChange={(event) => setCopyRuntime(event.target.checked)}
                  disabled={busy}
                  aria-describedby="profile-runtime-hint"
                />
                <span>Copy runtime settings from the current profile</span>
              </label>
              <p id="profile-runtime-hint" className="profiles-page__hint">
                Leave unchecked to use Raven’s runtime defaults.
              </p>
            </fieldset>
            <div className="profiles-page__actions">
              <button type="submit" disabled={busy || !name.trim()}>
                <Plus size={16} aria-hidden="true" />
                {creating ? 'Creating…' : 'Create profile'}
              </button>
            </div>
          </form>
        </section>
      </div>
      <ProfileDetails
        key={preview?.id}
        profile={preview}
        counts={preview && resourceCounts[preview.id]}
        active={preview?.id === snapshot?.activeId}
      />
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
