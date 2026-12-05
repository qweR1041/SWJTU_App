[CmdletBinding()]
param(
  [string]$Repo = '',
  [string]$Tag = '',
  [string]$NotesFile = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$projectRoot = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot)).TrimEnd('\')
$releaseDirectory = Join-Path $projectRoot 'release'
$envFile = Join-Path $projectRoot '.env'

function Read-DotEnv {
  param([string]$Path)

  $values = @{}
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    return $values
  }
  foreach ($line in Get-Content -LiteralPath $Path -Encoding UTF8) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
      $values[$matches[1]] = $matches[2].Trim().Trim('"').Trim("'")
    }
  }
  return $values
}

$envValues = Read-DotEnv -Path $envFile
if (-not $Repo) {
  $owner = $envValues['EXPO_PUBLIC_GITHUB_OWNER']
  $repository = $envValues['EXPO_PUBLIC_GITHUB_REPO']
  if ($owner -and $repository) {
    $Repo = "$owner/$repository"
  }
}
if (-not $Repo -or $Repo -notmatch '^[^/]+/[^/]+$') {
  throw 'Repository is required. Pass -Repo owner/repository or configure EXPO_PUBLIC_GITHUB_OWNER and EXPO_PUBLIC_GITHUB_REPO in .env.'
}

$gh = Get-Command gh.exe,gh -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $gh) {
  throw 'GitHub CLI was not found. Install it, then run: gh auth login'
}
& $gh.Source auth status *> $null
if ($LASTEXITCODE -ne 0) {
  throw 'GitHub CLI is not authenticated. Run: gh auth login'
}

$appConfig = [IO.File]::ReadAllText(
  (Join-Path $projectRoot 'app.json'),
  [Text.UTF8Encoding]::new($false)
) | ConvertFrom-Json
$version = [string]$appConfig.expo.version
if (-not $Tag) {
  $Tag = "v$version"
}

$latestApk = Join-Path $releaseDirectory 'jiaoda-life-latest.apk'
$checksums = Join-Path $releaseDirectory 'SHA256SUMS.txt'
if (-not (Test-Path -LiteralPath $latestApk -PathType Leaf)) {
  throw "Release APK was not found: $latestApk. Build the APK first."
}
if (-not (Test-Path -LiteralPath $checksums -PathType Leaf)) {
  throw "Checksum file was not found: $checksums. Rebuild with the one-click build script."
}
if (-not $NotesFile) {
  $NotesFile = Join-Path $projectRoot 'release-notes.md'
}

& $gh.Source release view $Tag --repo $Repo *> $null
$releaseExists = $LASTEXITCODE -eq 0
if ($releaseExists) {
  & $gh.Source release upload $Tag $latestApk $checksums --repo $Repo --clobber
  if ($LASTEXITCODE -ne 0) {
    throw 'Failed to upload release assets.'
  }
  & $gh.Source release edit $Tag --repo $Repo --latest
  if ($LASTEXITCODE -ne 0) {
    throw 'Failed to mark the release as latest.'
  }
} else {
  $arguments = @(
    'release', 'create', $Tag,
    $latestApk,
    $checksums,
    '--repo', $Repo,
    '--title', "交大生活 $Tag",
    '--latest'
  )
  if (Test-Path -LiteralPath $NotesFile -PathType Leaf) {
    $arguments += @('--notes-file', $NotesFile)
  } else {
    $arguments += @('--generate-notes')
  }
  & $gh.Source @arguments
  if ($LASTEXITCODE -ne 0) {
    throw 'Failed to create the GitHub Release.'
  }
}

Write-Host ''
Write-Host 'GitHub Release published.' -ForegroundColor Green
Write-Host "Repository: $Repo"
Write-Host "Tag: $Tag"
Write-Host "APK: $latestApk"
Write-Host "Checksums: $checksums"
