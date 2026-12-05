import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import type { BackendStatus } from '../../shared/backend'
import { cleanSetupOutput } from '../bootstrap-log'
import launcher from './serve.py?asset&asarUnpack'
import configuration from './configuration.py?asset&asarUnpack'

type Connection = { baseUrl: string; token: string }

const startupOutputLimit = 32_768

function appendStartupFailure(home: string, logs: string, message: string, stderr: string): void {
  try {
    let preferences = '{}'
    try {
      preferences = readFileSync(join(home, 'system_settings', 'desktop_logging.json'), 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    if (JSON.parse(preferences).disabled === true) return

    mkdirSync(logs, { recursive: true })
    const entry = `\n${new Date().toISOString()} ERROR [desktop] ${message}\n`
    const details = cleanSetupOutput(stderr)
    appendFileSync(join(logs, 'raven.log'), details ? entry + details + '\n' : entry, {
      encoding: 'utf8',
      mode: 0o600
    })
  } catch (error) {
    console.error('Could not save the RAVEN startup log.', error)
  }
}

export class RavenProcess {
  status: BackendStatus = { state: 'starting' }
  connection?: Connection
  private requestLifetime = new AbortController()
  private launch?: { python: string; home: string; logs: string }
  private credentials = new Map<string, string>()
  private maintenance?: Promise<unknown>
  private shutdownRequested = false
  private child?: ChildProcessWithoutNullStreams
  private stopping = false
  private credentialReplies = new Map<string, (error?: Error) => void>()

  constructor(private readonly onStatusChange: (status: BackendStatus) => void) {}

  get requestSignal(): AbortSignal {
    return this.requestLifetime.signal
  }

  start(
    python: string,
    home: string,
    logs: string,
    reportStartupOutput?: (line: string) => void
  ): void {
    this.launch = { python, home, logs }
    this.stopping = false
    this.requestLifetime = new AbortController()
    this.setStatus({ state: 'starting' })
    const env = { ...process.env, ...Object.fromEntries(this.credentials) }
    // TLS key logging is a debugging feature and may point to an inaccessible system pipe.
    delete env.SSLKEYLOGFILE
    const args = ['-B', launcher, home, configuration, logs]
    if (reportStartupOutput) args.push('--bootstrap-diagnostics')
    const child = spawn(python, args, {
      env,
      windowsHide: true
    })
    this.child = child
    child.stdin.on('error', () => {})
    let ready = false
    let startupOutput = ''
    let startupFailure: string | undefined
    const failStartup = (message: string): void => {
      startupFailure = message
      this.fail(message)
    }
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      process.stderr.write(chunk)
      if (!reportStartupOutput && !ready) {
        startupOutput = (startupOutput + chunk).slice(-startupOutputLimit)
      }
    })
    if (reportStartupOutput) {
      createInterface({ input: child.stderr }).on('line', (line) => {
        if (this.child === child && this.status.state === 'starting') reportStartupOutput(line)
      })
    }

    const startupTimer = setTimeout(() => failStartup('RAVEN took too long to start.'), 60_000)
    const output = createInterface({ input: child.stdout })
    output.once('close', () => clearTimeout(startupTimer))
    child.once('error', (error) => {
      reportStartupOutput?.(error.message)
      startupOutput = (startupOutput + '\n' + error.message).slice(-startupOutputLimit)
      failStartup('Could not launch the configured Python interpreter.')
    })
    child.once('close', (code, signal) => {
      for (const reply of this.credentialReplies.values()) {
        reply(new Error('RAVEN stopped before receiving the API key.'))
      }
      this.child = undefined
      if (!this.stopping) {
        const detail = signal ? `signal ${signal}` : `exit code ${code ?? 'unknown'}`
        const message = startupFailure ?? `The RAVEN server exited (${detail}).`
        if (!ready && !reportStartupOutput) appendStartupFailure(home, logs, message, startupOutput)
        if (this.status.state !== 'unavailable') this.fail(message)
      }
    })
    let receivedConnection = false
    output.on('line', (line) => {
      if (line.startsWith('RAVEN_DESKTOP_KEY_READY ')) {
        this.credentialReplies.get(line.slice('RAVEN_DESKTOP_KEY_READY '.length))?.()
        return
      }
      if (receivedConnection || !line.startsWith('RAVEN_DESKTOP ')) return
      receivedConnection = true
      try {
        const { port, token } = JSON.parse(line.slice('RAVEN_DESKTOP '.length))
        if (
          !Number.isInteger(port) ||
          port < 1 ||
          port > 65535 ||
          typeof token !== 'string' ||
          !token
        ) {
          throw new Error('Invalid connection details')
        }
        void this.waitUntilReady(child, { baseUrl: `http://127.0.0.1:${port}/api/v1`, token }).then(
          (connected) => {
            ready = connected
            if (ready) startupOutput = ''
            clearTimeout(startupTimer)
          }
        )
      } catch {
        failStartup('RAVEN returned invalid startup information.')
      }
    })
  }

  async addSessionCredential(value: string): Promise<string> {
    const child = this.child
    if (!child || !this.connection || this.stopping) {
      throw new Error('The RAVEN backend is unavailable.')
    }
    const ref = `RAVEN_DESKTOP_KEY_${randomUUID().replaceAll('-', '')}`
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error): void => {
        clearTimeout(timer)
        this.credentialReplies.delete(ref)
        if (error) reject(error)
        else resolve()
      }
      const timer = setTimeout(() => finish(new Error('RAVEN did not receive the API key.')), 5000)
      this.credentialReplies.set(ref, finish)
      child.stdin.write(JSON.stringify({ ref, value }) + '\n', (error) => {
        if (error) finish(new Error('Could not send the API key to RAVEN.'))
      })
    })
    this.credentials.set(ref, value)
    return ref
  }

  get storage(): { python: string; home: string; logs: string } {
    if (!this.launch) throw new Error('RAVEN has not started yet.')
    return this.launch
  }

  async offline<T>(action: () => Promise<T>): Promise<T> {
    if (this.maintenance) throw new Error('A storage operation is already running.')
    if (!this.connection) throw new Error('Wait for RAVEN to connect before changing stored data.')
    const operation = (async (): Promise<T> => {
      this.setStatus({ state: 'starting' })
      let result: T | undefined
      let failure: unknown
      try {
        await this.stop(true)
        result = await action()
      } catch (error) {
        failure = error
      }
      if (!this.shutdownRequested) {
        try {
          const { python, home, logs } = this.storage
          this.start(python, home, logs)
          const deadline = Date.now() + 65_000
          while (this.status.state === 'starting' && Date.now() < deadline) await delay(100)
          if (!this.connection)
            throw new Error(
              'The data operation finished, but RAVEN could not reconnect. Restart the app.'
            )
        } catch (error) {
          failure = failure ?? error
        }
      }
      if (failure) throw failure
      return result as T
    })()
    this.maintenance = operation
    try {
      return await operation
    } finally {
      this.maintenance = undefined
    }
  }

  private async waitUntilReady(
    child: ChildProcessWithoutNullStreams,
    connection: Connection
  ): Promise<boolean> {
    while (this.child === child && !this.stopping && this.status.state === 'starting') {
      try {
        const response = await fetch(`${connection.baseUrl}/health/ready`, {
          signal: AbortSignal.timeout(1000)
        })
        if (
          response.ok &&
          this.child === child &&
          !this.stopping &&
          this.status.state === 'starting'
        ) {
          this.connection = connection
          this.setStatus({ state: 'connected' })
          return true
        }
      } catch {
        // The socket is reserved before the server starts accepting requests.
      }
      await delay(200)
    }
    return false
  }

  private setStatus(status: BackendStatus): void {
    this.status = status
    this.onStatusChange(status)
  }

  private fail(message: string): void {
    this.connection = undefined
    this.requestLifetime.abort()
    this.setStatus({ state: 'unavailable', message })
    this.child?.stdin.end()
  }

  async stop(requireGraceful = false): Promise<void> {
    if (!requireGraceful) {
      this.shutdownRequested = true
      await this.maintenance?.catch(() => {})
    }
    this.stopping = true
    this.connection = undefined
    this.requestLifetime.abort()
    const child = this.child
    if (!child) return
    await new Promise<void>((resolve, reject) => {
      let forced = false
      const timer = setTimeout(() => {
        forced = true
        child.kill()
      }, 8000)
      child.once('close', () => {
        clearTimeout(timer)
        if (forced && requireGraceful)
          reject(
            new Error(
              'RAVEN did not close cleanly. No stored data was changed. Try again after restarting.'
            )
          )
        else resolve()
      })
      child.stdin.end()
    })
  }
}
