# Raven Desktop

Raven is a local desktop workspace for investigating documents. It lets you organize files in a knowledge library, search and reconstruct sources, and keep manual activities and agent conversations together in a timeline.

## Build from source

Install Node.js 24 with npm, then clone or download this repository. Build on the OS you intend to run Raven on. The packaging script supports Windows, macOS, and Linux and uses the architecture of your Node.js installation (`x64` or `arm64`). The first build needs internet access to download dependencies and packaging tools. [Download Node.js](https://nodejs.org/en/download)

**Linux and macOs build scripts have not been tested yet**

From the repository root, run the following commands.

```sh
cd raven-ui
npm ci
npm run package
```

The ZIP appears in the repository’s `dist/` folder, for example `raven-desktop-0-1-0-win-x64-<suffix>.zip`. You can also choose the current platform explicitly with `npm run build:win`, `npm run build:mac`, or `npm run build:linux`.

## Run Raven

1. Extract the ZIP into a writable location and keep the extracted files together.
2. Open `raven.exe` on Windows, `Raven.app` on macOS, or run `./raven` from the extracted folder on Linux.
3. On first launch, Raven opens **Set up Raven**. It needs an internet connection to download Python and the backend, which it installs in `runtimes/` beside the app. The **Setup activity** panel shows download and installation progress.
4. Keep Raven open until setup finishes. The main workspace opens automatically when the local backend is ready.
5. Open **Settings → Models** to configure a language model and an embedding model. Then create a knowledge in **Library** and ingest files. Use **Help** in Raven for step-by-step guides.

Setup normally runs once. On later launches, Raven reuses the installed environment and opens the workspace directly.

If you move or rename the extracted app folder, Raven opens **Repair Raven setup** on the next launch to rebuild the Python environment for the new location. Move the entire folder together so your library and conversations in `raven-home/` move with it.

## Development

To run the editable workspace with `npm run dev`, create a Python 3.11 virtual environment at the repository root and install the backend with its server dependencies.

On Windows, run the following in PowerShell from the repository root.

```powershell
py -3.11 -m venv venv
.\venv\Scripts\python.exe -m pip install "noomexai-raven[server]==0.2.4"
```

On macOS or Linux, run the following from the repository root.

```sh
python3.11 -m venv venv
./venv/bin/python -m pip install "noomexai-raven[server]==0.2.4"
```

Then start the app from `raven-ui/`. You can set `RAVEN_PYTHON` to the path of a different Python executable with the backend installed.

```sh
cd raven-ui
npm ci
npm run dev
```

To preview the first-launch setup page, run `npm run dev:setup` from `raven-ui/` after `npm ci`. It shows sample progress and supports live renderer updates with just the Node dependencies.

## License

Raven Desktop is released under the [MIT License](LICENSE.txt). See the [third-party notices](ThirdPartyNotices.txt) for bundled dependencies.
