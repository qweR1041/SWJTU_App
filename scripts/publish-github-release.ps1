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
  $ghCandidates = @(
    'C:\Program Files\GitHub CLI\gh.exe',
    'C:\Program Files (x86)\GitHub CLI\gh.exe',
    $(if ($env:LOCALAPPDATA) {
      Join-Path $env:LOCALAPPDATA 'GitHubCLI\gh.exe'
    } else {
      $null
    })
  )
  $ghPath = $ghCandidates |
    Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } |
    Select-Object -First 1
  if ($ghPath) {
    $gh = [pscustomobject]@{ Source = $ghPath }
  }
}
if (-not $gh) {
  throw 'GitHub CLI was not found. Install it, then run: gh auth login'
}

function Test-GitHubCliCommand {
  param([string[]]$Arguments)

  $previousErrorAction = $ErrorActionPreference
  $hasNativePreference = $null -ne (
    Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue
  )
  $previousNativePreference = if ($hasNativePreference) {
    Get-Variable -Name PSNativeCommandUseErrorActionPreference -ValueOnly
  } else {
    $null
  }
  try {
    $ErrorActionPreference = 'Continue'
    if ($hasNativePreference) {
      Set-Variable -Name PSNativeCommandUseErrorActionPreference -Value $false
    }
    & $gh.Source @Arguments 2>$null | Out-Null
    return $LASTEXITCODE -eq 0
  } finally {
    $ErrorActionPreference = $previousErrorAction
    if ($hasNativePreference) {
      Set-Variable `
        -Name PSNativeCommandUseErrorActionPreference `
        -Value $previousNativePreference
    }
  }
}

if (-not (Test-GitHubCliCommand -Arguments @('auth', 'status'))) {
  throw 'GitHub CLI is not authenticated. Run: gh auth login'
}

$appConfig = [IO.File]::ReadAllText(
  (Join-Path $projectRoot 'app.json'),
  [Text.UTF8Encoding]::new($false)
) | ConvertFrom-Json
$appName = [string]$appConfig.expo.name
$version = [string]$appConfig.expo.version
if (-not $appName -or -not $version) {
  throw 'app.json must contain expo.name and expo.version.'
}
if (-not $Tag) {
  $Tag = "v$version"
}
$releaseTitle = "$appName $Tag"

$latestApk = Join-Path $releaseDirectory 'jiaoda-life-latest.apk'
$checksums = Join-Path $releaseDirectory 'SHA256SUMS.txt'
$licenseFile = Join-Path $projectRoot 'LICENSE'
$thirdPartyNotices = Join-Path $projectRoot 'docs\THIRD_PARTY_NOTICES.md'
if (-not (Test-Path -LiteralPath $latestApk -PathType Leaf)) {
  throw "Release APK was not found: $latestApk. Build the APK first."
}
if (-not (Test-Path -LiteralPath $checksums -PathType Leaf)) {
  throw "Checksum file was not found: $checksums. Rebuild with the one-click build script."
}
if (-not (Test-Path -LiteralPath $licenseFile -PathType Leaf)) {
  throw "License file was not found: $licenseFile"
}
if (-not (Test-Path -LiteralPath $thirdPartyNotices -PathType Leaf)) {
  throw "Third-party notices were not found: $thirdPartyNotices"
}
if (-not $NotesFile) {
  $NotesFile = Join-Path $projectRoot 'release-notes.md'
}

$releaseExists = Test-GitHubCliCommand -Arguments @(
  'release', 'view', $Tag,
  '--repo', $Repo
)
if ($releaseExists) {
  & $gh.Source release upload `
    $Tag `
    $latestApk `
    $checksums `
    $licenseFile `
    $thirdPartyNotices `
    --repo $Repo `
    --clobber
  if ($LASTEXITCODE -ne 0) {
    throw 'Failed to upload release assets.'
  }
  & $gh.Source release edit `
    $Tag `
    --repo $Repo `
    --title $releaseTitle `
    --latest
  if ($LASTEXITCODE -ne 0) {
    throw 'Failed to mark the release as latest.'
  }
} else {
  $arguments = @(
    'release', 'create', $Tag,
    $latestApk,
    $checksums,
    $licenseFile,
    $thirdPartyNotices,
    '--repo', $Repo,
    '--title', $releaseTitle,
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
