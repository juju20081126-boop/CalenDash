# Runs the CalenDash installer with its wizard, screenshots each page and clicks through it.
# Works in any Windows language: the window is found by process and the buttons by their
# NSIS control IDs (1 = Install/Next/Finish, 2 = Cancel), not by their translated labels.
# Usage: powershell -ExecutionPolicy Bypass -File tests\update-e2e\installer-wizard.ps1 -Installer <exe> -OutDir <dir>
param([Parameter(Mandatory)] [string]$Installer, [Parameter(Mandatory)] [string]$OutDir)

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
Add-Type -Namespace Native -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[Native.Dpi]::SetProcessDPIAware() | Out-Null
Add-Type -Namespace Native -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdc, uint flags);
'@
$A = [System.Windows.Automation.AutomationElement]
$Tree = [System.Windows.Automation.TreeScope]

function Find-SetupWindow($processId) {
  $cond = New-Object System.Windows.Automation.PropertyCondition($A::ProcessIdProperty, $processId)
  for ($i = 0; $i -lt 60; $i++) {
    $win = $A::RootElement.FindFirst($Tree::Children, $cond)
    if ($win) { return $win }
    Start-Sleep -Milliseconds 500
  }
  throw "The CalenDash installer window never appeared."
}

function Save-Shot($win, $name) {
  # PrintWindow draws the window itself, so the shot is right even if something covers it.
  $r = $win.Current.BoundingRectangle
  $bmp = New-Object System.Drawing.Bitmap ([int]$r.Width), ([int]$r.Height)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $hdc = $g.GetHdc()
  [Native.Win]::PrintWindow([IntPtr]$win.Current.NativeWindowHandle, $hdc, 2) | Out-Null
  $g.ReleaseHdc($hdc)
  $bmp.Save((Join-Path $OutDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  Write-Host "saved $name"
}

function Find-Button($win, $controlId) {
  # NSIS buttons show up in UI Automation as panes, so match on the control ID alone.
  $cond = New-Object System.Windows.Automation.PropertyCondition($A::AutomationIdProperty, "$controlId")
  return $win.FindFirst($Tree::Descendants, $cond)
}

# The page is ready when the main button (1) is enabled and Cancel (2) is in the wanted state.
function Wait-Page($win, $cancelEnabled, $seconds) {
  for ($i = 0; $i -lt ($seconds * 4); $i++) {
    $main = Find-Button $win 1
    $cancel = Find-Button $win 2
    if ($main -and $main.Current.IsEnabled -and $cancel -and ($cancel.Current.IsEnabled -eq $cancelEnabled)) { return $main }
    Start-Sleep -Milliseconds 250
  }
  throw "The expected installer page didn't appear within $seconds s."
}

function Click($button) {
  Write-Host "clicking '$($button.Current.Name)'"
  $pattern = $null
  if ($button.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) {
    $pattern.Invoke()
  } else {
    # Panes have no Invoke pattern: send the button a click message instead (BM_CLICK).
    [Native.Win]::SendMessage([IntPtr]$button.Current.NativeWindowHandle, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
  }
}

New-Item -ItemType Directory -Force $OutDir | Out-Null
$proc = Start-Process -FilePath $Installer -PassThru
$win = Find-SetupWindow $proc.Id
$next = Wait-Page $win $true 20           # Welcome: Next and Cancel both enabled
Start-Sleep -Milliseconds 500
Save-Shot $win "wizard-1-welcome.png"
Click $next
Start-Sleep -Milliseconds 400
Save-Shot $win "wizard-2-installing.png"
$finish = Wait-Page $win $false 180       # Finish: main button enabled, Cancel disabled
Start-Sleep -Milliseconds 500
Save-Shot $win "wizard-3-finish.png"
$runBox = Find-Button $win 1203            # the Finish page's "Run CalenDash" checkbox
if ($runBox) { Write-Host "Run CalenDash checked: $([Native.Win]::SendMessage([IntPtr]$runBox.Current.NativeWindowHandle, 0x00F0, [IntPtr]::Zero, [IntPtr]::Zero) -eq 1)" }
Click $finish
$proc.WaitForExit(30000) | Out-Null
Write-Host "Installer exit code: $($proc.ExitCode)"
