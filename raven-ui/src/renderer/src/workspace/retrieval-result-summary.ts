import {
  retrievalMethods,
  type ReconstructedFile,
  type RetrievalInput,
  type RetrievalResult
} from '../../../shared/retrieval'
import { resultExcerpt } from './result-summary'

function count(value: number, name: string): string {
  return `${value} ${name}${value === 1 ? '' : 's'}`
}

export function retrievalResultSummary(
  result: RetrievalResult,
  input?: RetrievalInput
): { title: string; description: string } {
  const files = new Set(
    result.sections.map((section) => JSON.stringify([section.knowledge_name, section.file_name]))
  )
  return {
    title: resultExcerpt(
      input?.query ? `Retrieved sections for “${input.query}”` : 'Retrieved document sections',
      150
    ),
    description: resultExcerpt(
      [
        `${count(result.sections.length, 'section')} across ${count(files.size, 'file')}`,
        input ? `${retrievalMethods[input.method]} retrieval` : '',
        result.agreement
      ]
        .filter(Boolean)
        .join(' · '),
      150
    )
  }
}

export function reconstructionResultSummary(files: readonly ReconstructedFile[]): {
  title: string
  description: string
} {
  const names = files.slice(0, 2).map((file) => `${file.knowledge_name} / ${file.file_name}`)
  const selected = files.reduce(
    (sum, file) => sum + file.sections.filter((section) => section.highlighted).length,
    0
  )
  return {
    title: resultExcerpt(
      names.length
        ? `Reconstructed ${names.join(', ')}${files.length > 2 ? ` and ${files.length - 2} more files` : ''}`
        : 'Reconstructed source files',
      150
    ),
    description: `${count(files.length, 'source file')} · ${count(selected, 'selected section')}`
  }
}
