/* eslint @typescript-eslint/no-require-imports: "off", @typescript-eslint/explicit-function-return-type: "off" -- Node runs this CommonJS entry point directly. */
const { resolve } = require('node:path')
const { _electron: electron } = require('playwright-core')

const launchTimeout = 60_000
const setupTimeout = 50 * 60_000

async function testStartup(executable) {
  if (!executable) throw new Error('Pass the path to the packaged Raven executable.')

  const app = await electron.launch({
    executablePath: resolve(executable),
    chromiumSandbox: true,
    timeout: launchTimeout
  })

  try {
    const window = await app.firstWindow({ timeout: launchTimeout })
    await window.getByRole('heading', { name: 'Set up Raven', exact: true }).waitFor({
      timeout: launchTimeout
    })
    console.log('Raven opened the first-launch setup page.')

    const connected = window.getByText('Backend connected', { exact: true })
    const failed = window.locator('[aria-label="Setup error"]')
    await connected.or(failed).first().waitFor({ timeout: setupTimeout })
    if (await failed.isVisible()) {
      throw new Error(`Raven setup failed. ${await failed.innerText()}`)
    }

    console.log('Raven finished setup and connected to its backend.')
  } finally {
    await app.close()
  }
}

testStartup(process.argv[2]).catch((error) => {
  console.error(error)
  process.exitCode = 1
})
