import { useEffect, useState } from 'react'

export function ActiveProfile({ onClick }: { onClick: () => void }): React.JSX.Element | null {
  const [name, setName] = useState('')
  useEffect(() => {
    let current = true
    let receivedUpdate = false
    const unsubscribe = window.api.onProfilesChanged((snapshot) => {
      receivedUpdate = true
      if (current)
        setName(snapshot.profiles.find((profile) => profile.id === snapshot.activeId)?.name ?? '')
    })
    void window.api.getProfiles().then(
      (snapshot) => {
        if (current && !receivedUpdate)
          setName(snapshot.profiles.find((profile) => profile.id === snapshot.activeId)?.name ?? '')
      },
      () => {
        /* Profiles remain accessible from the navigation rail. */
      }
    )
    return () => {
      current = false
      unsubscribe()
    }
  }, [])
  if (!name) return null
  return (
    <button
      className="status-bar__profile"
      type="button"
      onClick={onClick}
      data-tooltip={`Active profile: ${name}`}
      aria-label={`Active profile: ${name}. Open profiles`}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        aria-hidden="true"
      >
        <circle cx="10" cy="6" r="3" />
        <path d="M4 17v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
      </svg>
      <span>{name}</span>
    </button>
  )
}
