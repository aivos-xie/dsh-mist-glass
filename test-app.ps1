param([switch]$Effort)
$ErrorActionPreference="Stop"
$env:DSH_HOME="$PWD\checks\home"
if ($Effort) {
    $sample=$env:DSH_HOME
    $env:DSH_HOME="$PWD\checks\v33\home"
    $env:MIST_DEMO_KEY="local-test-only"
    if (-not (Test-Path -LiteralPath "$env:DSH_HOME\storages\workspace.json")) {
        New-Item -ItemType Directory -Force "$env:DSH_HOME\storages" | Out-Null
        Copy-Item -LiteralPath "$sample\storages\workspace.json" -Destination "$env:DSH_HOME\storages"
        Copy-Item -LiteralPath "$sample\sessions" -Destination $env:DSH_HOME -Recurse
    }
}
$dir="$env:DSH_HOME\profiles\desktop"
New-Item -ItemType Directory -Force "$dir\node_modules\dsh-mist-glass" | Out-Null
if ($Effort) {
    Copy-Item -LiteralPath "tests\demo-models.yml" -Destination "$dir\cordis.patch.yml"
}
Copy-Item -Force -Path package.json,host.js,cordis.patch.yml -Destination "$dir\node_modules\dsh-mist-glass"
Copy-Item -Recurse -Force -Path lib -Destination "$dir\node_modules\dsh-mist-glass"
$version=(Get-Content -Raw -LiteralPath 'package.json' | ConvertFrom-Json).version
'{"name":"dsh-profile-desktop","private":true,"dependencies":{"dsh-mist-glass":"VERSION"},"dsh":{"profile":{"bundles":["@deepseek-ai/dsh-base","@deepseek-ai/dsh-web-app","@deepseek-ai/dsh-desktop-host","dsh-mist-glass"]}}}'.Replace('VERSION',$version) | Set-Content "$dir\package.json"
Start-Process -FilePath 'D:\dsh\DeepSeek Harness.exe' -WorkingDirectory "$PWD\checks" -ArgumentList "--user-data-dir=`"$PWD\checks\test-user`" --remote-debugging-port=49763 --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion" -WindowStyle Hidden -PassThru | Select-Object Id

