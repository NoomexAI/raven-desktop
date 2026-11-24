import type { Profile } from '../../../shared/profiles'
import { formatResourceDate } from './resourceDate'

export function ProfileDetails({
  profile,
  active
}: {
  profile?: Profile
  active: boolean
}): React.JSX.Element {
  return (
    <aside className="profile-details" aria-label="Profile details">
      <h2>Profile details</h2>
      {profile ? (
        <>
          <div className="profile-details__identity">
            <svg
              width="24"
              height="24"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              aria-hidden="true"
            >
              <circle cx="10" cy="6" r="3" />
              <path d="M4 17v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
            </svg>
            <h3>{profile.name}</h3>
          </div>
          <dl>
            <div>
              <dt>Status</dt>
              <dd>
                {active ? (
                  <span className="profiles-page__active">Active profile</span>
                ) : (
                  'Inactive'
                )}
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{formatResourceDate(profile.createdAt)}</dd>
            </div>
            <div>
              <dt>Profile ID</dt>
              <dd className="profile-details__id">{profile.id}</dd>
            </div>
          </dl>
          <p className="profiles-page__hint">
            Each profile has its own library, conversations, models, and runtime settings.
            Appearance is shared.
          </p>
        </>
      ) : (
        <p className="profiles-page__hint">Loading profile details…</p>
      )}
    </aside>
  )
}
