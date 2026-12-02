$ErrorActionPreference = 'Stop'
$binary = (Resolve-Path 'src-tauri/target/release/TapPet.exe').Path
$env:TAPPET_STARTUP_SMOKE_DIR = Join-Path $env:RUNNER_TEMP "tappet-startup-$env:GITHUB_RUN_ID"
New-Item -ItemType Directory -Force $env:TAPPET_STARTUP_SMOKE_DIR | Out-Null
$log = Join-Path $env:TAPPET_STARTUP_SMOKE_DIR 'startup.log'
$p = Start-Process -FilePath $binary -PassThru
try {
    $deadline = (Get-Date).AddSeconds(60)
    $ready = $false
    while ((Get-Date) -lt $deadline) {
        $p.Refresh()
        if ($p.HasExited) { throw "Packaged EXE exited during startup: $($p.ExitCode)" }
        if (Test-Path $log) {
            $lines = @(Get-Content $log)
            if ($lines -contains 'main-ready' -and $lines -contains 'settings-ready' -and $lines -contains 'input-worker-ready' -and $lines -contains 'input-raw-registration-verified') {
                $ready = $true
                break
            }
            if (($lines -join " ") -match 'startup error:|panic:') { throw 'Native/WebView startup failed' }
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw 'EXE did not render both windows and verify background Raw Input registration' }
    $workers = @(Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $p.Id -and $_.CommandLine -match '--tappet-input-worker' })
    if ($workers.Count -ne 1) { throw 'Expected exactly one dedicated TapPet input worker' }
    Write-Host 'Packaged EXE: pet rendering, settings, independent input worker and background Raw Input registration passed'
} finally {
    if (Test-Path $log) { Get-Content $log }
    $p.Refresh()
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force }
    Remove-Item Env:TAPPET_STARTUP_SMOKE_DIR -ErrorAction SilentlyContinue
}
