# Changelog

## Unreleased

- **`Ctrl+,` and `Ctrl+Alt+,` open Settings through the shell trigger.** The desktop
  main process intercepts `Ctrl+,` on key **down** before the page sees it, so the
  plugin remembers the press and serves it on key **up**, which is not intercepted:
  if the native path already opened the shell panel the release is ignored, and a
  still-closed panel is opened by clicking the Settings trigger. `Ctrl+Alt+,` passes
  the native guard entirely. Both chords only swallow the press when that trigger was
  actually found, so an unmounted shell still reaches the built-in handler.
- **`Alt+Home` / `Alt+End` jump to the first or last Session of the current
  workspace** in the sidebar's session list. DSH's shortcut catalog cannot express
  `Home`/`End` (they are not physical codes there), so the plugin serves these two
  fixed local keys itself; the panel lists them and notes they are not rebindable.

## 1.2.2

- **Fix: one press focuses a visible but background window instead of hiding it.**
  The hotkey used to hide any visible window, so after switching to another
  application one press made DSH disappear and a second press was needed. It now
  hides only when DSH already owns the foreground; a visible-but-unfocused window
  is brought forward, and a hidden or minimized one is restored as before.

## 1.2.1

- **Fix: restoring a close-to-tray window no longer freezes the UI.** The close
  button hides the window through Electron, which keeps the page hidden, so a bare
  `ShowWindow` produced a visible but frozen frame. The helper now shows that state
  the same way the desktop shortcut does: it relaunches the app through the shell
  with the install directory as its working directory, which reaches the
  single-instance handler and runs Electron's own `show()`/`focus()`. That launch
  needs a clean environment, so the helper drops the inherited
  `ELECTRON_RUN_AS_NODE` first. Windows the helper hid itself keep an instant
  symmetric show, and minimizing keeps a direct restore.

## 1.2.0

- **Windows-wide show/hide hotkey (`Ctrl+Alt+D`).** The Host half starts a small
  PowerShell helper that registers an OS-level hotkey and toggles the DSH window,
  so it works while DSH is unfocused or minimized. Configurable through the row's
  `config.hotkey`; the helper exits with the Host and never runs twice for the
  same key.
- **`↑` / `↓` recall sent messages from an empty composer.** Repeated `↑` goes
  older, `↓` goes newer and clears the draft after the newest item; editing a
  recalled message hands the arrows back to the editor. Reads the official Chat
  projection and restores text only from currently loaded history.
- **`Ctrl+M` opens DSH's official model selector** without changing an existing
  draft. Uses `Ctrl+Alt+M` on Web, where bare `Ctrl+M` is not an admitted binding.
- The sidebar reference page lists all five behaviours with live editable
  keycaps, read-only fixed-arrow rows, and a note for the Host hotkey.

## 1.1.0

- **Session stepping stays inside the current workspace.** `Alt+↑ / Alt+↓` walks
  the rows of the workspace that owns the visible Session, in the sidebar's
  default last-update order (selected blank first, then pinned, then newest
  activity), and never crosses into another workspace.
- **Session stepping works with no Session presented.** Archiving the open
  conversation leaves the blank New Session page in the middle column; the step
  now enters that workspace's list from the side the arrow points at, and a
  presented-but-archived Session is handled the same way.
- **`Ctrl+J` restores a Session when none is presented**, then focuses its input
  once the Conversation mounts.
- Session stepping skips archived sessions and subagent children, matching the
  sidebar's default archived filter.
- The workspace lookup builds one Session→Workspace index per press instead of
  searching every workspace per Session.
- Dictionaries for Spanish, French, German, Russian, and Portuguese.
- `meta.detail` document with a feature image for the bundle detail page, and a
  raster `assets/icon-180.png` storefront tile for the plugin markets.
- Package metadata for the plugin market: license, keywords, `engines.dsh`, and
  `repository`.
- One stand-aside guard for dialogs and terminals instead of two checks.

## 1.0.0

- First release: `Ctrl+↑ / Ctrl+↓` cycle the sidebar plugin area (Conversation
  first), `Alt+↑ / Alt+↓` move between sessions, `Ctrl+J` focuses the current
  Session's message input.
- Sidebar entry with a keycap reference page showing the effective keycaps.
- English, Chinese, and Japanese dictionaries.
