# Raven Desktop

RAVEN (Retrieval Augmented Adaptive Epistemic Navigation) is a local desktop workspace for investigating documents. It lets you organize files in a knowledge library, search and reconstruct sources, and keep manual activities and agent conversations together in a timeline.

## Build from source

### Build on Windows with PowerShell

Open PowerShell in the folder where you want the Raven ZIP. This command downloads a temporary copy of Node.js and Raven’s current `main` branch, builds the ZIP, and removes the temporary build folder. It needs an internet connection and a writable folder. [Read the build script](management/install.ps1)

```powershell
irm https://raw.githubusercontent.com/NoomexAI/raven-desktop/main/management/install.ps1 | iex
```

PowerShell shows the build stages. The script appends detailed output to `installation.log` in the same folder, including when a build fails. When the ZIP is ready, continue with [Run Raven](#run-raven). Install Ollama separately if you want to use local models.

### Build on macOS or Linux with a shell script

Open a terminal in the folder where you want the Raven ZIP. The script downloads portable Node.js and Raven’s current `main` branch, builds the ZIP, and cleans up its temporary files. [Read the build script](management/install.sh)

```sh
curl -fsSL https://raw.githubusercontent.com/NoomexAI/raven-desktop/main/management/install.sh | sh
```

On macOS, Electron Builder can automatically use a signing certificate from your Keychain, **which can slow down a local test build considerably**. To skip automatic certificate discovery, run these commands in the same terminal. This setting applies to the current shell session. If you’ve explicitly configured a signing identity, Electron Builder can still use it. [Electron Builder macOS signing](https://www.electron.build/v26/docs/features/code-signing/code-signing-mac/)

```sh
export CSC_IDENTITY_AUTO_DISCOVERY=false
curl -fsSL https://raw.githubusercontent.com/NoomexAI/raven-desktop/main/management/install.sh | sh
```

The script saves the ZIP and appends detailed build output to `installation.log` in that folder. When the ZIP is ready, continue with [Run Raven](#run-raven).

### Build manually

Install Node.js 24 with npm, then clone or download this repository. Build on the OS you intend to run Raven on. The packaging script supports Windows, macOS, and Linux and uses the architecture of your Node.js installation (`x64` or `arm64`). The first build needs internet access to download dependencies and packaging tools. [Download Node.js](https://nodejs.org/en/download)

Packaging and first-launch setup have been verified on **Windows (x64)** and **macOS (Apple Silicon)**. Testing is pending on Linux and Intel Macs.

From the repository root, run the following commands.

```sh
cd raven-ui
npm ci
npm run package
```

The ZIP appears in the repository’s `dist/` folder, for example `raven-desktop-0-1-0-win-x64-<suffix>.zip`. `npm run package` detects your OS automatically. You can also specify the current OS with `npm run package:win`, `npm run package:mac`, or `npm run package:linux`.

To disable automatic signing certificate discovery on macOS, run these commands from `raven-ui/` after `npm ci`.

```sh
export CSC_IDENTITY_AUTO_DISCOVERY=false
npm run package
```

## Run Raven

1. Extract the ZIP into a writable location and keep the extracted files together.
2. Open `raven.exe` on Windows, `Raven.app` on macOS, or run `./raven` from the extracted folder on Linux.
3. On first launch, Raven opens **Set up Raven**. It needs an internet connection to download Python and the backend, which it installs in `runtimes/` beside the app. The **Setup activity** panel shows download and installation progress.
4. Keep Raven open until setup finishes. Raven uses pip to download the backend packages from PyPI, and download speeds can vary by region. On slower connections to PyPI, setup can take 30–40 minutes. The main workspace opens automatically when the local backend is ready.
5. Open **Settings → Models** to configure a language model and an embedding model. To run them on your machine, follow [Local models with Ollama](#local-models-with-ollama). Then create a knowledge in **Library** and ingest files. Use **Help** in Raven for step-by-step guides.

**PDF ingestion is lossy.** The content Raven extracts for search and reconstruction may lose some of the original layout, formatting, and visual details.

Setup normally runs once. On later launches, Raven reuses the installed environment and opens the workspace directly.

If setup fails, look beside the app for `.raven/logs/bootstrap-error.log`. Raven saves the latest setup failure even when backend logging is set to **None**. You can also use **Copy diagnostics** on the setup page.

If you move or rename the extracted app folder, Raven opens **Repair Raven setup** on the next launch to rebuild the Python environment for the new location. Move the entire folder together so your library and conversations in `raven-home/` move with it.

## Local models with Ollama

Ollama is optional. If you want to use cloud-hosted models, skip this section and choose **LiteLLM** in **Settings → Models**. Select a cloud provider and supply any credentials it requires.

1. Install Ollama separately from Raven using the download for your operating system. [Download Ollama](https://ollama.com/download)
2. Keep Ollama running while you use local models in Raven. On Windows and macOS, open the Ollama app. On Linux, start the Ollama service or run `ollama serve` in a terminal for a manual install. [Ollama Linux setup](https://docs.ollama.com/linux#start-ollama)
3. Download a language model and an embedding model from a terminal. This example uses Gemma 4 for chat and tool use and Nomic Embed Text for embeddings. [Gemma 4](https://ollama.com/library/gemma4:e2b) · [Nomic Embed Text](https://ollama.com/library/nomic-embed-text)

   ```sh
   ollama pull gemma4:e2b
   ollama pull nomic-embed-text
   ```

4. In Raven, open **Settings → Models** and click **Refresh**. Select **Ollama** for both model roles, choose the downloaded models, and click **Apply model pair**. Wait for **Models ready** in the status bar before ingesting documents or starting an agent conversation.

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
