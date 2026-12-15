param([int]$X, [int]$Y, [switch]$Double)
$ErrorActionPreference = "Stop"
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class MlxClick {
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
"@
$p = Get-Process Munchkin -ErrorAction Stop
$h = $p.MainWindowHandle
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class MlxFocus {
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
[MlxFocus]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 300
[MlxClick]::SetCursorPos($X, $Y) | Out-Null
Start-Sleep -Milliseconds 150
[MlxClick]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 60
[MlxClick]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
if ($Double) {
    Start-Sleep -Milliseconds 80
    [MlxClick]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [MlxClick]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
}
Write-Output "clicked $X,$Y"
