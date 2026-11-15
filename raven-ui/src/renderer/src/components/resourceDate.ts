const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })

export function formatResourceDate(iso: string): string {
  const date = new Date(iso)
  return `${dateFormat.format(date)} · ${timeFormat.format(date)}`
}
