export type TimelineGap = { text: string } & (
  { activityId: string } | { turnId: string } | { agentRunId: string }
)

export type TimelineLayout = {
  version: 2
  gaps: TimelineGap[]
  trailingText: string
  view: { allExpanded?: boolean; headersExpanded: boolean; compact: boolean }
}

export type TimelineSnapshot = { conversationId: string; layout: TimelineLayout | null }
export type TimelineRecency = Record<string, number>
export type TimelineRecencyUpdate = { profileId: string; conversationId: string; editedAt: number }

export function defaultTimelineLayout(): TimelineLayout {
  return {
    version: 2,
    gaps: [],
    trailingText: '',
    view: { headersExpanded: true, compact: true }
  }
}

export function timelineCommentPrefix(text: string): number {
  return text.startsWith('# ') ? 2 : text.startsWith('#') ? 1 : 0
}

export function timelineCommentText(text: string): string {
  return text.slice(timelineCommentPrefix(text))
}

export function validTimelineLayout(value: unknown): value is TimelineLayout {
  if (!value || typeof value !== 'object') return false
  const layout = value as TimelineLayout
  const annotations = (text: unknown): text is string =>
    typeof text === 'string' && text.length <= 100_000 && text === timelineAnnotations(text)
  const anchorKey = (gap: TimelineGap): string | undefined => {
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

/** Keep spaces inside each line and strip indentation and tabs. */
export function sanitizeTimelineText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimStart().replace(/[^\S ]/gu, ''))
    .join('\n')
}

/** Keep comments and line breaks, without saving unfinished commands. */
export function timelineAnnotations(text: string): string {
  return sanitizeTimelineText(text)
    .split('\n')
    .map((line) => (line.startsWith('#') ? line : ''))
    .join('\n')
}
