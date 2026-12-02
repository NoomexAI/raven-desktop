import { activityTools, type ActivityPage, type ActivityRecord } from '../../../shared/activities'
import { historyPageSize } from '../../../shared/pagination'
import { usePagedHistory } from './usePagedHistory'

async function readActivities(id: string, after?: number): Promise<ActivityPage> {
  const page = await window.api.listActivities(id, after, 'desc', historyPageSize)
  return { ...page, items: page.items.filter((item) => Object.hasOwn(activityTools, item.kind)) }
}

const activityId = (item: ActivityRecord): string => item.activity_id

export function useActivityHistory(
  conversationId: string,
  connected: boolean,
  revision: string,
  readAll: boolean
): ReturnType<typeof usePagedHistory<ActivityRecord>> {
  return usePagedHistory(conversationId, connected, revision, readActivities, activityId, readAll)
}
