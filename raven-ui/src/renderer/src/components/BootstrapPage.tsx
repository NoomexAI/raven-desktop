import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check } from '@icon-monks/react/icons/Check'
import { Copy } from '@icon-monks/react/icons/Copy'
import ravenIcon from '../../../../resources/icon.svg'
import {
  bootstrapStages,
  pythonVersion,
  ravenVersion,
  type BootstrapDownload,
  type BootstrapState
} from '../../../shared/bootstrap'
import { errorMessage } from '../backend/errorMessage'
import './bootstrap-page.css'

const labels = {
  checking: ['Checking setup', 'Look for a usable Raven runtime in this folder.'],
  uv: ['Prepare uv', 'Download and verify the package installer.'],
  python: ['Install Python', `Set up CPython ${pythonVersion} for this device.`],
  environment: ['Create the virtual environment', 'Give Raven its own Python environment.'],
  packages: [
    'Install the Raven backend',
    `Install Raven ${ravenVersion} and its locked dependencies.`
  ],
  backend: ['Start Raven', 'Wait for the local server to become ready.']
} as const

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`
}

function DownloadProgress({ download }: { download: BootstrapDownload }): React.JSX.Element {
  const { filename, received, total, bytesPerSecond } = download
  const percentage = total > 0 ? Math.min(100, Math.floor((received / total) * 100)) : undefined
  const remaining =
    bytesPerSecond && total > received ? Math.ceil((total - received) / bytesPerSecond) : undefined
  return (
    <div className="bootstrap__transfer">
      <div className="bootstrap__transfer-heading">
        <span>{filename}</span>
        {percentage !== undefined && <span>{percentage}%</span>}
      </div>
      <progress
        value={total > 0 ? Math.min(received, total) : undefined}
        max={total || 1}
        aria-label={`Downloading ${filename}`}
      />
      <div className="bootstrap__transfer-details">
        <span>
          {formatBytes(received)}
          {total > 0 && ` / ${formatBytes(total)}`}
        </span>
        {bytesPerSecond !== undefined && (
          <span>
            {formatBytes(Math.round(bytesPerSecond))}/s
            {remaining !== undefined &&
              ` · ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')} left`}
          </span>
        )}
      </div>
    </div>
  )
}

function InstallLocation({ location }: { location: string }): React.JSX.Element {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copyPath(): Promise<void> {
    try {
      await navigator.clipboard.writeText(location)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <section className="bootstrap__location" aria-labelledby="bootstrap-location-title">
      <div className="bootstrap__location-header">
        <h2 id="bootstrap-location-title">Install location</h2>
        <button type="button" onClick={() => void copyPath()}>
          {status === 'copied' ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          {status === 'copied' ? 'Copied' : 'Copy path'}
        </button>
      </div>
      <p>{location}</p>
      {status === 'failed' && <p role="status">Couldn’t copy the path.</p>}
    </section>
  )
}

export function BootstrapPage(): React.JSX.Element {
  const [state, setState] = useState<BootstrapState>({ stage: 'checking', repair: false })
  const [now, setNow] = useState(Date.now)
  const outputRef = useRef<HTMLPreElement>(null)
  const followOutput = useRef(true)
  const current = bootstrapStages.indexOf(state.stage)
  const elapsed = state.startedAt ? Math.max(0, Math.floor((now - state.startedAt) / 1000)) : 0
  const elapsedLabel = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`

  useEffect(() => {
    if (!state.startedAt || state.error) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [state.startedAt, state.error])

  useLayoutEffect(() => {
    const output = outputRef.current
    if (output && followOutput.current) output.scrollTop = output.scrollHeight
  }, [state.output])

  useEffect(() => {
    let acceptSnapshot = true
    const unsubscribe = window.bootstrap.onChange((update) => {
      acceptSnapshot = false
      setState(update)
    })
    void window.bootstrap.getState().then(
      (snapshot) => {
        if (acceptSnapshot) setState(snapshot)
      },
      (error) => {
        if (acceptSnapshot)
          setState({ stage: 'checking', repair: false, error: errorMessage(error) })
      }
    )
    return () => {
      acceptSnapshot = false
      unsubscribe()
    }
  }, [])

  function retry(): void {
    followOutput.current = true
    void window.bootstrap
      .retry()
      .catch((error) => setState({ ...state, error: errorMessage(error) }))
  }

  return (
    <>
      <header className="title-bar bootstrap__title-bar" aria-hidden="true" />
      <main className="bootstrap" aria-labelledby="bootstrap-title">
        <div className="bootstrap__overview">
          <header className="bootstrap__heading">
            <img
              className="bootstrap__logo"
              src={ravenIcon}
              alt=""
              width={40}
              height={40}
              draggable={false}
            />
            <div>
              <h1 id="bootstrap-title">{state.repair ? 'Repair Raven setup' : 'Set up Raven'}</h1>
              <p className="bootstrap__subtitle">
                {state.repair
                  ? 'Raven is preparing its Python environment for this folder. Your library and conversations stay in place.'
                  : 'Raven is setting up a private Python environment for your workspace.'}
              </p>
            </div>
          </header>
          <ol className="bootstrap__steps" aria-label="Setup steps">
            {bootstrapStages.map((stage, index) => (
              <li
                key={stage}
                aria-current={index === current ? 'step' : undefined}
                data-status={
                  index < current
                    ? 'complete'
                    : index === current
                      ? state.error
                        ? 'failed'
                        : 'running'
                      : 'pending'
                }
              >
                <span className="bootstrap__step-marker" aria-hidden="true">
                  {index < current ? <Check size={14} /> : index + 1}
                </span>
                <span className="bootstrap__step-label">{labels[stage][0]}</span>
                {index === current && state.error && (
                  <div className="bootstrap__failure" role="alert">
                    <pre aria-label="Setup error">{state.error}</pre>
                    <button type="button" onClick={retry}>
                      Retry setup
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          {state.location && <InstallLocation location={state.location} />}
        </div>
        <section className="bootstrap__status" aria-labelledby="bootstrap-status-title">
          <div className="bootstrap__status-header">
            <h2 id="bootstrap-status-title">Setup activity</h2>
            {state.startedAt && <span>{elapsedLabel} elapsed</span>}
          </div>
          <div className="bootstrap__current" role="status">
            {!state.error && <span className="status-bar__activity" aria-hidden="true" />}
            {state.error ? 'Setup stopped' : labels[state.stage][1]}
          </div>
          {state.download && <DownloadProgress download={state.download} />}
          <pre
            className="bootstrap__output"
            aria-label="Installer output"
            ref={outputRef}
            tabIndex={0}
            onScroll={({ currentTarget }) => {
              followOutput.current =
                currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight <=
                4
            }}
          >
            {state.output?.join('\n') || 'Waiting for installer output…'}
          </pre>
        </section>
      </main>
    </>
  )
}
