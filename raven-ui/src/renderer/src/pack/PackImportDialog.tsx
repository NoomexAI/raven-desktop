import { useEffect, useState } from 'react'
import type { PackCatalog, PackConflicts, PackPreview } from '../../../shared/pack'
import { ResourceCreationDialog } from '../components/ResourceCreationDialog'
import { ModelSelect } from '../components/ModelSelect'
import { errorMessage } from '../backend/errorMessage'

export function PackImportDialog({
  preview,
  catalog,
  onClose,
  onImported
}: {
  preview: PackPreview
  catalog: PackCatalog
  onClose: () => void
  onImported: (text: string) => void
}): React.JSX.Element {
  const [target, setTarget] = useState(catalog.activeId)
  const [name, setName] = useState('')
  const [copyRuntime, setCopyRuntime] = useState(false)
  const [conflicts, setConflicts] = useState<PackConflicts>()
  const [policy, setPolicy] = useState<'skip' | 'rename' | 'replace'>('rename')
  const [force, setForce] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const newProfile = target === 'new'
  useEffect(() => {
    let current = true
    // Even a new profile shares the app's custom theme library.
    void window.api.getPackConflicts(preview.token, newProfile ? catalog.activeId : target).then(
      (result) => {
        if (current)
          setConflicts(newProfile ? { ...result, knowledges: [], conversations: [] } : result)
      },
      (failure) => {
        if (current) setError(errorMessage(failure))
      }
    )
    return () => {
      current = false
    }
  }, [preview.token, target, newProfile, catalog.activeId])
  const collisions = (conflicts?.knowledges.length ?? 0) + (conflicts?.conversations.length ?? 0)
  async function submit(): Promise<void> {
    setBusy(true)
    setError('')
    try {
      const result = await window.api.importPack({
        token: preview.token,
        profileId: target,
        ...(newProfile ? { newProfileName: name.trim(), copyRuntimeSettings: copyRuntime } : {}),
        force,
        themePolicy: policy
      })
      if (result)
        onImported(
          `Imported into ${result.profileName}.${result.jsonFolder ? ` JSON files: ${result.jsonFolder}.` : ''}${result.backup ? ` Backup: ${result.backup}` : ''}`
        )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ResourceCreationDialog title="Import Raven pack" creating={busy} onClose={onClose}>
      <div className="pack-import">
        <p>
          <strong>{preview.name}</strong>
        </p>
        <p className="pack-muted">
          From {preview.sourceProfile} · {new Date(preview.createdAt).toLocaleString()} ·{' '}
          {(preview.bytes / 1024 / 1024).toFixed(1)} MB unpacked
        </p>
        <div className="pack-preview" aria-label="Pack contents">
          {[
            ['Knowledges', preview.knowledges.map((r) => r.label)],
            ['Conversations', preview.conversations.map((r) => `${r.label} · ${r.id}`)],
            ['Custom themes', preview.themes.map((r) => r.label)],
            ['JSON files', preview.json]
          ].map(([title, items]) => (
            <section key={title as string}>
              <h3>
                {title} <span>{(items as string[]).length}</span>
              </h3>
              {(items as string[]).length ? (
                <ul>
                  {(items as string[]).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="pack-muted">None</p>
              )}
            </section>
          ))}
        </div>
        <fieldset disabled={busy} className="pack-import__choices">
          <ModelSelect
            label="Import data into"
            value={target}
            options={[
              ...catalog.profiles.map((p) => ({ value: p.id, label: p.name })),
              { value: 'new', label: 'Create a new profile…' }
            ]}
            onChange={(id) => {
              setTarget(id)
              setConflicts(undefined)
              setForce(false)
              setError('')
            }}
          />
          {newProfile && (
            <>
              <label className="pack-name">
                Profile name
                <input
                  autoComplete="off"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="pack-import__checkbox">
                <input
                  type="checkbox"
                  checked={copyRuntime}
                  onChange={(event) => setCopyRuntime(event.target.checked)}
                />
                Copy runtime settings from the current profile
              </label>
            </>
          )}
          {conflicts && collisions > 0 && (
            <div className="pack-warning" role="status">
              <strong>Existing data would be replaced</strong>
              <ul>
                {conflicts.knowledges.map((n) => (
                  <li key={`k-${n}`}>Knowledge: {n}</li>
                ))}
                {conflicts.conversations.map((id) => (
                  <li key={`c-${id}`}>Conversation: {id}</li>
                ))}
              </ul>
              <p>
                Choose a different profile or create a new one to keep both copies. Replacing data
                may break current scopes and references.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={force}
                  onChange={(e) => setForce(e.target.checked)}
                />
                Force import with a backup
              </label>
            </div>
          )}
          {!!preview.themes.length && (
            <>
              <ModelSelect
                label="Theme name conflicts"
                value={policy}
                options={[
                  { value: 'rename', label: 'Import with a new name' },
                  { value: 'skip', label: 'Skip matching themes' },
                  { value: 'replace', label: 'Replace matching custom themes' }
                ]}
                onChange={setPolicy}
              />
              {!!conflicts?.themes.length && (
                <p className="pack-muted">
                  Matching:{' '}
                  {conflicts.themes
                    .map((t) => `${t.label}${t.builtIn ? ' (built-in, cannot replace)' : ''}`)
                    .join(', ')}
                  .
                </p>
              )}
              <p className="pack-muted">
                Themes are added to the app. Your theme mode, selection, and weight stay as they
                are. Built-in name conflicts are renamed when replacing custom themes.
              </p>
            </>
          )}
        </fieldset>
        {(preview.knowledges.length > 0 || preview.conversations.length > 0) && (
          <p className="pack-muted">
            Running work must finish first. The backend briefly restarts. Importing into the active
            profile closes workspace tabs. Conversations with missing scope resources remain
            read-only.
          </p>
        )}
        {error && (
          <p className="pack-error" role="alert">
            {error}
          </p>
        )}
        <div className="pack-actions">
          <button className="pack-button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            className="pack-button pack-button--primary"
            aria-busy={busy}
            disabled={
              busy || !conflicts || (collisions > 0 && !force) || (newProfile && !name.trim())
            }
            onClick={() => void submit()}
          >
            {busy && <span className="status-bar__activity" aria-hidden="true" />}
            {busy ? 'Importing…' : 'Import pack'}
          </button>
        </div>
      </div>
    </ResourceCreationDialog>
  )
}
