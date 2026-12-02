import { Check } from '@icon-monks/react/icons/Check'
import { Copy } from '@icon-monks/react/icons/Copy'
import { Fingerprint } from '@icon-monks/react/icons/Fingerprint'
import { Info } from '@icon-monks/react/icons/Info'
import { User } from '@icon-monks/react/icons/User'
import { useState } from 'react'
import {
  defaultProfileId,
  type Profile,
  type ProfileResourceCounts
} from '../../../shared/profiles'
import { ProfileResourceTotals } from './ProfileResourceTotals'
import { formatResourceDate } from './resourceDate'
import { UiIcon } from './UiIcon'

export function ProfileDetails({
  profile,
  counts,
  active
}: {
  profile?: Profile
  counts?: ProfileResourceCounts
  active: boolean
}): React.JSX.Element {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copyLabel =
    copyStatus === 'copied'
      ? 'Profile ID copied'
      : copyStatus === 'failed'
        ? 'Could not copy profile ID. Try again.'
        : 'Copy profile ID'

  async function copyId(id: string): Promise<void> {
    try {
      await window.api.writeClipboardText(id)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  return (
    <aside className="profile-details" aria-labelledby="profile-details-title">
      <h2 id="profile-details-title">Profile details</h2>
      {profile ? (
        <>
          <div className="profile-details__identity">
            <span className="profiles-page__avatar">
              <User size={24} aria-hidden="true" />
            </span>
            <div>
              <h3>{profile.name}</h3>
              {profile.id === defaultProfileId && <p>Main workspace</p>}
            </div>
          </div>
          <dl>
            <div>
              <dt>
                <UiIcon name="profile" />
                Status
              </dt>
              <dd>
                {active ? (
                  <span className="profiles-page__active">Active profile</span>
                ) : (
                  'Inactive'
                )}
              </dd>
            </div>
            <div>
              <dt>
                <UiIcon name="calendar" />
                Created
              </dt>
              <dd>{formatResourceDate(profile.createdAt)}</dd>
            </div>
            <div>
              <dt>
                <Fingerprint size={16} aria-hidden="true" />
                Profile ID
              </dt>
              <dd className="profile-details__id">
                <span className="single-line-title" data-tooltip={profile.id}>
                  {profile.id}
                </span>
                <button
                  type="button"
                  className="profiles-page__icon-button"
                  aria-label={copyLabel}
                  data-tooltip={copyLabel}
                  onClick={() => void copyId(profile.id)}
                >
                  {copyStatus === 'copied' ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                </button>
              </dd>
            </div>
          </dl>
          <ProfileResourceTotals counts={counts} variant="details" />
          <div className="profile-details__note">
            <Info size={16} aria-hidden="true" />
            <p>
              Each profile has its own library, conversations, models, and runtime settings.
              Appearance is shared.
            </p>
          </div>
        </>
      ) : (
        <p className="profiles-page__hint">Loading profile details…</p>
      )}
    </aside>
  )
}
