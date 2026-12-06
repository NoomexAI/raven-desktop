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
    `Install noomexai-raven ${ravenVersion} and its locked dependencies.`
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

function SetupPath({ label, path }: { label: string; path: string }): React.JSX.Element {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copyPath(): Promise<void> {
    try {
      await navigator.clipboard.writeText(path)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  const copyLabel = status === 'copied' ? `Copied path for ${label}` : `Copy path for ${label}`

  return (
    <div className="bootstrap__path">
      <div className="bootstrap__path-details">
        <strong>{label}</strong>
        <span className="single-line-title" data-tooltip={path}>
          {path}
        </span>
      </div>
      <button
        type="button"
        aria-label={copyLabel}
        data-tooltip={copyLabel}
        onClick={() => void copyPath()}
      >
        {status === 'copied' ? (
          <Check size={14} aria-hidden="true" />
        ) : (
          <Copy size={14} aria-hidden="true" />
        )}
      </button>
      {status === 'failed' && <p role="status">Couldn’t copy the path.</p>}
    </div>
  )
}

function SetupFailure({
  error,
  log,
  retry
}: {
  error: string
  log?: BootstrapState['failureLog']
  retry: () => void
}): React.JSX.Element {
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed'>()

  async function copyDiagnostics(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  return (
    <div className="bootstrap__failure">
      <pre aria-label="Setup error" role="alert">
        {error}
      </pre>
      {log && (
        <p className="bootstrap__failure-log">
          {log.path ? (
            <>
              Setup log saved to <code>{log.path}</code>
            </>
          ) : (
            'Couldn’t save the setup log on disk.'
          )}
        </p>
      )}
      <div className="bootstrap__failure-actions">
        <button type="button" onClick={retry}>
          Retry setup
        </button>
        {log && (
          <button type="button" onClick={() => void copyDiagnostics(log.text)}>
            {copyStatus === 'copied' ? 'Diagnostics copied' : 'Copy diagnostics'}
          </button>
        )}
      </div>
      {copyStatus === 'failed' && <p role="status">Couldn’t copy the diagnostics.</p>}
    </div>
  )
}

export function BootstrapPage(): React.JSX.Element {
  const [state, setState] = useState<BootstrapState>({ stage: 'checking', repair: false })
  const [now, setNow] = useState(Date.now)
  const outputRef = useRef<HTMLPreElement>(null)
  const followOutput = useRef(true)
  const usesTrafficLights = navigator.platform.startsWith('Mac')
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
      <header className={usesTrafficLights ? 'title-bar title-bar--mac' : 'title-bar'}>
        <div className="title-bar__content">
          <div className={usesTrafficLights ? 'title-bar__panels' : 'title-bar__start'}>
            <img src={ravenIcon} width={22} height={22} alt="" draggable={false} />
          </div>
        </div>
      </header>
      <main className="bootstrap" aria-labelledby="bootstrap-title">
        <div className="bootstrap__overview">
          <header>
            <h1 id="bootstrap-title">{state.repair ? 'Repair Raven setup' : 'Set up Raven'}</h1>
            <p className="bootstrap__subtitle">
              {state.repair
                ? 'Raven is preparing its Python environment for this folder. Your library and conversations stay in place.'
                : 'Raven is setting up a private Python environment for your workspace.'}
            </p>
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
                  <SetupFailure error={state.error} log={state.failureLog} retry={retry} />
                )}
              </li>
            ))}
          </ol>
          {state.paths && (
            <section className="bootstrap__locations" aria-label="Setup folders">
              <SetupPath label="Install location" path={state.paths.install} />
              <SetupPath label="CPython" path={state.paths.python} />
              <SetupPath label="Virtual environment" path={state.paths.environment} />
              <SetupPath label="Package downloads" path={state.paths.downloads} />
              <SetupPath label="Raven data" path={state.paths.data} />
            </section>
          )}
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
