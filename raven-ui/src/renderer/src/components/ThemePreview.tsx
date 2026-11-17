import type { ThemeDraft } from '../../../shared/appearance'

export function ThemePreview({
  palette: { light, dark },
  mode
}: {
  palette: Pick<ThemeDraft, 'light' | 'dark'>
  mode?: 'light' | 'dark'
}): React.JSX.Element {
  const color = (token: keyof typeof light): string => `light-dark(${light[token]}, ${dark[token]})`
  return (
    <svg
      className="themes-page__preview"
      viewBox="0 0 216 126"
      style={{ colorScheme: mode }}
      aria-hidden="true"
    >
      <rect width="216" height="126" fill={color('background')} />
      <path d="M0 0h216v21H0z M0 111h216v15H0z" fill={color('background-soft')} />
      <path d="M0 21h18v90H0z" fill={color('navigation')} />
      <path d="M18 21h52v90H18z M169 21h47v90h-47z" fill={color('panel')} />
      <path
        className="themes-page__preview-border"
        d="M0 21h216M0 111h216M18 21v90M70 21v90M169 21v90"
        stroke={color('border')}
      />
      <rect
        x="78"
        y="6"
        width="60"
        height="9"
        rx="2"
        fill={color('background')}
        stroke={color('border')}
        className="themes-page__preview-border"
      />
      <path
        d="M7 10h5m186 0h5m4 0h3M25 30h24M81 32h34M176 30h21"
        stroke={color('text')}
        strokeLinecap="round"
        opacity=".75"
      />
      <path
        d="M6 33h6m-6 12h6m-6 12h6m-6 43h6M26 58h28m-28 10h22m-22 10h32m-32 10h19M176 56h26m-26 7h20m-20 18h26m-26 7h22M6 118h24"
        stroke={color('text')}
        strokeLinecap="round"
        opacity=".35"
      />
      <rect
        x="23"
        y="39"
        width="42"
        height="12"
        rx="2"
        fill={color('resize-highlight')}
        opacity=".22"
      />
      <path d="M26 45h27" stroke={color('resize-highlight')} strokeLinecap="round" />
      <rect
        x="81"
        y="43"
        width="76"
        height="48"
        rx="3"
        fill={color('panel')}
        stroke={color('border')}
        className="themes-page__preview-border"
      />
      <path
        d="M87 51h27m-27 8h60m-60 6h53m-53 6h58"
        stroke={color('text')}
        strokeLinecap="round"
        opacity=".38"
      />
      <rect x="87" y="78" width="24" height="7" rx="2" fill={color('resize-highlight')} />
      <rect
        x="176"
        y="38"
        width="33"
        height="10"
        rx="2"
        fill={color('background')}
        stroke={color('border')}
        className="themes-page__preview-border"
      />
    </svg>
  )
}
