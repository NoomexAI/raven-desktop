import type { ReactNode } from 'react'

export function SearchHighlight({
  text,
  terms
}: {
  text: string
  terms: readonly string[]
}): ReactNode {
  if (!terms.length) return text

  const alternatives = [...new Set(terms)]
    .sort((left, right) => right.length - left.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const matches = text.matchAll(new RegExp(alternatives.join('|'), 'giu'))
  const parts: ReactNode[] = []
  let end = 0
  for (const match of matches) {
    parts.push(text.slice(end, match.index))
    parts.push(<mark key={match.index}>{match[0]}</mark>)
    end = match.index + match[0].length
  }
  return end ? [...parts, text.slice(end)] : text
}
