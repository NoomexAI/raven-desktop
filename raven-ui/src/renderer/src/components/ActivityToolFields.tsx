import { useEffect, useState } from 'react'
import type { ActivityInput } from '../../../shared/activities'
import type { Knowledge, KnowledgeFile } from '../../../shared/backend'
import { errorMessage } from '../backend/errorMessage'
import { ModelSelect } from './ModelSelect'

export function ActivityToolFields({
  input,
  connected,
  onChange
}: {
  input: ActivityInput
  connected: boolean
  onChange: (fields: Record<string, unknown>) => void
}): React.JSX.Element {
  const { kind, fields } = input
  const [knowledges, setKnowledges] = useState<Knowledge[]>([])
  const [files, setFiles] = useState<{ knowledge: string; items: KnowledgeFile[] }>({
    knowledge: '',
    items: []
  })
  const [error, setError] = useState('')
  const needsKnowledge = ['list_files', 'list_sections'].includes(kind)
  const needsFile = kind === 'list_sections'
  const knowledge = String(fields.knowledge_name ?? '')
  const change = (key: string, value: unknown): void => onChange({ ...fields, [key]: value })
  useEffect(() => {
    if (!connected || !needsKnowledge) return
    let current = true
    window.api.listKnowledges().then(
      (items) => {
        if (current) {
          setKnowledges(items)
          setError('')
        }
      },
      (failure) => {
        if (current) setError(errorMessage(failure))
      }
    )
    return () => {
      current = false
    }
  }, [connected, needsKnowledge])
  useEffect(() => {
    if (!connected || !needsFile || !knowledge) return
    let current = true
    window.api.listKnowledgeFiles(knowledge).then(
      (items) => {
        if (current) {
          setFiles({ knowledge, items })
          setError('')
        }
      },
      (failure) => {
        if (current) setError(errorMessage(failure))
      }
    )
    return () => {
      current = false
    }
  }, [connected, needsFile, knowledge])
  return (
    <div className="activity-fields">
      {needsKnowledge && (
        <ModelSelect
          label="Knowledge"
          value={knowledge}
          searchable
          placeholder="Choose a knowledge"
          options={knowledges.map((item) => ({ value: item.name, label: item.name }))}
          onChange={(value) => onChange({ ...fields, knowledge_name: value, file_id: '' })}
        />
      )}
      {needsFile && (
        <ModelSelect
          label="File"
          value={String(fields.file_id ?? '')}
          searchable
          placeholder={knowledge ? 'Choose a file' : 'Choose a knowledge first'}
          options={(files.knowledge === knowledge ? files.items : []).map((item) => ({
            value: item.file_id,
            label: item.file_name
          }))}
          onChange={(value) => change('file_id', value)}
        />
      )}
      {kind === 'list_sections' && (
        <>
          <label>
            Limit
            <input
              type="number"
              min={1}
              max={50}
              step={1}
              required
              value={Number(fields.limit ?? 20)}
              onChange={(event) => change('limit', event.currentTarget.valueAsNumber)}
            />
          </label>
          <label>
            After section
            <input
              type="number"
              min={0}
              step={1}
              required
              value={Number(fields.after_section_index ?? 0)}
              onChange={(event) => change('after_section_index', event.currentTarget.valueAsNumber)}
            />
          </label>
          <label className="activity-fields__check">
            <span>Include content</span>
            <input
              type="checkbox"
              checked={Boolean(fields.get_content)}
              onChange={(event) => change('get_content', event.currentTarget.checked)}
            />
          </label>
        </>
      )}
      {kind === 'retrieval' && (
        <>
          <ModelSelect
            label="Method"
            value={String(fields.retrieval_mode ?? 'embedded')}
            options={[
              { value: 'embedded', label: 'Embedded' },
              { value: 'hierarchical', label: 'Hierarchical' },
              { value: 'vector_conditioned', label: 'Vector-conditioned' },
              { value: 'agreement', label: 'Agreement' }
            ]}
            onChange={(value) => change('retrieval_mode', value)}
          />
          <label>
            Query
            <textarea
              required
              rows={3}
              maxLength={32768}
              value={String(fields.query ?? '')}
              onChange={(event) => change('query', event.currentTarget.value)}
            />
          </label>
          <p className="activity-muted">
            Uses this conversation’s saved scope and runtime retrieval settings.
          </p>
        </>
      )}
      {kind === 'reconstruction' && (
        <>
          <label>
            Evidence sections
            <textarea
              rows={5}
              required
              value={
                typeof fields.sections_json === 'string'
                  ? fields.sections_json
                  : JSON.stringify(fields.sections ?? [], null, 2)
              }
              onChange={(event) => change('sections_json', event.currentTarget.value)}
              placeholder="Paste an array of evidence references"
            />
          </label>
          <button
            type="button"
            className="activity-text-button"
            onClick={() => {
              void window.api.openEvidence().then(
                (file) => {
                  if (file)
                    onChange({
                      ...fields,
                      sections: file.document.sections,
                      sections_json: JSON.stringify(file.document.sections, null, 2)
                    })
                },
                (failure) => setError(errorMessage(failure))
              )
            }}
          >
            Load evidence JSON
          </button>
        </>
      )}
      {kind === 'list_knowledges' && (
        <p className="activity-muted">
          Lists the knowledge base and records the action in this conversation.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
