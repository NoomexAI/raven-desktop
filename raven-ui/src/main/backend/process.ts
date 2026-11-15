import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import type { BackendStatus } from '../../shared/backend'
import launcher from './serve.py?asset&asarUnpack'

type Connection = { baseUrl: string; token: string }

export class RavenProcess {
  status: BackendStatus = { state: 'starting' }
  connection?: Connection
  private child?: ChildProcessWithoutNullStreams
  private stopping = false

  constructor(private readonly onStatusChange: (status: BackendStatus) => void) {}

  start(python: string, home: string): void {
    const env = { ...process.env }
    // TLS key logging is a debugging feature and may point to an inaccessible system pipe.
    delete env.SSLKEYLOGFILE
    const child = spawn(python, ['-B', launcher, home], { env, windowsHide: true })
    this.child = child
    child.stdin.on('error', () => {})
    child.stderr.on('data', (chunk: Buffer) => process.stderr.write(chunk))

    const startupTimer = setTimeout(() => this.fail('RAVEN took too long to start.'), 60_000)
    const output = createInterface({ input: child.stdout })
    output.once('close', () => clearTimeout(startupTimer))
    child.once('error', () => this.fail('Could not launch the configured Python interpreter.'))
    child.once('close', () => {
      this.child = undefined
      if (!this.stopping && this.status.state !== 'unavailable') {
        this.fail('The RAVEN server exited. Check the Electron console for details.')
      }
    })
    let receivedConnection = false
    output.on('line', (line) => {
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
        void this.waitUntilReady({ baseUrl: `http://127.0.0.1:${port}/api/v1`, token }).then(() =>
          clearTimeout(startupTimer)
        )
      } catch {
        this.fail('RAVEN returned invalid startup information.')
      }
    })
  }

  private async waitUntilReady(connection: Connection): Promise<void> {
    while (this.child && !this.stopping && this.status.state === 'starting') {
      try {
        const response = await fetch(`${connection.baseUrl}/health/ready`, {
          signal: AbortSignal.timeout(1000)
        })
        if (response.ok && this.child && !this.stopping && this.status.state === 'starting') {
          this.connection = connection
          this.setStatus({ state: 'connected' })
          return
        }
      } catch {
        // The socket is reserved before the server starts accepting requests.
      }
      await delay(200)
    }
  }

  private setStatus(status: BackendStatus): void {
    this.status = status
    this.onStatusChange(status)
  }

  private fail(message: string): void {
    this.connection = undefined
    this.setStatus({ state: 'unavailable', message })
    this.child?.stdin.end()
  }

  async stop(): Promise<void> {
    this.stopping = true
    this.connection = undefined
    const child = this.child
    if (!child) return
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        child.kill()
        resolve()
      }, 8000)
      child.once('close', () => {
        clearTimeout(timer)
        resolve()
      })
      child.stdin.end()
    })
  }
}
