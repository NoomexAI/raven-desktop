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

Each build prints its own output under the project root, for example `dist/raven-desktop-0-1-0-win-x64-<suffix>/`. On Windows, launch `raven.exe` directly from that folder with its neighboring files in place. On macOS, copy `Raven.app` from the DMG into a writable folder before opening it. On Linux, use the AppImage.
