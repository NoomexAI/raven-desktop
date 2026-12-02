import { navigationChannels } from '../../shared/navigation'

export function registerNavigationIpc(
  handle: (channel: string, handler: (...args: unknown[]) => unknown) => void,
  request: <T>(path: string) => Promise<T>
): void {
  function segment(value: unknown): string {
    if (typeof value !== 'string' || !value.trim() || value === '.' || value === '..') {
      throw new Error('Choose a valid knowledge, file, or section.')
    }
    return encodeURIComponent(value)
  }
  function page(path: string, key: string, cursor: unknown): Promise<unknown> {
    const query = new URLSearchParams({ order: 'asc' })
    if (cursor !== undefined) {
      if (typeof cursor !== 'string' || !cursor) throw new Error('Invalid navigation cursor.')
      query.set(key, cursor)
    }
    return request(`${path}?${query}`)
  }
  handle(navigationChannels.knowledges, (after) => page('/knowledges', 'after_name', after))
  handle(navigationChannels.files, (name, after) =>
    page(`/knowledges/${segment(name)}/files`, 'after_file_id', after)
  )
  handle(navigationChannels.sections, (name, file, after) => {
    if (
      after !== undefined &&
      (typeof after !== 'number' || !Number.isSafeInteger(after) || after < 0)
    ) {
      throw new Error('The section cursor must be a nonnegative integer.')
    }
    const query = new URLSearchParams({ order: 'asc' })
    if (after !== undefined) query.set('after_section_index', String(after))
    return request(`/knowledges/${segment(name)}/files/${segment(file)}/sections?${query}`)
  })
  handle(navigationChannels.section, (name, file, id) =>
    request(`/knowledges/${segment(name)}/files/${segment(file)}/sections/${segment(id)}`)
  )
  handle(navigationChannels.stats, (name) => request(`/knowledges/${segment(name)}/stats`))
}
