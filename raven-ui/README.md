# raven-ui

An Electron application with React and TypeScript

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)

## Project Setup

### Install

```bash
$ npm install
```

### Development

```bash
$ npm run dev
```

Run `npm run dev:setup` to preview the setup page with sample paths and progress. The preview supports live renderer updates and needs only the Node dependencies.

### Build

Run the build on the target OS from this directory. The commands use the architecture of the installed Node.js runtime.

```bash
# Automatically select the current OS
npm run package

# On Windows
npm run build:win

# On macOS
npm run build:mac

# On Linux
npm run build:linux
```

Each packaging command writes a ZIP to `dist/` at the project root, such as `raven-desktop-0-1-0-win-x64-<suffix>.zip`. Extract the ZIP into a writable location. It contains a single folder with the same name as the ZIP. Open `raven.exe` on Windows, `Raven.app` on macOS, or `raven` on Linux. Keep the extracted files together so Raven can set up its runtime and data in that folder on first launch.

Electron Builder downloads its ZIP tool on the first packaging run and caches it in the project.
