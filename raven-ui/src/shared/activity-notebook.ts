export type ActivityNotebookGap = { text: string } & (
  { activityId: string } | { turnId: string } | { agentRunId: string }
)

export type ActivityNotebookLayout = {
  version: 2
  gaps: ActivityNotebookGap[]
  trailingText: string
  view: { allExpanded?: boolean; headersExpanded: boolean; compact: boolean }
}

export function defaultActivityNotebookLayout(): ActivityNotebookLayout {
  return {
    version: 2,
    gaps: [],
    trailingText: '',
    view: { headersExpanded: true, compact: true }
  }
}

export function notebookCommentPrefix(text: string): number {
  return text.startsWith('# ') ? 2 : text.startsWith('#') ? 1 : 0
}

export function notebookCommentText(text: string): string {
  return text.slice(notebookCommentPrefix(text))
}

export function validActivityNotebookLayout(value: unknown): value is ActivityNotebookLayout {
  if (!value || typeof value !== 'object') return false
  const layout = value as ActivityNotebookLayout
  const annotations = (text: unknown): text is string =>
    typeof text === 'string' && text.length <= 100_000 && text === activityAnnotations(text)
  const anchorKey = (gap: ActivityNotebookGap): string | undefined => {
    const refs = ['activityId', 'turnId', 'agentRunId'].flatMap((key) =>
      Object.hasOwn(gap, key) ? [[key, (gap as unknown as Record<string, unknown>)[key]]] : []
    )
    return refs.length === 1 && typeof refs[0][1] === 'string' && /^[\w-]{1,100}$/.test(refs[0][1])
      ? `${refs[0][0]}:${refs[0][1]}`
      : undefined
  }
  return (
    layout.version === 2 &&
    Array.isArray(layout.gaps) &&
    layout.gaps.length <= 10_000 &&
    layout.gaps.every((gap) => gap && Boolean(anchorKey(gap)) && annotations(gap.text)) &&
    new Set(layout.gaps.map(anchorKey)).size === layout.gaps.length &&
    annotations(layout.trailingText) &&
    !!layout.view &&
    (layout.view.allExpanded === undefined || typeof layout.view.allExpanded === 'boolean') &&
    typeof layout.view.headersExpanded === 'boolean' &&
    typeof layout.view.compact === 'boolean' &&
    JSON.stringify(value).length <= 2_000_000
  )
}

/** Only comment lines may contain spaces; commands and empty lines cannot be indented. */
export function sanitizeNotebookText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      const content = line.replace(/^\s+/u, '')
      return content.startsWith('#') ? content.replace(/[^\S ]/gu, '') : line.replace(/\s/gu, '')
    })
    .join('\n')
}

/** Keep comments and line breaks, without saving unfinished slash commands. */
export function activityAnnotations(text: string): string {
  return sanitizeNotebookText(text)
    .split('\n')
    .map((line) => (line.startsWith('#') ? line : ''))
    .join('\n')
}

export function readActivityNotebookLayout(value: unknown): ActivityNotebookLayout | undefined {
  if (validActivityNotebookLayout(value)) return value
  if (!value || typeof value !== 'object') return undefined
  const legacy = value as {
    version?: number
    gaps?: { activityId: string; newlines: string }[]
    trailingNewlines?: string
    view: ActivityNotebookLayout['view']
  }
  if (
    legacy.version !== 1 ||
    !Array.isArray(legacy.gaps) ||
    typeof legacy.trailingNewlines !== 'string' ||
    !/^\n*$/.test(legacy.trailingNewlines) ||
    !legacy.gaps.every(
      (gap) => gap && typeof gap.newlines === 'string' && /^\n*$/.test(gap.newlines)
    )
  )
    return undefined
  const migrated = {
    version: 2 as const,
    gaps: legacy.gaps.map(({ activityId, newlines }) => ({ activityId, text: newlines })),
    trailingText: legacy.trailingNewlines,
    view: legacy.view
  }
  return validActivityNotebookLayout(migrated) ? migrated : undefined
}
