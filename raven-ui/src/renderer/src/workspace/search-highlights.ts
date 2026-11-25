import type { Element, Root, Text } from 'hast'

export function searchHighlightParts(
  text: string,
  terms: readonly string[]
): { text: string; matched: boolean }[] {
  const alternatives = [...new Set(terms.filter(Boolean))]
    .sort((left, right) => right.length - left.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!alternatives.length) return [{ text, matched: false }]
  const parts: { text: string; matched: boolean }[] = []
  let end = 0
  for (const match of text.matchAll(new RegExp(alternatives.join('|'), 'giu'))) {
    if (match.index > end) parts.push({ text: text.slice(end, match.index), matched: false })
    parts.push({ text: match[0], matched: true })
    end = match.index + match[0].length
  }
  if (end < text.length) parts.push({ text: text.slice(end), matched: false })
  return parts
}

/** Highlight rendered text without changing Markdown structure, URLs, or copied content. */
export function highlightMarkdown({ terms }: { terms: readonly string[] }): (tree: Root) => void {
  return (tree) => {
    if (!terms.length) return
    function visit(parent: Root | Element): void {
      for (let index = 0; index < parent.children.length; index++) {
        const child = parent.children[index]
        if (child.type === 'text') {
          const parts = searchHighlightParts(child.value, terms)
          if (!parts.some((part) => part.matched)) continue
          const nodes: (Text | Element)[] = parts.map((part) =>
            part.matched
              ? {
                  type: 'element',
                  tagName: 'mark',
                  properties: {},
                  children: [{ type: 'text', value: part.text }]
                }
              : { type: 'text', value: part.text }
          )
          parent.children.splice(index, 1, ...nodes)
          index += nodes.length - 1
        } else if (child.type === 'element' && child.tagName !== 'mark') visit(child)
      }
    }
    visit(tree)
  }
}
