# Keyboard navigation（键盘导航）

Five keyboard behaviours for DSH navigation, and nothing else.

## Install

```sh
dsh plugin add dsh-keynav
# or straight from this repository, before the npm release:
dsh plugin add git+https://github.com/lijianbin2/dsh-keynav.git
```

In the Web GUI the same bundle also installs from **Plugins → Add plugin** with a
local directory. Requires DSH `>=0.2.2-rc.5 <0.3.0-0`.

## Behaviours

| Keys (Windows / macOS Desktop) | Keys (Web) | What it does |
| --- | --- | --- |
| `Ctrl + ↑` / `Ctrl + ↓` | unbound by default | Moves the selection inside the **plugin area**: the sidebar's panel rows in their row order, with the Conversation as the first stop. Wraps at both ends. |
| `Alt + ↑` / `Alt + ↓` | unbound by default | Moves through the **sessions of the current workspace** — never across workspaces. One Session per press, wrapping inside that workspace. |
| `Shift + ↑` / `Shift + ↓` | same fixed local keys | Steps through the **conversations with a green unread dot** in the current workspace, wrapping at both ends, from either the panel or the conversation area. Fixed keys (not rebindable). |
| `1` – `9` | same fixed local keys | Adapts to each question's option count N: `1`–`N` pick the matching option by default (single-select submits automatically, multi-select toggles until Submit); `N+1` focuses the custom answer field for free-text input. Optionless questions accept typing directly. |
| `Ctrl + J` | `Ctrl + Alt + J` | Returns to the Conversation and puts the caret in the current Session's input box. With no Session presented, restores the first row of the anchored workspace and focuses it. |
| `↑` / `↓` in an empty composer | same fixed local input | Recalls the most recent sent message; repeated `↑` goes older, `↓` goes newer and clears the draft after the newest item. Edited text is never clobbered. |
| `Ctrl + M` | `Ctrl + Alt + M` | Opens DSH's official model selector (`/model`) without changing the current draft; the pick is then written to every other unarchived Session of the current workspace. |
| `Ctrl + F` | `Ctrl + Alt + F` | Opens a find bar under the composer in the current conversation; type a phrase and press Enter to jump between matches. |
| `Alt + Home` | `Alt + Home` | Jumps to the **first** Session of the current workspace's session list. |
| `Alt + End` | `Alt + End` | Jumps to the **last** Session of that list. |
| `Ctrl + Alt + D` (Windows, system-wide) | same | Shows or hides the DSH desktop window, even while another application has focus. Registered by the Host half, not by the shortcut catalog. |

On macOS `Ctrl` is `Cmd` (`primary`). The nine editable commands appear in
**Settings → General → Keyboard shortcuts**, where they can be rebound, cleared,
or restored; the plugin's panel shows their effective keycaps. Message-history
`↑`/`↓` are fixed local input and appear as read-only rows, because the shortcut
service reserves bare arrow keys for text editing.

## Global show/hide hotkey (Windows)

The Host half starts a small PowerShell helper (`host/toggle-window.ps1`) that
calls the Win32 `RegisterHotKey`/`ShowWindow` API. It is a real OS-wide hotkey:
it fires while DSH is in the background or minimized, and it hides the window
without closing the session, so showing it again resumes exactly where you left
off.

Change it in the plugin row's config:

```yaml
- id: keynav
  name: dsh-keynav
  config:
    hotkey: Ctrl+Alt+D   # Ctrl/Alt/Shift/Win plus one key: A-Z, 0-9, F1-F24, Space
```

Behaviour:

- the helper exits with the Host process, and a second instance for the same
  hotkey refuses to start;
- if another program already owns the hotkey, the Host logs a warning instead of
  failing the plugin;
- if the hotkey ever stops working, the tray icon still shows the window, and a
  normal taskbar restart brings it back.

## Message history and model selection

Message history reads the official Chat projection, in durable event order. It
includes ordinary user messages and human steering messages, but not injected
context, notices, or subagent rows. Only text from the **currently loaded**
history is recalled; images and attachments are not restored. The cursor is
per-Session and resets as soon as the recalled text is edited.

`Ctrl + M` opens the same `/model` contribution used by the slash menu. The
launcher uses a collapsed synthetic span, so opening the picker, choosing a
model, or pressing Escape leaves an existing draft untouched. Addressed
subagent Sessions do not expose Agent-bound model selection and are left alone.

Model selection in DSH is per Session, so a pick made here is then written to
the rest of the current workspace: every other unarchived Session in its list
(including the blank New Session slot) receives the same selection through the
same `session.selectModel` the official selector uses. Sessions in other
workspaces and addressed subagents are never touched, and a Session that cannot
accept the write right now (for example while it is running) is skipped with a
notice instead of failing the whole sync. Cancelling the picker syncs nothing.

`Ctrl + F` opens a find bar in the composer dock of the current conversation.
Typing only records the phrase — nothing is searched until you press Enter,
which cycles through matches in the currently rendered conversation text
(Enter: next, Shift+Enter: previous; the bar shows an `n/total` counter). Esc
closes the bar, clears the highlight and returns focus to the composer. Only
content that is actually rendered can match, so scroll older history into
view first. On Web the default is `Ctrl + Alt + F` because browsers reserve
`Ctrl + F` for their own find bar.

`Alt + Home` / `Alt + End` jump to the first or the last Session of that same
workspace list. DSH's shortcut catalog has no `Home`/`End` physical codes, so the
plugin serves these two keys itself: they work everywhere the app is focused
except a terminal or an open dialog, and they cannot be rebound in Settings.

## Which sessions Alt+↑ / Alt+↓ walks

The workspace of the Session you are looking at, with the same rows the sidebar
shows in its default view:

1. the selected blank **New Session** row, if one belongs to this workspace;
2. then **pinned** sessions;
3. then the rest, newest activity first;
4. with **archived** sessions and **subagent** children left out (the default
   archived filter hides them).

The sidebar's Workspace group must be the same one you are in; if the current
Session sits in the **Ungrouped** bucket, the step stays inside that bucket.

## Why some arrow defaults are Desktop-only

The shortcut service treats the plugin/session arrow chords as reserved for
text editing on the Web/Linux validation path, so those defaults ship for
`desktop:windows` and `desktop:macos` only; `Ctrl + J` and `Ctrl + M` also keep a
`desktop:linux` default. On Web, the plugin/session arrows are unbound until the
user assigns an admitted combination such as `Ctrl + Alt + ↑`.

Message-history `↑`/`↓` are different: they are fixed local input observed after
the composer's own controls, so they work on Web too and only act when the
composer is empty (or still exactly matches the recalled item). `Ctrl + M` uses
`Ctrl + Alt + M` on Web because bare `Ctrl + M` is not an admitted browser
binding.

On Desktop the native keyboard bridge intercepts an accepted chord before the
page sees it, so `Ctrl + ↑` inside the message input navigates the plugin area
instead of moving the caret by paragraph. That is the intended trade for these
bindings; rebind them if it gets in the way. The commands stand aside (the key is
left alone) while a dialog is open and while a terminal has focus.

## The panel

The **键盘导航 / Keyboard navigation** row in the left sidebar (order 40) opens a small page that
lists all five behaviours with their live keycaps. It is a reference page — the
plugin adds no other UI.

## Limits

- Session order reproduces the sidebar's default **sort by last update** mode.
  When the sidebar is switched to **manual order**, the step still walks newest
  first rather than your arrangement; the browser keeps that order privately.
- A workspace with a single Session does nothing on `Alt + ↑/↓` (there is
  nowhere to go).
- The plugin-area cycle covers every registered panel entry. After a panel is
  unpinned into the sidebar's **More** menu it stays in the cycle, because that
  pin list is private to the sidebar.
- With no Session presented, `Alt + ↑/↓` enters the anchored workspace list and
  `Ctrl + J` restores its first row; `Ctrl + M` and message history do nothing
  until a Session is presented (the shortcut service does not surface a blocked
  reason).
- Message history covers only text in the currently loaded Chat window; older
  pages are not fetched by the arrow gesture, and images/attachments are not
  restored.
- The plugin only runs in the browser half: no Host service, no model request, no
  network traffic. Disabling it removes the sidebar row, the panel, and all eight
  commands; saved editable-key overrides stay in the keybinding store for a
  reinstall.
- Copy ships in English, Chinese, Japanese, Spanish, French, German, Russian, and
  Portuguese; other UI languages fall back to English.
- Publishing steps for the DSH plugin markets are in [PUBLISH.md](PUBLISH.md).
