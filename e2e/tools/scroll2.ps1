param([int]$X, [int]$Y, [int]$Delta = -600, [int]$Times = 1)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class MlxScroll {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint dx,uint dy,int d,UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
"@
$p = Get-Process Munchkin -ErrorAction Stop
[MlxScroll]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
Start-Sleep -Milliseconds 300
[MlxScroll]::SetCursorPos($X,$Y) | Out-Null
Start-Sleep -Milliseconds 150
for ($i=0; $i -lt $Times; $i++) { [MlxScroll]::mouse_event(0x0800,0,0,$Delta,[UIntPtr]::Zero); Start-Sleep -Milliseconds 90 }
Write-Output "scrolled $X,$Y x$Times"
