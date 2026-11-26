import { sanitizeNotebookText } from '../../../shared/activity-notebook'
import { activityEditorLine, type ActivityEditorBlock } from './activity-editor'

export type ActivityCommentLocation = { blockId: string; offset: number }

/** Edit only the heading text; its anchors, activities and line boundaries stay intact. */
export function changeActivityComment(
  blocks: ActivityEditorBlock[],
  location: ActivityCommentLocation,
  content: string | null
): ActivityEditorBlock[] {
  return blocks.map((block) => {
    if (block.type !== 'text' || block.id !== location.blockId) return block
    const { start, end } = activityEditorLine(block.text, location.offset)
    if (start !== location.offset || !block.text.slice(start, end).startsWith('#')) return block
    const heading =
      content === null ? '' : sanitizeNotebookText('# ' + content.replace(/\r\n?|\n/g, ' ').trim())
    return { ...block, text: block.text.slice(0, start) + heading + block.text.slice(end) }
  })
}
