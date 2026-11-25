export function resultExcerpt(value: string, limit: number): string {
  const text = value
    .replace(/!?(?:\[([^\]]*)\])\([^)]*\)/g, '$1')
    .replace(/```[^\n]*\n/g, '')
    .replace(/```/g, '')
    .replace(/^[\s#>*-]+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= limit) return text
  const shortened = text.slice(0, limit)
  const boundary = shortened.lastIndexOf(' ')
  return `${shortened.slice(0, boundary > limit * 0.65 ? boundary : limit)}…`
}
