$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (!(Test-Path '../../dist/bin/uestc.js')) { throw '请先在项目根目录运行 npm run build' }
    $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    $compiler = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    & $compiler /nologo /target:winexe /win32icon:uestc.ico /out:CampusLauncher.exe CampusLauncher.cs
    if ($LASTEXITCODE) { throw '启动器编译失败' }
    Set-Content -LiteralPath node-path.txt -Value $node -Encoding UTF8
    Write-Output (Join-Path $PSScriptRoot 'CampusLauncher.exe')
} finally { Pop-Location }
