# Changelog

## Unreleased

- **Jumps skip collapsed workspaces.** `Alt+↑/↓`, `Alt+Home/End` and the
  green-dot `Shift+↑/↓` only visit sessions in expanded workspaces (read from
  `[data-row-key^="workspace:"][aria-expanded="true"]`), never opening a
  collapsed workspace. `Ctrl+M` model sync still covers all workspaces.

## 1.3.8

- **Everything session-related now spans all workspaces.** `Alt+↑/↓` and
  `Alt+Home/End` walk all visible sessions in sidebar order across every
  workspace; `Shift+↑/↓` jumps between green unread-dot conversations across
  all workspaces (including collapsed workspaces and overflow rows, using the
  official `uiSession:sessionStatus` table with a DOM fallback); and `Ctrl+M`
  applies the picked model to every other unarchived session across all
  workspaces. Subagent sessions and failed red-dot rows are still skipped.

- **Session navigation now crosses workspaces.** `Alt+↑/↓` and
  `Alt+Home/End` walk all visible sessions in sidebar order across every
  workspace (respecting each workspace's pinned/newest-first ordering and
  skipping archived/subagent rows), instead of stopping at the current
  workspace boundary. `Ctrl+M` model sync now also covers every other
  unarchived Session across all workspaces (skipping subagents and sessions
  that refuse the write), and no longer stops at the current workspace.
- **Green-dot jumps cover collapsed workspaces too.** `Shift+↑/↓` now reads
  the official `uiSession:sessionStatus` unread table in sidebar order across
  all workspaces (with rendered DOM green dots as a fallback), instead of
  only scanning currently rendered sidebar rows.

## 1.3.7

- **Fix: digits type normally inside the answer input box.** Number-key
  question shortcuts stand aside whenever an input, textarea or editor has
  focus, so typing digits in the custom answer field or composer is never
  turned into an option pick. Focused outside inputs, `1`–`N` pick options
  and `N+1` focuses the custom field.

## 1.3.6

- **Fix: the plugin loads on DSH 0.4.0.** `engines.dsh` now also admits
  `0.4.0-rc.1` and later 0.4.x releases; the first-party interfaces this
  plugin uses are unchanged there. The session Remote lookup now tries the
  new `remote:session` associated service key first, keeping the older
  keys as fallbacks.

## 1.3.5

- **`Shift+↑` / `Shift+↓` jump between conversations with a green unread
  dot.** They step only through Sessions of the current workspace whose
  sidebar row carries the green unread dot, in sidebar order, wrapping at
  both ends; failed red dots and non-unread sessions are skipped. Served
  by a fixed local keydown listener (like Alt+Home/End) that clicks the
  green-dot row directly, from either the panel or the conversation area.
- **`1`–`9` answer DSH questions by keyboard.** Adapts to each question's
  option count N: `1`–`N` click the matching option (single-select submits
  automatically; multi-select toggles until Submit), and `N+1` enters custom
  input mode by focusing the custom answer field so digits and text type
  normally there. Optionless questions type directly.

## 1.3.4

- **Fix: the plugin loads again on DSH 0.3.0.** The previous `engines.dsh`
  range ended before `0.3.0-0`, so the upgraded host refused the whole
  bundle and the sidebar entry vanished. The range now also admits
  `0.3.0-rc.1` and later 0.3.x releases; every interface this plugin uses
  (shortcuts, layout panels, sessions, model selection, input triggers,
  composer dock) is unchanged there.

## 1.3.3

- **`Ctrl+F` searches the current conversation.** Opens a find bar under the
  composer in this conversation: type a phrase and press Enter to jump
  between matches in the rendered conversation text (Enter next,
  Shift+Enter previous, with an `n/total` counter), Esc closes. Typing
  alone searches nothing, so IME composition and focus are never
  interrupted while composing a query. Jumping uses the browser's native
  find anchored to the intended hit, so it lands reliably despite the
  host's scroll anchoring and folding; only visible content is searched
  (folded process groups and not-yet-loaded history must be
  expanded/scrolled into view first). Once you scroll or type elsewhere
  yourself, all automatic corrections stop. On Web the default is
  `Ctrl+Alt+F` because browsers reserve `Ctrl+F`.

## 1.3.2

- **A model picked with `Ctrl+M` now applies to the whole current workspace.**
  DSH stores model selection per Session, so the plugin watches the current
  Session's shared directory and, once the pick settles, writes the same
  selection (provider, model and reasoning effort) to the workspace's other
  unarchived Sessions — including the blank New Session slot — through the same
  `session.selectModel` RPC. Other workspaces and subagent Sessions are
  untouched; a Session that cannot accept the write right now is skipped and
  reported instead of failing the sync, and cancelling the picker syncs nothing.
  Sessions already carrying the picked selection are skipped, and writes go out
  in batches of eight.

## 1.3.1

- **Fix: shortcuts work immediately after the hotkey shows the window again.** A
  window hidden with `ShowWindow` keeps Electron's visibility state untouched, so
  Electron never re-focuses the page: the window was foreground but the renderer
  still behaved as blurred, and every shortcut stayed dead until a real mouse click
  delivered a focus event. The helper now replays the activation messages
  (`WM_ACTIVATE`, `WM_SETFOCUS`, `WM_NCACTIVATE`) after showing.

## 1.3.0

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
