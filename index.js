/**
 * Host half of the KeyNav bundle.
 *
 * Registers one system-wide show/hide hotkey for the DSH NEXT desktop window
 * (Windows only). The browser half cannot see keys while the window is not
 * focused, so the Host owns a small PowerShell helper that calls the Win32
 * RegisterHotKey/ShowWindow API; the helper exits with its parent and refuses to
 * run twice for the same hotkey.
 *
 * The hotkey is configured in the plugin row's `config.hotkey`
 * (cordis.patch.yml), for example `Ctrl+Alt+D`.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Accelerator used when the row config does not name one. */
const DEFAULT_HOTKEY = 'Ctrl+Alt+D'

/**
 * Accept the accelerator grammar the helper understands.
 * @param value - candidate config value.
 * @returns true for strings such as `Ctrl+Alt+D` or `Ctrl+Shift+F9`.
 */
function isHotkey(value) {
  if (typeof value !== 'string') return false
  const parts = value.split('+').map(part => part.trim()).filter(part => part !== '')
  if (parts.length < 2) return false
  const modifiers = new Set(['ctrl', 'control', 'alt', 'shift', 'win', 'meta'])
  let keys = 0
  for (const part of parts) {
    if (modifiers.has(part.toLowerCase())) continue
    keys += 1
  }
  return keys === 1
}

/**
 * Start the window-toggle helper for this Host process.
 * @param ctx - the Host plugin context.
 * @param config - the plugin row config; `hotkey` is optional.
 */
export function apply(ctx, config = {}) {
  if (process.platform !== 'win32') return
  const configured = config !== null && typeof config === 'object' ? config.hotkey : undefined
  const hotkey = isHotkey(configured) ? configured : DEFAULT_HOTKEY
  if (configured !== undefined && configured !== hotkey) {
    console.warn(`[keynav] ignoring invalid hotkey ${JSON.stringify(configured)}; using ${hotkey}`)
  }
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'host', 'toggle-window.ps1')
  ctx.effect(() => {
    let child
    try {
      child = spawn(
        'powershell.exe',
        [
          '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden',
          '-File', script,
          '-Hotkey', hotkey,
          '-ParentPid', String(process.pid),
        ],
        { stdio: 'ignore', windowsHide: true },
      )
    } catch (error) {
      console.error('[keynav] cannot start the global hotkey helper:', error)
      return () => {}
    }
    child.on('error', (error) => {
      console.error('[keynav] global hotkey helper failed:', error)
    })
    child.on('exit', (code) => {
      if (code === 2) console.warn(`[keynav] global hotkey ${hotkey} is already taken by another program`)
      else if (code === 3) console.warn('[keynav] another KeyNav hotkey helper is already running')
      else if (code !== 0 && code !== null) console.warn(`[keynav] global hotkey helper exited with ${code}`)
    })
    return () => {
      try { child.kill() } catch (error) { /* the process may already be gone */ }
    }
  }, 'keynav: global window hotkey')
}
