$ErrorActionPreference = 'Stop'
$binary = (Resolve-Path 'src-tauri/target/release/KuroCat-TW.exe').Path
$env:KUROCAT_STARTUP_SMOKE_DIR = Join-Path $env:RUNNER_TEMP "kurocat-startup-$env:GITHUB_RUN_ID"
New-Item -ItemType Directory -Force $env:KUROCAT_STARTUP_SMOKE_DIR | Out-Null
$log = Join-Path $env:KUROCAT_STARTUP_SMOKE_DIR 'startup.log'
$p = Start-Process -FilePath $binary -PassThru
try {
    $deadline = (Get-Date).AddSeconds(60)
    $ready = $false
    while ((Get-Date) -lt $deadline) {
        $p.Refresh()
        if ($p.HasExited) { throw "Packaged EXE exited during startup: $($p.ExitCode)" }
        if (Test-Path $log) {
            $lines = @(Get-Content $log)
            if ($lines -contains 'main-ready' -and $lines -contains 'settings-ready' -and $lines -contains 'input-raw-registration-verified') {
                $ready = $true
                break
            }
            if (($lines -join " ") -match 'startup error:|panic:') { throw 'Native/WebView startup failed' }
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw 'EXE did not render both windows and verify background Raw Input registration' }
    Write-Host 'Packaged EXE: pet rendering, independent settings window and background Raw Input registration passed'
} finally {
    if (Test-Path $log) { Get-Content $log }
    $p.Refresh()
    if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force }
    Remove-Item Env:KUROCAT_STARTUP_SMOKE_DIR -ErrorAction SilentlyContinue
}
