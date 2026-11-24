import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import type { PackCatalog, PackJsonFile, PackPreview, PackSelection } from '../../../shared/pack'
import { errorMessage } from '../backend/errorMessage'

export type PackWorkspace = {
  catalog?: PackCatalog
  selection: PackSelection
  setSelection: Dispatch<SetStateAction<PackSelection>>
  attachments: PackJsonFile[]
  preview?: PackPreview
  busy: boolean
  error: string
  message: string
  refresh(): Promise<void>
  addJson(): Promise<void>
  export(): Promise<void>
  open(): Promise<void>
  closePreview(): void
  imported(text: string): void
}
export function usePack(connected: boolean): PackWorkspace {
  const [catalog, setCatalog] = useState<PackCatalog>()
  const [selection, setSelection] = useState<PackSelection>({
    knowledges: [],
    conversations: [],
    themes: [],
    json: []
  })
  const [attachments, setAttachments] = useState<PackJsonFile[]>([])
  const [preview, setPreview] = useState<PackPreview>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const refresh = useCallback(async () => {
    try {
      setCatalog(await window.api.getPackCatalog())
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }, [])
  useEffect(
    () =>
      window.api.onProfilesChanged((snapshot) => {
        setCatalog((previous) =>
          previous
            ? { ...previous, profiles: snapshot.profiles, activeId: snapshot.activeId }
            : previous
        )
      }),
    []
  )
  useEffect(() => {
    if (!connected || busy) return
    let current = true
    void window.api.getPackCatalog().then(
      (result) => {
        if (current) setCatalog(result)
      },
      (failure) => {
        if (current) setError(errorMessage(failure))
      }
    )
    return () => {
      current = false
    }
  }, [connected, busy])
  async function action(run: () => Promise<void>): Promise<void> {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await run()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return {
    catalog,
    selection,
    setSelection,
    attachments,
    preview,
    busy,
    error,
    message,
    refresh,
    addJson: () =>
      action(async () => {
        const files = await window.api.pickPackJson()
        setAttachments((previous) => [...previous, ...files])
        setSelection((previous) => ({
          ...previous,
          json: [...previous.json, ...files.map((f) => f.id)]
        }))
      }),
    export: () =>
      action(async () => {
        const path = await window.api.exportPack(selection)
        if (path) setMessage(`Saved to ${path}`)
      }),
    open: () =>
      action(async () => {
        setPreview(await window.api.previewPack())
      }),
    closePreview: () => {
      if (preview) void window.api.discardPack(preview.token).catch(() => {})
      setPreview(undefined)
    },
    imported: (text: string) => {
      setPreview(undefined)
      setMessage(text)
      void refresh()
    }
  }
}
