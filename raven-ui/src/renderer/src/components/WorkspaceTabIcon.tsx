import type { WorkspaceTab } from '../workspace/tabs'

const paths: Record<WorkspaceTab['kind'], string> = {
  pack: 'M2.5 3h11v3h-11z M3.5 6v6.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V6 M6.5 8.5h3',
  activity: 'M4 3h8v10H4z M6 6h4 M6 8h4 M6 10h2',
  navigation: 'M13.5 8a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Z M10.5 5.5 9 9l-3.5 1.5L7 7z',
  retrieval: 'M10.5 6.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M9.5 9.5l4 4 M5 5h3 M5 7h2',
  find: 'M10.5 6.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M9.5 9.5l4 4',
  reconstruction: 'M4 2h6l3 3v5 M10 2v4h3 M4 2v12h5 M10 12h4 M12 10l2 2-2 2',
  viewer:
    'M1.5 8s2.5-4 6.5-4 6.5 4 6.5 4-2.5 4-6.5 4S1.5 8 1.5 8Z M10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z'
}

export function WorkspaceTabIcon({ kind }: { kind: WorkspaceTab['kind'] }): React.JSX.Element {
  return (
    <svg
      className="workspace-tabs__type-icon"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  )
}
