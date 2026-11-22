export function valueText(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (Array.isArray(value)) return value.map(valueText).join('\n') || 'None'
  if (typeof value === 'object')
    return Object.entries(value)
      .map(([key, value]) => `${key.replaceAll('_', ' ')}: ${valueText(value)}`)
      .join('\n')
  return String(value)
}
