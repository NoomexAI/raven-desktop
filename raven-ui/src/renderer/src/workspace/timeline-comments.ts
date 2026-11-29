import { sanitizeTimelineText } from '../../../shared/timeline'
import { timelineEditorLine, type TimelineEditorBlock } from './timeline-editor'

export type TimelineCommentLocation = { blockId: string; offset: number }

/** Edit only the heading text; its anchors, activities and line boundaries stay intact. */
export function changeTimelineComment(
  blocks: TimelineEditorBlock[],
  location: TimelineCommentLocation,
  content: string | null
): TimelineEditorBlock[] {
  return blocks.map((block) => {
    if (block.type !== 'text' || block.id !== location.blockId) return block
    const { start, end } = timelineEditorLine(block.text, location.offset)
    if (start !== location.offset || !block.text.slice(start, end).startsWith('#')) return block
    const heading =
      content === null ? '' : sanitizeTimelineText('# ' + content.replace(/\r\n?|\n/g, ' ').trim())
    return { ...block, text: block.text.slice(0, start) + heading + block.text.slice(end) }
  })
}
