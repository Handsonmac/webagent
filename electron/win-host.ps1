$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class WinHostNative {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
    public static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")]
    public static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool SetProcessDpiAwarenessContext(IntPtr value);

    [DllImport("user32.dll")]
    public static extern uint GetDpiForWindow(IntPtr hwnd);

    [DllImport("user32.dll")]
    public static extern int SetWindowRgn(IntPtr hWnd, IntPtr hRgn, bool bRedraw);

    [DllImport("gdi32.dll")]
    public static extern IntPtr CreateRectRgn(int nLeftRect, int nTopRect, int nRightRect, int nBottomRect);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    public static extern int GetWindowRgnBox(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    public static extern IntPtr GetParent(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    public const int GWL_STYLE = -16;
    public const int GWL_EXSTYLE = -20;
    public const int GWLP_HWNDPARENT = -8;

    public const long WS_CAPTION = 0x00C00000L;
    public const long WS_THICKFRAME = 0x00040000L;
    public const long WS_MINIMIZEBOX = 0x00020000L;
    public const long WS_MAXIMIZEBOX = 0x00010000L;
    public const long WS_SYSMENU = 0x00080000L;
    public const long WS_POPUP = 0x80000000L;

    public const long WS_EX_APPWINDOW = 0x00040000L;
    public const long WS_EX_TOOLWINDOW = 0x00000080L;

    public const uint SWP_NOACTIVATE = 0x0010;
    public const uint SWP_NOZORDER = 0x0004;
    public const uint SWP_FRAMECHANGED = 0x0020;
    public const uint SWP_SHOWWINDOW = 0x0040;
    public const uint SWP_HIDEWINDOW = 0x0080;

    public const int SW_HIDE = 0;
    public const int SW_SHOWNOACTIVATE = 4;
    public const uint WM_CLOSE = 0x0010;

    public static IntPtr FindMainChromeWindow(int rootPid) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            if (!IsWindowVisible(hWnd)) return true;
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if ((int)pid != rootPid) return true;
            StringBuilder cls = new StringBuilder(64);
            GetClassName(hWnd, cls, cls.Capacity);
            if (cls.ToString().StartsWith("Chrome_WidgetWin")) {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public static IntPtr FindAnyChromeWindow(int rootPid) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if ((int)pid != rootPid) return true;
            StringBuilder cls = new StringBuilder(64);
            GetClassName(hWnd, cls, cls.Capacity);
            if (cls.ToString() == "Chrome_WidgetWin_1") {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    public static void MakeBorderlessOwned(IntPtr childHwnd, IntPtr ownerHwnd) {
        long style = GetWindowLongPtr64(childHwnd, GWL_STYLE).ToInt64();
        style &= ~(WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU);
        style |= WS_POPUP;
        SetWindowLongPtr64(childHwnd, GWL_STYLE, new IntPtr(style));

        long exStyle = GetWindowLongPtr64(childHwnd, GWL_EXSTYLE).ToInt64();
        exStyle &= ~WS_EX_APPWINDOW;
        exStyle |= WS_EX_TOOLWINDOW;
        SetWindowLongPtr64(childHwnd, GWL_EXSTYLE, new IntPtr(exStyle));

        if (ownerHwnd != IntPtr.Zero) {
            SetWindowLongPtr64(childHwnd, GWLP_HWNDPARENT, ownerHwnd);
        }

        SetWindowPos(childHwnd, IntPtr.Zero, 0, 0, 0, 0, 0x0001 | 0x0002 | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
    }

    public static void PositionClipped(IntPtr hwnd, int x, int y, int w, int h) {
        uint dpi = 96;
        try { dpi = GetDpiForWindow(hwnd); } catch {}
        if (dpi == 0) dpi = 96;
        int capH = (int)Math.Round(34.0 * dpi / 96.0);
        int totalH = h + capH;
        SetWindowPos(hwnd, IntPtr.Zero, x, y - capH, w, totalH, SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        IntPtr rgn = CreateRectRgn(0, capH, w, totalH);
        if (rgn != IntPtr.Zero) {
            SetWindowRgn(hwnd, rgn, true);
        }
        // Chrome may reset its window region while repainting after a move;
        // re-assert position + clip so the app caption strip can never
        // cover the host toolbar.
        SetWindowPos(hwnd, IntPtr.Zero, x, y - capH, w, totalH, SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        IntPtr rgn2 = CreateRectRgn(0, capH, w, totalH);
        if (rgn2 != IntPtr.Zero) {
            SetWindowRgn(hwnd, rgn2, true);
        }
    }
}
"@

# Enable Per-Monitor DPI Awareness V2 so SetWindowPos matches Electron screen.dipToScreenRect 1:1
try {
    [WinHostNative]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null
} catch {}

function Write-Resp($obj) {
    [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
}

# Find an existing browser process (and its main window) by user-data-dir: adopts a leftover instance, or the real host when a new process hands off to an old one
function Find-ExistingProfileWindow([string]$udd) {
    if ([string]::IsNullOrWhiteSpace($udd)) { return $null }
    $uddPath = $udd -replace '^--user-data-dir=', ''
    $pattern = '--user-data-dir="?'+[regex]::Escape($uddPath)+'("|\s|$)'

    $procs = @(Get-CimInstance Win32_Process | Where-Object {
        ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and
        $_.CommandLine -and
        ($_.CommandLine -match $pattern) -and
        ($_.CommandLine -notmatch '--type=')
    })
    foreach ($p in $procs) {
        $wnd = [WinHostNative]::FindMainChromeWindow([int]$p.ProcessId)
        if ($wnd -eq [IntPtr]::Zero) { $wnd = [WinHostNative]::FindAnyChromeWindow([int]$p.ProcessId) }
        if ($wnd -ne [IntPtr]::Zero) {
            return [pscustomobject]@{ hwnd = $wnd; pid = [int]$p.ProcessId }
        }
    }
    return $null
}

while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    if ([string]::IsNullOrWhiteSpace($line)) { continue }

    try {
        $req = $line | ConvertFrom-Json
        $id = $req.id
        $cmd = $req.cmd

        if ($cmd -eq 'launch') {
            $exe = [string]$req.exe
            $argsList = @($req.args)
            $ownerHwnd = [IntPtr][long]$req.ownerHwnd
            $x = [int]$req.x; $y = [int]$req.y; $w = [int]$req.w; $h = [int]$req.h

            $udd = [string](@($argsList | Where-Object { [string]$_ -like '--user-data-dir=*' } | Select-Object -First 1))

            # A leftover browser using the same profile (e.g. previous app was killed): adopt its window instead of launching a process that would hand off and exit
            $adopt = Find-ExistingProfileWindow $udd
            if ($null -ne $adopt) {
                [WinHostNative]::MakeBorderlessOwned($adopt.hwnd, $ownerHwnd)
                [WinHostNative]::PositionClipped($adopt.hwnd, $x, $y, $w, $h)
                Start-Sleep -Milliseconds 300
                [WinHostNative]::PositionClipped($adopt.hwnd, $x, $y, $w, $h)
                Write-Resp @{ id = $id; ok = $true; pid = $adopt.pid; hwnd = $adopt.hwnd.ToInt64() }
                continue
            }

            # Quote args containing spaces (userData path is "...\Nex Lite\..."):
            # unquoted, Chrome truncates --user-data-dir at the space, every slot
            # shares one profile and later launches hand off with no new window.
            $quotedArgs = @($argsList | ForEach-Object {
                $a = [string]$_
                if ($a -match '[\s"]') { '"' + ($a -replace '"', '\"') + '"' } else { $a }
            })
            $proc = Start-Process -FilePath $exe -ArgumentList $quotedArgs -PassThru
            $hostPid = $proc.Id
            $hwnd = [IntPtr]::Zero
            for ($i = 0; $i -lt 125; $i++) {
                Start-Sleep -Milliseconds 120
                if ($proc.HasExited) { break }
                $hwnd = [WinHostNative]::FindMainChromeWindow($proc.Id)
                if ($hwnd -ne [IntPtr]::Zero) { break }
            }

            # A new process may hand off to an existing instance and exit at once: look up the real host window by profile dir
            if ($hwnd -eq [IntPtr]::Zero) {
                for ($j = 0; $j -lt 50; $j++) {
                    $found = Find-ExistingProfileWindow $udd
                    if ($null -ne $found) { $hwnd = $found.hwnd; $hostPid = $found.pid; break }
                    Start-Sleep -Milliseconds 200
                }
            }

            if ($hwnd -eq [IntPtr]::Zero) {
                Write-Resp @{ id = $id; ok = $false; error = "Chrome window did not appear in time" }
                continue
            }

            [WinHostNative]::MakeBorderlessOwned($hwnd, $ownerHwnd)
            [WinHostNative]::PositionClipped($hwnd, $x, $y, $w, $h)
            Start-Sleep -Milliseconds 300
            [WinHostNative]::PositionClipped($hwnd, $x, $y, $w, $h)
            Write-Resp @{ id = $id; ok = $true; pid = $hostPid; hwnd = $hwnd.ToInt64() }
        }
        elseif ($cmd -eq 'setBounds') {
            $hwnd = [IntPtr][long]$req.hwnd
            if ([WinHostNative]::IsWindow($hwnd)) {
                $x = [int]$req.x; $y = [int]$req.y; $w = [int]$req.w; $h = [int]$req.h
                [WinHostNative]::PositionClipped($hwnd, $x, $y, $w, $h)
                Write-Resp @{ id = $id; ok = $true }
            } else {
                Write-Resp @{ id = $id; ok = $false; dead = $true }
            }
        }
        elseif ($cmd -eq 'show') {
            $hwnd = [IntPtr][long]$req.hwnd
            if ([WinHostNative]::IsWindow($hwnd)) {
                [WinHostNative]::ShowWindow($hwnd, [WinHostNative]::SW_SHOWNOACTIVATE) | Out-Null
                Write-Resp @{ id = $id; ok = $true }
            } else {
                Write-Resp @{ id = $id; ok = $false; dead = $true }
            }
        }
        elseif ($cmd -eq 'hide') {
            $hwnd = [IntPtr][long]$req.hwnd
            if ([WinHostNative]::IsWindow($hwnd)) {
                [WinHostNative]::ShowWindow($hwnd, [WinHostNative]::SW_HIDE) | Out-Null
                Write-Resp @{ id = $id; ok = $true }
            } else {
                Write-Resp @{ id = $id; ok = $false; dead = $true }
            }
        }
        elseif ($cmd -eq 'close') {
            $hwnd = [IntPtr][long]$req.hwnd
            if ([WinHostNative]::IsWindow($hwnd)) {
                [WinHostNative]::PostMessage($hwnd, [WinHostNative]::WM_CLOSE, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
            }
            Write-Resp @{ id = $id; ok = $true }
        }
        elseif ($cmd -eq 'getRect') {
            $hwnd = [IntPtr][long]$req.hwnd
            if ([WinHostNative]::IsWindow($hwnd)) {
                $rect = New-Object WinHostNative+RECT
                [WinHostNative]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
                $rgnBox = New-Object WinHostNative+RECT
                $rgnType = [WinHostNative]::GetWindowRgnBox($hwnd, [ref]$rgnBox)
                Write-Resp @{ id = $id; ok = $true; x = $rect.Left; y = $rect.Top; w = ($rect.Right - $rect.Left); h = ($rect.Bottom - $rect.Top); rgnType = $rgnType; rgnLeft = $rgnBox.Left; rgnTop = $rgnBox.Top; rgnRight = $rgnBox.Right; rgnBottom = $rgnBox.Bottom; parent = [WinHostNative]::GetParent($hwnd).ToInt64(); owner = [WinHostNative]::GetWindow($hwnd, 4).ToInt64(); visible = [WinHostNative]::IsWindowVisible($hwnd) }
            } else {
                Write-Resp @{ id = $id; ok = $false; dead = $true }
            }
        }
        elseif ($cmd -eq 'ping') {
            Write-Resp @{ id = $id; ok = $true }
        }
        else {
            Write-Resp @{ id = $id; ok = $false; error = "Unknown cmd: $cmd" }
        }
    } catch {
        Write-Resp @{ id = $req.id; ok = $false; error = $_.Exception.Message }
    }
}
