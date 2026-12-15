param([int]$X1, [int]$Y1, [int]$X2, [int]$Y2, [int]$Steps = 12)
$ErrorActionPreference = "Stop"
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class MlxDrag {
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, int d, UIntPtr e);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
"@
$p = Get-Process Munchkin -ErrorAction Stop
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class MlxFocus2 { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); }
"@
[MlxFocus2]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
Start-Sleep -Milliseconds 250
[MlxDrag]::SetCursorPos($X1, $Y1) | Out-Null
Start-Sleep -Milliseconds 120
[MlxDrag]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 80
for ($i = 1; $i -le $Steps; $i++) {
    $x = [int]($X1 + ($X2 - $X1) * $i / $Steps)
    $y = [int]($Y1 + ($Y2 - $Y1) * $i / $Steps)
    [MlxDrag]::SetCursorPos($x, $y) | Out-Null
    Start-Sleep -Milliseconds 30
}
Start-Sleep -Milliseconds 80
[MlxDrag]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
Write-Output "dragged $X1,$Y1 -> $X2,$Y2"
