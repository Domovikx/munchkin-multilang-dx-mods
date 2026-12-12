# Raw window capture for the Munchkin Multilang E2E harness (adapted game-shots helper).
#
# Why this is not a plain CopyFromScreen: the game may be covered by the IDE or a
# browser, and CopyFromScreen would capture the wrong window. PrintWindow asks the
# window to render itself, but some DirectX drivers return a black frame. The script
# therefore focuses the game, grabs the client area from the screen when the game is
# really foreground, and falls back to PrintWindow (with a blank-frame check).
#
# This script is evidence tooling: it never synthesizes or edits a frame.
#
# Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File cap_window.ps1 -Out tmp/e2e/shots/main.png
#   powershell -NoProfile -ExecutionPolicy Bypass -File cap_window.ps1 -Out shot.jpg -Width 1920 -Height 1080 -Jpeg
param(
    [string]$Process = "Munchkin",
    [Parameter(Mandatory = $true)][string]$Out,
    [int]$Width = 0,
    [int]$Height = 0,
    [switch]$Jpeg,
    [switch]$IncludeFrame
)

$ErrorActionPreference = "Stop"

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class MlxShotWin32 {
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);
    [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, IntPtr pid);
    [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr hWnd, System.Text.StringBuilder text, int max);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);
    [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr hWnd, IntPtr hdc);
    [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleDC(IntPtr hdc);
    [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleBitmap(IntPtr hdc, int w, int h);
    [DllImport("gdi32.dll")] public static extern IntPtr SelectObject(IntPtr hdc, IntPtr obj);
    [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr obj);
    [DllImport("gdi32.dll")] public static extern bool DeleteDC(IntPtr hdc);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("shcore.dll")] public static extern int SetProcessDpiAwareness(int value);
    public struct RECT { public int Left, Top, Right, Bottom; }
    public struct POINT { public int X, Y; }
}
"@

Add-Type -AssemblyName System.Drawing

# DPI awareness is mandatory: without it window coordinates come back in DIP while
# CopyFromScreen works in physical pixels, so the frame is shifted at 125% scaling.
try { [void][MlxShotWin32]::SetProcessDpiAwareness(2) } catch { try { [void][MlxShotWin32]::SetProcessDPIAware() } catch { } }

$procs = Get-Process -Name $Process -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 }
if (-not $procs) { throw "process '$Process' with a window was not found (is the game running?)" }
$h = $procs[0].MainWindowHandle

$sb = New-Object System.Text.StringBuilder 256
[void][MlxShotWin32]::GetWindowTextW($h, $sb, 256)
Write-Host "window: '$($sb.ToString())'"

# Geometry: full window and client area (no title bar).
$wr = New-Object MlxShotWin32+RECT
[void][MlxShotWin32]::GetWindowRect($h, [ref]$wr)
$cr = New-Object MlxShotWin32+RECT
[void][MlxShotWin32]::GetClientRect($h, [ref]$cr)
$cp = New-Object MlxShotWin32+POINT
$cp.X = 0; $cp.Y = 0
[void][MlxShotWin32]::ClientToScreen($h, [ref]$cp)

$winW = $wr.Right - $wr.Left
$winH = $wr.Bottom - $wr.Top
$cliW = $cr.Right - $cr.Left
$cliH = $cr.Bottom - $cr.Top
$offX = $cp.X - $wr.Left
$offY = $cp.Y - $wr.Top
if ($winW -le 0 -or $winH -le 0) { throw "invalid window rectangle: ${winW}x${winH}" }

function Test-Blank([System.Drawing.Bitmap]$bmp) {
    $dark = 0
    $total = 0
    for ($x = 0; $x -lt $bmp.Width; $x += [math]::Max(1, [int]($bmp.Width / 12))) {
        for ($y = 0; $y -lt $bmp.Height; $y += [math]::Max(1, [int]($bmp.Height / 8))) {
            $c = $bmp.GetPixel($x, $y)
            $total++
            if (($c.R + $c.G + $c.B) -lt 24) { $dark++ }
        }
    }
    if ($total -eq 0) { return $true }
    return ($dark / $total) -gt 0.95
}

# Path 1: bring the game forward and capture the screen (full-quality frame).
[void][MlxShotWin32]::ShowWindowAsync($h, 9)
[MlxShotWin32]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
[void][MlxShotWin32]::SwitchToThisWindow($h, $true)
[void][MlxShotWin32]::SetForegroundWindow($h)
[MlxShotWin32]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 900
if ([MlxShotWin32]::GetForegroundWindow() -ne $h) {
    $fg = [MlxShotWin32]::GetForegroundWindow()
    $fgT = [MlxShotWin32]::GetWindowThreadProcessId($fg, [IntPtr]::Zero)
    $myT = [MlxShotWin32]::GetWindowThreadProcessId($h, [IntPtr]::Zero)
    [void][MlxShotWin32]::AttachThreadInput($fgT, $myT, $true)
    [void][MlxShotWin32]::SetForegroundWindow($h)
    [void][MlxShotWin32]::AttachThreadInput($fgT, $myT, $false)
    Start-Sleep -Milliseconds 800
}

# Recompute geometry after focusing: SW_RESTORE can move/resize the window.
[void][MlxShotWin32]::GetWindowRect($h, [ref]$wr)
[void][MlxShotWin32]::GetClientRect($h, [ref]$cr)
$cp.X = 0; $cp.Y = 0
[void][MlxShotWin32]::ClientToScreen($h, [ref]$cp)
$winW = $wr.Right - $wr.Left
$winH = $wr.Bottom - $wr.Top
$cliW = $cr.Right - $cr.Left
$cliH = $cr.Bottom - $cr.Top
$offX = $cp.X - $wr.Left
$offY = $cp.Y - $wr.Top

$bmp = $null
if ([MlxShotWin32]::GetForegroundWindow() -eq $h) {
    $sx = if ($IncludeFrame) { $wr.Left } else { $cp.X }
    $sy = if ($IncludeFrame) { $wr.Top } else { $cp.Y }
    $sw = if ($IncludeFrame) { $winW } else { $cliW }
    $sh = if ($IncludeFrame) { $winH } else { $cliH }
    $bmp = New-Object System.Drawing.Bitmap $sw, $sh
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($sx, $sy, 0, 0, $bmp.Size)
    $g.Dispose()
    Write-Host "captured from screen (game is foreground)"
} else {
    Write-Host "game is covered; trying PrintWindow (the frame may miss overlays)"
}

# Path 2: covered window -> PrintWindow, then verify the frame is not black.
if (-not $bmp) {
    try {
        $hdc = [MlxShotWin32]::GetDC($h)
        $mdc = [MlxShotWin32]::CreateCompatibleDC($hdc)
        $hbmp = [MlxShotWin32]::CreateCompatibleBitmap($hdc, $winW, $winH)
        $old = [MlxShotWin32]::SelectObject($mdc, $hbmp)
        $ok = [MlxShotWin32]::PrintWindow($h, $mdc, 2)
        if ($ok) {
            $whole = [System.Drawing.Image]::FromHbitmap($hbmp)
            $bmp = New-Object System.Drawing.Bitmap $whole
            $whole.Dispose()
        }
        [void][MlxShotWin32]::SelectObject($mdc, $old)
        [void][MlxShotWin32]::DeleteObject($hbmp)
        [void][MlxShotWin32]::DeleteDC($mdc)
        [void][MlxShotWin32]::ReleaseDC($h, $hdc)
    } catch {
        Write-Warning "PrintWindow failed: $($_.Exception.Message)"
    }
    if (-not $bmp -or (Test-Blank $bmp)) {
        if ($bmp) { $bmp.Dispose() }
        throw "capture failed: the window is covered and PrintWindow returned a blank frame. Focus the game and retry."
    }
    if (-not $IncludeFrame -and $offX -ge 0 -and $offY -ge 0 -and $cliW -gt 0 -and $cliH -gt 0) {
        $crop = New-Object System.Drawing.Bitmap $cliW, $cliH
        $gc = [System.Drawing.Graphics]::FromImage($crop)
        $gc.DrawImage($bmp, (New-Object System.Drawing.Rectangle 0, 0, $cliW, $cliH), (New-Object System.Drawing.Rectangle $offX, $offY, $cliW, $cliH), [System.Drawing.GraphicsUnit]::Pixel)
        $gc.Dispose()
        $bmp.Dispose()
        $bmp = $crop
    }
}

# Optional scale for store/guide assets (1920x1080).
if ($Width -gt 0 -and $Height -gt 0 -and ($Width -ne $bmp.Width -or $Height -ne $bmp.Height)) {
    $scaled = New-Object System.Drawing.Bitmap $Width, $Height
    $g2 = [System.Drawing.Graphics]::FromImage($scaled)
    $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g2.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g2.DrawImage($bmp, 0, 0, $Width, $Height)
    $g2.Dispose()
    $bmp.Dispose()
    $bmp = $scaled
}

$dir = Split-Path -Parent $Out
if ($dir -and !(Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
$full = [System.IO.Path]::GetFullPath((Join-Path (Get-Location) $Out))
if ($Jpeg) { $bmp.Save($full, [System.Drawing.Imaging.ImageFormat]::Jpeg) }
else { $bmp.Save($full, [System.Drawing.Imaging.ImageFormat]::Png) }
$kb = [math]::Round((Get-Item $full).Length / 1KB)
$outW = $bmp.Width; $outH = $bmp.Height
$bmp.Dispose()

Write-Host "saved: $full - ${outW}x${outH}, $kb KB"
