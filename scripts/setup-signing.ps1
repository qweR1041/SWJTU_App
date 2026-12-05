[CmdletBinding()]
param(
  [string]$KeystorePath = '',
  [string]$Alias = 'jiaoda-life',
  [string]$PropertiesPath = '',
  [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if (-not $KeystorePath) {
  $KeystorePath = Join-Path $env:USERPROFILE '.android\keystores\jiaoda-life-release.jks'
}
if (-not $PropertiesPath) {
  $PropertiesPath = Join-Path $env:USERPROFILE '.android\keystores\keystore.properties'
}

$KeystorePath = [IO.Path]::GetFullPath($KeystorePath)
$PropertiesPath = [IO.Path]::GetFullPath($PropertiesPath)

if (-not (Test-Path -LiteralPath $KeystorePath -PathType Leaf)) {
  throw "Keystore was not found: $KeystorePath"
}
if ((Test-Path -LiteralPath $PropertiesPath -PathType Leaf) -and -not $Force) {
  throw "Signing properties already exist: $PropertiesPath. Use -Force to replace it."
}

$firstPassword = Read-Host 'Keystore password' -AsSecureString
$secondPassword = Read-Host 'Confirm keystore password' -AsSecureString

function ConvertFrom-SecureStringPlain {
  param([Security.SecureString]$Value)

  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

$firstPlain = ConvertFrom-SecureStringPlain $firstPassword
$secondPlain = ConvertFrom-SecureStringPlain $secondPassword
try {
  if ($firstPlain -ne $secondPlain) {
    throw 'The passwords do not match.'
  }
  if ([string]::IsNullOrWhiteSpace($firstPlain)) {
    throw 'The password cannot be empty.'
  }

  $propertiesDirectory = Split-Path -Parent $PropertiesPath
  New-Item -ItemType Directory -Path $propertiesDirectory -Force | Out-Null

  $storeFile = $KeystorePath.Replace('\', '/')
  $content = @(
    "storeFile=$storeFile",
    "storePassword=$firstPlain",
    "keyAlias=$Alias",
    "keyPassword=$firstPlain"
  ) -join "`r`n"

  [IO.File]::WriteAllText(
    $PropertiesPath,
    "$content`r`n",
    [Text.UTF8Encoding]::new($false)
  )

  Write-Host ''
  Write-Host 'Signing configuration created.' -ForegroundColor Green
  Write-Host "Keystore: $KeystorePath"
  Write-Host "Properties: $PropertiesPath"
  Write-Host "Alias: $Alias"
}
finally {
  $firstPlain = $null
  $secondPlain = $null
}
