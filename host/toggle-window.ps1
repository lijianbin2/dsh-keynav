#requires -Version 5.1
<#
  Global show/hide hotkey for the DSH NEXT desktop window.

  Runs as a hidden helper process owned by the dsh-keynav Host half. It registers
  one system-wide hotkey (RegisterHotKey) and toggles the DSH NEXT top-level
  window with ShowWindow/SetForegroundWindow. The helper exits on its own when
  its parent (the DSH Host process) disappears, and refuses to run twice for the
  same hotkey.

  Modes:
    -Hotkey 'Ctrl+Alt+D'          register and serve until the parent exits
    -Hotkey ... -ParentPid 1234   same, plus the parent watchdog
    -Hotkey ... -TestHotkey       register, report, unregister, exit
    -Hotkey ... -ToggleOnce       hide the window, show it again, report, exit
    -SelfTest                     list candidate DSH windows and exit
#>
param(
  [string]$Hotkey = 'Ctrl+Alt+D',
  [int]$ParentPid = 0,
  [switch]$SelfTest,
  [switch]$TestHotkey,
  [switch]$ToggleOnce,
  [switch]$ShowProbe,
  [switch]$ToggleProbe
)

$ErrorActionPreference = 'Stop'
$logPath = Join-Path $env:TEMP 'dsh-keynav-hotkey.log'

# The Host runs inside Electron with ELECTRON_RUN_AS_NODE=1 and this helper inherits
# it. Children inherit it too, which would make a relaunched desktop app start as
# plain Node instead of reaching its single-instance handler, so drop it here.
foreach ($name in @('ELECTRON_RUN_AS_NODE', 'ELECTRON_NO_ATTACH_CONSOLE')) {
  try { Remove-Item -LiteralPath ("Env:" + $name) -ErrorAction SilentlyContinue } catch { }
}

function Write-Log([string]$message) {
  $line = '{0} {1}' -f (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'), $message
  try { Add-Content -LiteralPath $logPath -Value $line -Encoding UTF8 } catch { }
}

$source = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

namespace DshKeyNav
{
    public static class WindowToggle
    {
        private const int SW_HIDE = 0;
        private const int SW_SHOW = 5;
        private const int SW_RESTORE = 9;
        private const int WM_HOTKEY = 0x0312;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_SHOWWINDOW = 0x0040;
        private const uint WM_ACTIVATE = 0x0006;
        private const uint WM_SETFOCUS = 0x0007;
        private const uint WM_NCACTIVATE = 0x0086;
        private const int WA_ACTIVE = 1;
        private const uint RDW_INVALIDATE = 0x0001;
        private const uint RDW_ALLCHILDREN = 0x0080;
        private const uint RDW_UPDATENOW = 0x0100;

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT { public int Left, Top, Right, Bottom; }

        [StructLayout(LayoutKind.Sequential)]
        public struct MSG
        {
            public IntPtr hwnd;
            public uint message;
            public IntPtr wParam;
            public IntPtr lParam;
            public uint time;
            public int ptX;
            public int ptY;
        }

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int maxCount);

        [DllImport("user32.dll")]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int command);

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);

        [DllImport("user32.dll")]
        private static extern bool RedrawWindow(IntPtr hWnd, IntPtr rect, IntPtr region, uint flags);

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessage(IntPtr hWnd, uint message, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool PostMessage(IntPtr hWnd, uint message, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint modifiers, uint virtualKey);

        [DllImport("user32.dll")]
        private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("user32.dll")]
        private static extern sbyte GetMessage(out MSG message, IntPtr hWnd, uint filterMin, uint filterMax);

        [DllImport("user32.dll")]
        private static extern bool TranslateMessage(ref MSG message);

        [DllImport("user32.dll")]
        private static extern IntPtr DispatchMessage(ref MSG message);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();

        [DllImport("user32.dll")]
        private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);

        [DllImport("user32.dll")]
        private static extern bool BringWindowToTop(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern IntPtr SetActiveWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern IntPtr SetFocus(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern void SwitchToThisWindow(IntPtr hWnd, bool altTab);

        private static IntPtr lastTarget = IntPtr.Zero;
        private static bool hiddenByUs = false;

        /// <summary>
        /// Make the window foreground even though this helper never had focus.
        /// Attaching to the foreground thread lifts the foreground lock that blocks
        /// a background process's SetForegroundWindow.
        /// </summary>
        public static void ForceForeground(IntPtr hwnd)
        {
            uint ignored;
            uint foregroundThread = GetWindowThreadProcessId(GetForegroundWindow(), out ignored);
            uint ourThread = GetCurrentThreadId();
            bool attached = foregroundThread != 0 && foregroundThread != ourThread
                && AttachThreadInput(foregroundThread, ourThread, true);
            try
            {
                SwitchToThisWindow(hwnd, true);
                BringWindowToTop(hwnd);
                SetForegroundWindow(hwnd);
                SetActiveWindow(hwnd);
                SetFocus(hwnd);
            }
            finally
            {
                if (attached) AttachThreadInput(foregroundThread, ourThread, false);
            }
        }

        /// <summary>Public visibility probe for the wrapper script.</summary>
        public static bool IsVisible(IntPtr hwnd) { return IsWindowVisible(hwnd); }

        /// <summary>Public minimized probe for the wrapper script.</summary>
        public static bool IsMinimizedWin(IntPtr hwnd) { return IsIconic(hwnd); }

        /// <summary>Executable that owns a window, or null when it cannot be read.</summary>
        public static string ProcessPathOfWindow(IntPtr hwnd)
        {
            try
            {
                uint pid;
                GetWindowThreadProcessId(hwnd, out pid);
                if (pid == 0) return null;
                return Process.GetProcessById((int)pid).MainModule.FileName;
            }
            catch { return null; }
        }

        /// <summary>One candidate window of the DSH NEXT process.</summary>
        public sealed class Candidate
        {
            public IntPtr Handle;
            public long Area;
            public bool Visible;
            public string Title;

            public override string ToString()
            {
                return Handle.ToInt64() + " visible=" + Visible + " area=" + Area + " title=" + Title;
            }
        }

        /// <summary>Every top-level window that belongs to the DSH NEXT desktop process.</summary>
        public static List<Candidate> FindWindows()
        {
            var list = new List<Candidate>();
            EnumWindows((handle, ignored) =>
            {
                uint pid;
                GetWindowThreadProcessId(handle, out pid);
                if (pid == 0) return true;

                string processName;
                try { processName = Process.GetProcessById((int)pid).ProcessName; }
                catch { return true; }
                if (processName.IndexOf("DSH", StringComparison.OrdinalIgnoreCase) < 0) return true;

                int length = GetWindowTextLength(handle);
                var title = new StringBuilder(length + 2);
                GetWindowText(handle, title, title.Capacity);

                RECT rect;
                GetWindowRect(handle, out rect);
                long area = Math.Max(0, rect.Right - rect.Left) * (long)Math.Max(0, rect.Bottom - rect.Top);

                list.Add(new Candidate
                {
                    Handle = handle,
                    Area = area,
                    Visible = IsWindowVisible(handle),
                    Title = title.ToString()
                });
                return true;
            }, IntPtr.Zero);
            return list;
        }

        /// <summary>Pick the main conversation window: titled, largest, visible first.</summary>
        public static IntPtr FindTarget()
        {
            var windows = FindWindows();
            Candidate best = null;
            foreach (var candidate in windows)
            {
                if (candidate.Area <= 0) continue;
                bool titled = candidate.Title.IndexOf("DeepSeek Harness", StringComparison.OrdinalIgnoreCase) >= 0;
                if (!titled) continue;
                if (best == null) { best = candidate; continue; }
                if (candidate.Visible && !best.Visible) { best = candidate; continue; }
                if (candidate.Visible == best.Visible && candidate.Area > best.Area) best = candidate;
            }
            if (best != null) return best.Handle;

            // Fallback: the largest window with a non-zero area, visible first.
            foreach (var candidate in windows)
            {
                if (candidate.Area <= 0) continue;
                if (best == null) { best = candidate; continue; }
                if (candidate.Visible && !best.Visible) { best = candidate; continue; }
                if (candidate.Visible == best.Visible && candidate.Area > best.Area) best = candidate;
            }
            return best == null ? IntPtr.Zero : best.Handle;
        }

        /// <summary>
        /// Show the window the way the desktop shortcut does.
        ///
        /// A window the app hid for close-to-tray keeps its WebContents hidden, so a
        /// bare ShowWindow produces a visible but frozen frame. Launching the app again
        /// reaches its single-instance handler, which calls show()/focus() through
        /// Electron and resumes the renderer. The launch must go through the shell and
        /// use the install directory: with CreateProcess, and without that working
        /// directory, the relaunch does not reach the handler.
        /// </summary>
        public static string RelaunchToShow(IntPtr target)
        {
            string executable = ProcessPathOfWindow(target);
            if (executable == null)
            {
                ShowNow(target, IsIconic(target));
                return "shown via win32";
            }

            try
            {
                var start = new ProcessStartInfo(executable);
                start.UseShellExecute = true;
                start.WorkingDirectory = System.IO.Path.GetDirectoryName(executable);
                Process.Start(start);
                Trace("relaunched " + executable);
            }
            catch (Exception error)
            {
                Trace("relaunch failed: " + error.Message);
                ShowNow(target, IsIconic(target));
                return "shown via win32";
            }

            var worker = new System.Threading.Thread(() =>
            {
                for (int attempt = 0; attempt < 120; attempt++)
                {
                    System.Threading.Thread.Sleep(100);
                    if (!IsWindow(target)) return;
                    if (IsWindowVisible(target) && !IsIconic(target))
                    {
                        ForceForeground(target);
                        Trace("shown via relaunch");
                        return;
                    }
                }
                if (IsWindow(target) && !IsWindowVisible(target))
                {
                    ShowNow(target, IsIconic(target));
                    Trace("shown via win32 fallback");
                }
            });
            worker.IsBackground = true;
            worker.Start();
            return "relaunching";
        }

        /// <summary>
        /// Tell Chromium the window became active again.
        ///
        /// A window hidden with ShowWindow keeps Electron's visibility state untouched,
        /// so Electron never re-focuses the page: the HWND is foreground but the renderer
        /// still believes it is blurred, and shortcuts stay dead until a real mouse click
        /// delivers a focus event. These messages replay what the window would have seen.
        /// </summary>
        public static void SyncActivation(IntPtr target)
        {
            SendMessage(target, WM_ACTIVATE, (IntPtr)WA_ACTIVE, IntPtr.Zero);
            SendMessage(target, WM_SETFOCUS, IntPtr.Zero, IntPtr.Zero);
            PostMessage(target, WM_NCACTIVATE, (IntPtr)1, IntPtr.Zero);
        }

        /// <summary>
        /// Make the window visible and force Chromium to repaint it.
        ///
        /// A window the app hid itself (close-to-tray) or one the user minimized keeps
        /// Chromium's occlusion tracker in a paused state. Showing the HWND and then
        /// toggling its topmost flag plus an immediate redraw makes the tracker
        /// re-evaluate and resume painting, which is what a frozen-looking window needs.
        /// </summary>
        public static string ShowNow(IntPtr target, bool iconic)
        {
            ShowWindow(target, iconic ? SW_RESTORE : SW_SHOW);
            ForceForeground(target);
            SyncActivation(target);
            SetWindowPos(target, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
            SetWindowPos(target, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
            RedrawWindow(target, IntPtr.Zero, IntPtr.Zero, RDW_INVALIDATE | RDW_ALLCHILDREN | RDW_UPDATENOW);
            return iconic ? "restored" : "shown";
        }

        /// <summary>
        /// Whether the window (or another window of the same process, such as a modal)
        /// currently owns the foreground.
        /// </summary>
        public static bool IsActive(IntPtr target)
        {
            IntPtr foreground = GetForegroundWindow();
            if (foreground == IntPtr.Zero) return false;
            if (foreground == target) return true;
            uint foregroundPid;
            GetWindowThreadProcessId(foreground, out foregroundPid);
            uint targetPid;
            GetWindowThreadProcessId(target, out targetPid);
            return foregroundPid != 0 && foregroundPid == targetPid;
        }

        /// <summary>
        /// Toggle the window: hide it only when it already owns the foreground,
        /// otherwise bring it forward. A visible but background window must be focused,
        /// not hidden, or one hotkey press would look like it did nothing.
        /// </summary>
        public static string Toggle()
        {
            IntPtr target = lastTarget;
            if (target == IntPtr.Zero || !IsWindow(target)) target = FindTarget();
            if (target == IntPtr.Zero) return "no DSH NEXT window found";
            lastTarget = target;

            bool visible = IsWindowVisible(target);
            bool iconic = IsIconic(target);
            if (visible && !iconic)
            {
                if (IsActive(target))
                {
                    ShowWindow(target, SW_HIDE);
                    hiddenByUs = true;
                    return "hidden";
                }
                ForceForeground(target);
                return "focused";
            }

            // We hid it ourselves, so the matching Win32 show keeps Chromium's own
            // visibility state symmetric and is instant.
            if (hiddenByUs && !iconic)
            {
                hiddenByUs = false;
                ShowWindow(target, SW_SHOW);
                ForceForeground(target);
                SyncActivation(target);
                return "shown (fast)";
            }

            hiddenByUs = false;
            // Hidden by the app (close-to-tray): only Electron's own show resumes the
            // renderer, and only the shell relaunch reaches that handler.
            if (!iconic) return RelaunchToShow(target);
            return ShowNow(target, iconic);
        }

        /// <summary>Register the hotkey, then unregister immediately.</summary>
        public static bool TestRegister(int modifiers, int virtualKey)
        {
            if (!RegisterHotKey(IntPtr.Zero, 1, (uint)modifiers, (uint)virtualKey)) return false;
            UnregisterHotKey(IntPtr.Zero, 1);
            return true;
        }

        /// <summary>Optional append-only log shared with the PowerShell wrapper.</summary>
        public static string LogPath = null;

        private static void Trace(string message)
        {
            if (LogPath == null) return;
            try
            {
                System.IO.File.AppendAllText(LogPath,
                    DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + message + Environment.NewLine);
            }
            catch { }
        }

        /// <summary>Serve the hotkey until the parent process disappears.</summary>
        public static int Run(int modifiers, int virtualKey, int parentPid)
        {
            if (!RegisterHotKey(IntPtr.Zero, 1, (uint)modifiers, (uint)virtualKey)) return 2;

            MSG message;
            while (true)
            {
                sbyte result = GetMessage(out message, IntPtr.Zero, 0, 0);
                if (result <= 0) break;
                if (message.message == WM_HOTKEY)
                {
                    try { Trace("toggle: " + Toggle()); } catch (Exception error) { Trace("toggle failed: " + error.Message); }
                    continue;
                }
                TranslateMessage(ref message);
                DispatchMessage(ref message);
            }

            UnregisterHotKey(IntPtr.Zero, 1);
            return 0;
        }

        /// <summary>True while the owning Host process is still running.</summary>
        public static bool ParentAlive(int pid)
        {
            if (pid <= 0) return true;
            try
            {
                var process = Process.GetProcessById(pid);
                return !process.HasExited;
            }
            catch { return false; }
        }
    }
}
'@

Add-Type -TypeDefinition $source -Language CSharp | Out-Null

function ConvertTo-Hotkey([string]$text) {
  $modifiers = 0
  $key = $null
  foreach ($part in ($text -split '\+')) {
    $token = $part.Trim()
    if ($token -eq '') { continue }
    $lower = $token.ToLowerInvariant()
    if ($lower -eq 'ctrl' -or $lower -eq 'control') { $modifiers = $modifiers -bor 0x0002; continue }
    if ($lower -eq 'alt') { $modifiers = $modifiers -bor 0x0001; continue }
    if ($lower -eq 'shift') { $modifiers = $modifiers -bor 0x0004; continue }
    if ($lower -eq 'win' -or $lower -eq 'meta') { $modifiers = $modifiers -bor 0x0008; continue }
    if ($key -ne $null) { throw "hotkey has more than one main key: $text" }
    if ($token -match '^[A-Za-z]$') { $key = [int][char]$token.ToUpperInvariant(); continue }
    if ($token -match '^[0-9]$') { $key = [int][char]$token; continue }
    if ($token -match '^F([1-9]|1[0-9]|2[0-4])$') { $key = 0x70 + ([int]$token.Substring(1) - 1); continue }
    if ($token -match '^Space$') { $key = 0x20; continue }
    throw "unsupported hotkey key: $token"
  }
  if ($key -eq $null) { throw "hotkey has no main key: $text" }
  if ($modifiers -eq 0) { throw "hotkey needs at least one modifier: $text" }
  return @{ Modifiers = $modifiers; VirtualKey = $key }
}

try {
  if ($SelfTest) {
    $windows = [DshKeyNav.WindowToggle]::FindWindows()
    Write-Host ("candidates: " + $windows.Count)
    foreach ($window in $windows) { Write-Host ("  " + $window.ToString()) }
    $target = [DshKeyNav.WindowToggle]::FindTarget()
    Write-Host ("target: " + $target.ToInt64())
    exit 0
  }

  $parsed = ConvertTo-Hotkey $Hotkey

  if ($TestHotkey) {
    $ok = [DshKeyNav.WindowToggle]::TestRegister($parsed.Modifiers, $parsed.VirtualKey)
    Write-Host ("register " + $Hotkey + ": " + $ok)
    exit ($(if ($ok) { 0 } else { 2 }))
  }

  if ($ToggleProbe) {
    $target = [DshKeyNav.WindowToggle]::FindTarget()
    Write-Host ("active before: " + [DshKeyNav.WindowToggle]::IsActive($target))
    $result = [DshKeyNav.WindowToggle]::Toggle()
    Write-Host ("toggle: " + $result)
    Write-Host ("visible after: " + [DshKeyNav.WindowToggle]::IsVisible($target) + " active after: " + [DshKeyNav.WindowToggle]::IsActive($target))
    exit 0
  }

  if ($ShowProbe) {
    $target = [DshKeyNav.WindowToggle]::FindTarget()
    Write-Host ("target: " + $target.ToInt64())
    Write-Host ("before: visible=" + [DshKeyNav.WindowToggle]::IsVisible($target) + " iconic=" + [DshKeyNav.WindowToggle]::IsMinimizedWin($target))
    Write-Host ("exe: " + [DshKeyNav.WindowToggle]::ProcessPathOfWindow($target))
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $result = [DshKeyNav.WindowToggle]::ShowNow($target, $false)
    $sw.Stop()
    Write-Host ("result: " + $result + " in " + $sw.ElapsedMilliseconds + "ms")
    Write-Host ("after: visible=" + [DshKeyNav.WindowToggle]::IsVisible($target) + " iconic=" + [DshKeyNav.WindowToggle]::IsMinimizedWin($target))
    exit 0
  }

  if ($ToggleOnce) {
    $first = [DshKeyNav.WindowToggle]::Toggle()
    Start-Sleep -Milliseconds 900
    $second = [DshKeyNav.WindowToggle]::Toggle()
    Write-Host ("toggle: " + $first + " -> " + $second)
    exit 0
  }

  $mutexName = 'Local\dsh-keynav-hotkey-' + $parsed.Modifiers + '-' + $parsed.VirtualKey
  $mutex = New-Object System.Threading.Mutex($false, $mutexName)
  if (-not $mutex.WaitOne(0)) {
    Write-Log ("another helper already owns " + $Hotkey)
    exit 3
  }

  [DshKeyNav.WindowToggle]::LogPath = $logPath
  Write-Log ("serving " + $Hotkey + " (parent " + $ParentPid + ", electron-as-node=" + [bool](Get-Item env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue) + ")")
  $watchdog = $null
  if ($ParentPid -gt 0) {
    $watchdog = New-Object System.Timers.Timer
    $watchdog.Interval = 2000
    $watchdog.AutoReset = $true
    Register-ObjectEvent -InputObject $watchdog -EventName Elapsed -SourceIdentifier 'dsh-keynav-parent' -Action {
      if (-not [DshKeyNav.WindowToggle]::ParentAlive($Event.MessageData)) {
        [Environment]::Exit(0)
      }
    } -MessageData $ParentPid | Out-Null
    $watchdog.Start()
  }
  $code = [DshKeyNav.WindowToggle]::Run($parsed.Modifiers, $parsed.VirtualKey, $ParentPid)
  Write-Log ("helper exited with " + $code)
  exit $code
}
catch {
  Write-Log ("error: " + $_.Exception.Message)
  Write-Host ("error: " + $_.Exception.Message)
  exit 1
}
