import { BrowserWindow, dialog } from 'electron'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { evidenceChannels, parseEvidenceDocument } from '../../shared/evidence'

const maxEvidenceBytes = 10 * 1024 * 1024

export function registerEvidenceFiles(
  handle: (channel: string, handler: (...args: unknown[]) => unknown) => void
): void {
  handle(evidenceChannels.save, async (value) => {
    const document = parseEvidenceDocument(value)
    const content = `${JSON.stringify(document, null, 2)}\n`
    if (Buffer.byteLength(content) > maxEvidenceBytes)
      throw new Error('Evidence exports cannot exceed 10 MB.')
    const options = {
      title: 'Export evidence',
      defaultPath: 'evidence.json',
      filters: [{ name: 'JSON evidence', extensions: ['json'] }],
      properties: ['showOverwriteConfirmation', 'createDirectory'] as (
        'showOverwriteConfirmation' | 'createDirectory'
      )[]
    }
    const window = BrowserWindow.getFocusedWindow()
    const result = await (window
      ? dialog.showSaveDialog(window, options)
      : dialog.showSaveDialog(options))
    if (result.canceled || !result.filePath) return null
    if (extname(result.filePath).toLowerCase() !== '.json')
      throw new Error('Use a .json filename for evidence exports.')
    await writeFile(result.filePath, content, 'utf8')
    return result.filePath
  })
  handle(evidenceChannels.open, async () => {
    const options = {
      title: 'Open evidence',
      filters: [{ name: 'JSON evidence', extensions: ['json'] }],
      properties: ['openFile'] as 'openFile'[]
    }
    const window = BrowserWindow.getFocusedWindow()
    const result = await (window
      ? dialog.showOpenDialog(window, options)
      : dialog.showOpenDialog(options))
    if (result.canceled || !result.filePaths[0]) return null
    const path = result.filePaths[0]
    const info = await stat(path)
    if (!info.isFile() || info.size > maxEvidenceBytes)
      throw new Error('Choose an evidence JSON file no larger than 10 MB.')
    const text = await readFile(path, 'utf8')
    if (Buffer.byteLength(text) > maxEvidenceBytes)
      throw new Error('Evidence files cannot exceed 10 MB.')
    let value: unknown
    try {
      value = JSON.parse(text.replace(/^\uFEFF/, ''))
    } catch {
      throw new Error('The selected file is not valid JSON.')
    }
    return { path, document: parseEvidenceDocument(value) }
  })
}
