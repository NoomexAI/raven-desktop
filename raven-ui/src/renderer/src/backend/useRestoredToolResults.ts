import { useEffect, useState } from 'react'
import type { RetrievalWorkspace, RetrievalOperation } from '../../../shared/retrieval'
import { useToolState } from '../workspace/tool-state-context'
import { restoreToolResults } from '../workspace/restore-tool-results'
import { errorMessage } from './errorMessage'

export function useRestoredToolResults(
  connected: boolean,
  live?: RetrievalWorkspace
): {
  workspace: RetrievalWorkspace
  restored?: Awaited<ReturnType<typeof restoreToolResults>>
  loading: boolean
  warnings: string[]
} {
  const { state, update } = useToolState()
  const [saved] = useState(state)
  const [result, setResult] = useState<Awaited<ReturnType<typeof restoreToolResults>>>()
  const [error, setError] = useState('')
  const hasSaved = !!(saved.retrieval || saved.reconstruction || saved.find)
  useEffect(() => {
    if (!connected || !hasSaved) return
    const controller = new AbortController()
    void restoreToolResults(window.api, saved, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setResult(value)
      },
      (failure) => {
        if (!controller.signal.aborted) setError(errorMessage(failure))
      }
    )
    return () => controller.abort()
  }, [connected, saved, hasSaved])
  useEffect(() => {
    const retrieval = live?.retrieval
    if (retrieval?.status === 'completed' && retrieval.result)
      update({
        retrieval: {
          input: retrieval.input,
          agreement: retrieval.result.agreement,
          sections: retrieval.result.sections.map(
            ({ knowledge_name, file_name, section_id, sources }) => ({
              knowledge_name,
              file_name,
              section_id,
              sources
            })
          )
        }
      })
    const reconstruction = live?.reconstruction
    if (reconstruction?.status === 'completed' && reconstruction.files)
      update({
        reconstruction: reconstruction.files.map((file) => ({
          knowledge_name: file.knowledge_name,
          file_name: file.file_name,
          navigation_type: file.navigation_type,
          sections: file.sections.map(({ section_id, highlighted }) => ({
            section_id,
            highlighted
          }))
        }))
      })
  }, [live, update])
  const completed = (kind: RetrievalOperation['kind']): RetrievalOperation => ({
    id: `restored:${kind}`,
    kind,
    status: 'completed',
    cancelling: false
  })
  return {
    workspace: {
      tabId: live?.tabId ?? 'restored',
      retrieval:
        live?.retrieval ??
        (result?.retrieval
          ? { ...completed('retrieval'), result: result.retrieval, input: saved.retrieval?.input }
          : undefined),
      reconstruction:
        live?.reconstruction ??
        (result?.files ? { ...completed('reconstruction'), files: result.files } : undefined)
    },
    restored: result,
    loading: connected && hasSaved && !result && !error,
    warnings: [...(result?.warnings ?? []), ...(error ? [error] : [])]
  }
}
