$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectDir = Split-Path -Parent $scriptDir
$captureScript = Join-Path $scriptDir 'ilife798_capture.py'
$requirements = Join-Path $scriptDir 'requirements-ilife798-capture.txt'
$depsDir = Join-Path $scriptDir '.ilife798-deps'

$pythonCommand = Get-Command python,python3,py -ErrorAction SilentlyContinue |
  Select-Object -First 1
$python = $pythonCommand.Source

if (-not $python) {
  $pythonCandidates = Get-ChildItem `
    -Path "$env:LOCALAPPDATA\Programs\Python\Python*\python.exe",`
      "$env:ProgramFiles\Python*\python.exe" `
    -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending |
    Select-Object -ExpandProperty FullName
  $python = $pythonCandidates |
  Where-Object { Test-Path -LiteralPath $_ } |
  Select-Object -First 1
}

if (-not $python) {
  throw 'Python 3.9 or newer is required.'
}

New-Item -ItemType Directory -Path $depsDir -Force | Out-Null
$env:PYTHONPATH = $depsDir

& $python -c "import requests" 2>$null
if ($LASTEXITCODE -ne 0) {
  & $python -m pip install --disable-pip-version-check --target $depsDir -r $requirements
}

Set-Location -LiteralPath $projectDir
& $python $captureScript @args
