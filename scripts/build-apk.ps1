[CmdletBinding()]
param(
  [string]$BuildRoot = '',
  [ValidateSet('arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64')]
  [string]$Architecture = 'arm64-v8a',
  [switch]$Clean,
  [switch]$Prebuild,
  [switch]$Install,
  [switch]$ValidateOnly,
  [string]$SigningProperties = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$projectRoot = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot)).TrimEnd('\')
if (-not $BuildRoot) {
  $BuildRoot = if ($env:JIAODA_BUILD_ROOT) {
    $env:JIAODA_BUILD_ROOT
  } else {
    Join-Path ([IO.Path]::GetPathRoot($projectRoot)) 'japp'
  }
}
$buildRootPath = [IO.Path]::GetFullPath($BuildRoot).TrimEnd('\')
if (-not $SigningProperties) {
  $SigningProperties = Join-Path $env:USERPROFILE '.android\keystores\keystore.properties'
}
$signingPropertiesPath = [IO.Path]::GetFullPath($SigningProperties)
$releaseDirectory = Join-Path $projectRoot 'release'
$logDirectory = Join-Path $projectRoot '.build-logs'
$logPath = Join-Path $logDirectory ("build-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
$transcriptStarted = $false
$exitCode = 0

function Write-Step {
  param([string]$Message)

  Write-Host ''
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Find-Executable {
  param(
    [string]$Name,
    [string[]]$Candidates
  )

  $command = Get-Command $Name -ErrorAction SilentlyContinue
  if ($command) {
    return $command.Source
  }

  foreach ($candidate in $Candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
      return $candidate
    }
  }

  return $null
}

function Find-FirstFile {
  param([string[]]$Candidates)

  foreach ($candidate in $Candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
      return $candidate
    }
  }

  return $null
}

function Invoke-Pnpm {
  param([string[]]$Arguments)

  & $script:pnpmPath @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "pnpm command failed with exit code ${LASTEXITCODE}: pnpm $($Arguments -join ' ')"
  }
}

function Sync-Directory {
  param([string]$RelativePath)

  $source = Join-Path $projectRoot $RelativePath
  $destination = Join-Path $buildRootPath $RelativePath
  if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "Missing source directory: $source"
  }

  New-Item -ItemType Directory -Path $destination -Force | Out-Null
  & robocopy $source $destination /MIR /COPY:DAT /DCOPY:DAT /R:2 /W:1 /NFL /NDL /NJH /NJS /NP
  $robocopyCode = $LASTEXITCODE
  if ($robocopyCode -ge 8) {
    throw "Failed to sync $RelativePath (robocopy exit code $robocopyCode)"
  }
  $global:LASTEXITCODE = 0
}

function Copy-RequiredFile {
  param([string]$RelativePath)

  $source = Join-Path $projectRoot $RelativePath
  $destination = Join-Path $buildRootPath $RelativePath
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
    throw "Missing required file: $source"
  }

  $destinationDirectory = Split-Path -Parent $destination
  New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
  Copy-Item -LiteralPath $source -Destination $destination -Force
}

function Update-NativeBuildConfig {
  param(
    [string]$GradleFile,
    [string]$VersionName,
    [int]$VersionCode,
    [string]$PackageId
  )

  if (-not (Test-Path -LiteralPath $GradleFile -PathType Leaf)) {
    throw "Android build.gradle was not found: $GradleFile"
  }

  $content = [IO.File]::ReadAllText($GradleFile)
  $updated = [regex]::Replace(
    $content,
    'versionCode\s+\d+',
    "versionCode $VersionCode",
    1
  )
  $updated = [regex]::Replace(
    $updated,
    'versionName\s+"[^"]+"',
    "versionName `"$VersionName`"",
    1
  )
  $updated = [regex]::Replace(
    $updated,
    "applicationId\s+'[^']+'",
    "applicationId '$PackageId'",
    1
  )
  $updated = [regex]::Replace(
    $updated,
    "namespace\s+'[^']+'",
    "namespace '$PackageId'",
    1
  )

  if ($updated -notmatch 'buildStagingDirectory') {
    $stagingBlock = @'
    // Keep generated native paths short enough for Windows' legacy MAX_PATH limit.
    externalNativeBuild {
        cmake {
            buildStagingDirectory file("../../.c")
        }
    }
'@
    $updated = [regex]::Replace(
      $updated,
      '(?m)^android\s*\{',
      "android {`r`n$stagingBlock",
      1
    )
  }

  if ($updated -ne $content) {
    [IO.File]::WriteAllText(
      $GradleFile,
      $updated,
      [Text.UTF8Encoding]::new($false)
    )
    Write-Host "Updated native version/package settings in build.gradle"
  }
}

function Update-ReleaseSigningConfig {
  param(
    [string]$GradleFile,
    [string]$KeystorePropertiesFile
  )

  if (-not (Test-Path -LiteralPath $GradleFile -PathType Leaf)) {
    throw "Android build.gradle was not found: $GradleFile"
  }
  if (-not (Test-Path -LiteralPath $KeystorePropertiesFile -PathType Leaf)) {
    throw "Missing Android signing configuration: $KeystorePropertiesFile"
  }

  $content = [IO.File]::ReadAllText($GradleFile)
  $updated = $content

  $gradleKeystorePath = $KeystorePropertiesFile.Replace('\', '/').Replace("'", "\'")
  if ($updated -notmatch 'Jiaoda Life release signing configuration') {
    $updated = [regex]::Replace(
      $updated,
      '(?s)def releaseKeystorePropertiesFile = .*?releaseKeystoreProperties\.load\(.*?\)\r?\n',
      '',
      1
    )
    $keystoreLoader = @'
// Jiaoda Life release signing configuration
def releaseKeystorePropertiesFile = new File("__KEYSTORE_PROPERTIES__")
if (!releaseKeystorePropertiesFile.exists()) {
    throw new GradleException("Missing Android signing configuration: ${releaseKeystorePropertiesFile}")
}
def releaseKeystoreProperties = new java.util.Properties()
releaseKeystoreProperties.load(new java.io.FileInputStream(releaseKeystorePropertiesFile))

'@
    $keystoreLoader = $keystoreLoader.Replace('__KEYSTORE_PROPERTIES__', $gradleKeystorePath)
    $updated = [regex]::Replace(
      $updated,
      '(?m)^android\s*\{',
      "${keystoreLoader}android {",
      1
    )
  }

  if ($updated -notmatch 'Jiaoda release signing config') {
    $releaseConfig = @'
        // Jiaoda release signing config
        release {
            storeFile file(releaseKeystoreProperties.getProperty("storeFile"))
            storePassword releaseKeystoreProperties.getProperty("storePassword")
            keyAlias releaseKeystoreProperties.getProperty("keyAlias")
            keyPassword releaseKeystoreProperties.getProperty("keyPassword")
        }
'@
    $updated = [regex]::Replace(
      $updated,
      '(?m)^(\s*)signingConfigs\s*\{',
      "`$1signingConfigs {`r`n$releaseConfig",
      1
    )
  }

  $updated = [regex]::Replace(
    $updated,
    '(?s)(buildTypes\s*\{.*?release\s*\{.*?)signingConfig\s+signingConfigs\.debug',
    '${1}signingConfig signingConfigs.release',
    1
  )

  if (
    $updated -notmatch '(?s)release\s*\{.*?signingConfig\s+signingConfigs\.release'
  ) {
    throw 'Could not switch the release build type to the release signing configuration.'
  }

  if ($updated -ne $content) {
    [IO.File]::WriteAllText(
      $GradleFile,
      $updated,
      [Text.UTF8Encoding]::new($false)
    )
    Write-Host 'Configured release signing in build.gradle'
  }
}

function Clear-NativeBuildCaches {
  param([string]$BuildRootPath)

  $resolvedBuildRoot = [IO.Path]::GetFullPath($BuildRootPath).TrimEnd('\') + '\'
  $relativeCachePaths = @(
    'android\.c',
    'android\.cxx',
    'node_modules\expo-modules-core\android\.cxx',
    'node_modules\react-native-screens\android\.cxx'
  )
  foreach ($relativeCachePath in $relativeCachePaths) {
    $cachePath = [IO.Path]::GetFullPath(
      (Join-Path $BuildRootPath $relativeCachePath)
    )
    if (-not $cachePath.StartsWith(
      $resolvedBuildRoot,
      [StringComparison]::OrdinalIgnoreCase
    )) {
      throw "Refusing to clear a native cache outside the build root: $cachePath"
    }
    if (Test-Path -LiteralPath $cachePath -PathType Container) {
      Remove-Item -LiteralPath $cachePath -Recurse -Force
    }
  }
}

function Invoke-GradleBuild {
  param(
    [string[]]$Arguments,
    [string]$LogPath
  )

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
    # Windows PowerShell treats native stderr such as javac notes as
    # terminating errors when ErrorActionPreference is Stop.
    $ErrorActionPreference = 'Continue'
    if ($hasNativePreference) {
      Set-Variable -Name PSNativeCommandUseErrorActionPreference -Value $false
    }
    & '.\gradlew.bat' @Arguments 2>&1 |
      Tee-Object -FilePath $LogPath |
      Out-Host
    return $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previousErrorAction
    if ($hasNativePreference) {
      Set-Variable `
        -Name PSNativeCommandUseErrorActionPreference `
        -Value $previousNativePreference
    }
  }
}

try {
  if ($projectRoot -eq $buildRootPath) {
    throw 'BuildRoot must be a separate short-path directory; do not build in the project root.'
  }
  if ($buildRootPath.StartsWith("$projectRoot\", [StringComparison]::OrdinalIgnoreCase)) {
    throw 'BuildRoot cannot be inside the project root because Windows native path limits may still be exceeded.'
  }
  if ($buildRootPath -eq [IO.Path]::GetPathRoot($buildRootPath).TrimEnd('\')) {
    throw 'BuildRoot cannot be a drive root.'
  }

  New-Item -ItemType Directory -Path $releaseDirectory -Force | Out-Null
  New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
  Start-Transcript -Path $logPath -Force | Out-Null
  $transcriptStarted = $true

  Write-Step 'Checking build tools'

  $nodeCandidates = @(
    'C:\Program Files\nodejs\node.exe',
    'C:\Program Files (x86)\nodejs\node.exe',
    $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe' } else { $null }),
    'D:\tool\nodejs\node.exe',
    'D:\nodejs\node.exe'
  )
  $pnpmCandidates = @(
    'C:\Program Files\nodejs\pnpm.cmd',
    $(if ($env:APPDATA) { Join-Path $env:APPDATA 'npm\pnpm.cmd' } else { $null }),
    $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'pnpm\pnpm.exe' } else { $null }),
    'D:\tool\nodejs\pnpm.cmd'
  )

  if ($env:USERPROFILE) {
    $runtimeRoot = Join-Path $env:USERPROFILE '.cache\codex-runtimes'
    if (Test-Path -LiteralPath $runtimeRoot -PathType Container) {
      $runtimeDirectories = @()
      $currentRuntime = Get-Item -LiteralPath (Join-Path $runtimeRoot 'codex-primary-runtime') -ErrorAction SilentlyContinue
      if ($currentRuntime) {
        $runtimeDirectories += $currentRuntime
      }
      $currentRuntimeFullName = if ($currentRuntime) { $currentRuntime.FullName } else { '' }
      $runtimeDirectories += Get-ChildItem -LiteralPath $runtimeRoot -Directory |
        Where-Object {
          $_.Name -like 'codex-primary-runtime*' -and
          $_.FullName -ne $currentRuntimeFullName
        } |
        Sort-Object LastWriteTime -Descending
      foreach ($runtimeDirectory in $runtimeDirectories) {
        $nodeCandidates += Join-Path $runtimeDirectory.FullName 'dependencies\node\bin\node.exe'
        $pnpmCandidates += Join-Path $runtimeDirectory.FullName 'dependencies\bin\fallback\pnpm.cmd'
      }
    }
  }

  $nodePath = Find-FirstFile -Candidates $nodeCandidates
  if (-not $nodePath) {
    $nodePath = Find-Executable -Name 'node.exe' -Candidates @()
  }

  $script:pnpmPath = Find-FirstFile -Candidates $pnpmCandidates
  if (-not $script:pnpmPath) {
    $script:pnpmPath = Find-Executable -Name 'pnpm.cmd' -Candidates @()
  }
  if (-not $script:pnpmPath) {
    $script:pnpmPath = Find-Executable -Name 'pnpm.exe' -Candidates @()
  }

  $javaCandidates = @(
    $(if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin\java.exe' } else { $null }),
    'D:\tool\JAVA\bin\java.exe',
    'C:\Program Files\Android\Android Studio\jbr\bin\java.exe',
    $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'Programs\Android Studio\jbr\bin\java.exe' } else { $null })
  )
  $javaPath = Find-FirstFile -Candidates $javaCandidates
  if (-not $javaPath) {
    $javaPath = Find-Executable -Name 'java.exe' -Candidates @()
  }

  $sdkCandidates = @(
    $env:ANDROID_HOME,
    $env:ANDROID_SDK_ROOT,
    $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'Android\Sdk' } else { $null }),
    $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE '.android-sdk' } else { $null })
  )
  $androidSdk = $sdkCandidates |
    Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) } |
    Select-Object -First 1

  if (-not $nodePath) {
    throw 'Node.js was not found. Install Node.js 20 or newer and reopen the terminal.'
  }
  if (-not $script:pnpmPath) {
    throw 'pnpm was not found. Install pnpm and reopen the terminal.'
  }
  if (-not $javaPath) {
    throw 'Java was not found. Set JAVA_HOME or install the Android Studio bundled JDK.'
  }
  if (-not $androidSdk) {
    throw 'Android SDK was not found. Set ANDROID_HOME or install the Android SDK.'
  }

  $legacySigningPropertiesPath = Join-Path $buildRootPath 'android\keystore.properties'
  if (
    -not (Test-Path -LiteralPath $signingPropertiesPath -PathType Leaf) -and
    (Test-Path -LiteralPath $legacySigningPropertiesPath -PathType Leaf)
  ) {
    $signingDirectory = Split-Path -Parent $signingPropertiesPath
    New-Item -ItemType Directory -Path $signingDirectory -Force | Out-Null
    Copy-Item -LiteralPath $legacySigningPropertiesPath -Destination $signingPropertiesPath -Force
    Write-Host "Migrated release signing configuration to $signingPropertiesPath"
  }
  if (-not (Test-Path -LiteralPath $signingPropertiesPath -PathType Leaf)) {
    throw "Missing Android signing configuration: $signingPropertiesPath. Run scripts\setup-signing.ps1 to recreate it before building."
  }

  $env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $javaPath)
  $env:ANDROID_HOME = $androidSdk
  $env:ANDROID_SDK_ROOT = $androidSdk
  $env:NODE_ENV = 'production'
  $env:Path = "$(Split-Path -Parent $nodePath);$env:Path"

  $appConfigPath = Join-Path $projectRoot 'app.json'
  $appConfig = [IO.File]::ReadAllText(
    $appConfigPath,
    [Text.UTF8Encoding]::new($false)
  ) | ConvertFrom-Json
  $versionName = [string]$appConfig.expo.version
  $versionCode = [int]$appConfig.expo.android.versionCode
  $packageId = [string]$appConfig.expo.android.package
  if (-not $versionName -or $versionCode -le 0 -or -not $packageId) {
    throw 'app.json must contain expo.version, expo.android.versionCode and expo.android.package.'
  }

  Write-Host "Node: $nodePath"
  Write-Host "pnpm: $script:pnpmPath"
  Write-Host "Java: $javaPath"
  Write-Host "Android SDK: $androidSdk"
  Write-Host "App: $packageId $versionName ($versionCode), $Architecture"
  Write-Host "Build directory: $buildRootPath"
  Write-Host "Signing properties: $signingPropertiesPath"

  if ($ValidateOnly) {
    Write-Step 'Validation completed. No files were built.'
    return
  }

  Write-Step 'Synchronizing application sources'
  New-Item -ItemType Directory -Path $buildRootPath -Force | Out-Null
  foreach ($relativeDirectory in @('src', 'assets', 'plugins')) {
    Sync-Directory -RelativePath $relativeDirectory
  }
  foreach ($relativeFile in @(
    'App.tsx',
    'app.json',
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    '.npmrc',
    'tsconfig.json'
  )) {
    Copy-RequiredFile -RelativePath $relativeFile
  }
  $optionalEnvFile = Join-Path $projectRoot '.env'
  if (Test-Path -LiteralPath $optionalEnvFile -PathType Leaf) {
    Copy-Item -LiteralPath $optionalEnvFile -Destination (Join-Path $buildRootPath '.env') -Force
  }

  Push-Location $buildRootPath
  try {
    Write-Step 'Installing locked dependencies'
    $registries = @(
      'https://registry.npmmirror.com/',
      'https://registry.npmjs.org/'
    )
    $dependenciesInstalled = $false
    foreach ($registry in $registries) {
      try {
        Write-Host "Using package registry: $registry"
        Invoke-Pnpm -Arguments @(
          'install',
          '--frozen-lockfile',
          '--prefer-offline',
          "--registry=$registry"
        )
        $dependenciesInstalled = $true
        break
      } catch {
        Write-Warning "$registry failed. Trying the next registry."
      }
    }
    if (-not $dependenciesInstalled) {
      throw 'Dependency installation failed on every configured package registry.'
    }

    $gradleWrapper = Join-Path $buildRootPath 'android\gradlew.bat'
    $appConfigHash = (Get-FileHash -LiteralPath (Join-Path $buildRootPath 'app.json') -Algorithm SHA256).Hash
    $prebuildStatePath = Join-Path $buildRootPath '.app-config-hash'
    $lastPrebuildHash = if (Test-Path -LiteralPath $prebuildStatePath -PathType Leaf) {
      (Get-Content -LiteralPath $prebuildStatePath -Raw).Trim()
    } else {
      ''
    }
    $nativeProjectMissing = -not (Test-Path -LiteralPath $gradleWrapper -PathType Leaf)
    $appConfigChanged = $lastPrebuildHash -ne $appConfigHash

    if ($Prebuild -or $nativeProjectMissing -or $appConfigChanged) {
      Write-Step 'Generating the Android native project'
      Invoke-Pnpm -Arguments @(
        'exec',
        'expo',
        'prebuild',
        '--platform',
        'android',
        '--no-install'
      )
      [IO.File]::WriteAllText(
        $prebuildStatePath,
        $appConfigHash,
        [Text.UTF8Encoding]::new($false)
      )
    }

    if ($Prebuild -or $nativeProjectMissing -or $appConfigChanged) {
      # prebuild replaces android/, but native dependencies keep their CMake
      # caches under node_modules. Remove the known generated caches so Ninja
      # does not reuse object files from the previous native project.
      Clear-NativeBuildCaches -BuildRootPath $buildRootPath
      Write-Step 'Cleared stale native module caches'
    }

    Write-Step 'Synchronizing native version settings'
    Update-NativeBuildConfig `
      -GradleFile (Join-Path $buildRootPath 'android\app\build.gradle') `
      -VersionName $versionName `
      -VersionCode $versionCode `
      -PackageId $packageId
    Update-ReleaseSigningConfig `
      -GradleFile (Join-Path $buildRootPath 'android\app\build.gradle') `
      -KeystorePropertiesFile $signingPropertiesPath

    Write-Step 'Running TypeScript checks'
    Invoke-Pnpm -Arguments @('exec', 'tsc', '--noEmit')

    Push-Location (Join-Path $buildRootPath 'android')
    try {
      if ($Clean) {
        Write-Step 'Cleaning Gradle and native build outputs'
        & '.\gradlew.bat' clean --console=plain --no-daemon
        if ($LASTEXITCODE -ne 0) {
          throw "Gradle clean failed with exit code $LASTEXITCODE"
        }
      }

      Write-Step "Building Release APK for $Architecture"
      $gradleArguments = @(
        'app:assembleRelease',
        "-PreactNativeArchitectures=$Architecture",
        '--no-parallel',
        '--max-workers=2',
        '--console=plain',
        '--no-daemon'
      )
      $gradleLogPath = Join-Path $logDirectory (
        'gradle-{0}.log' -f (Get-Date -Format 'yyyyMMdd-HHmmss')
      )
      $gradleExitCode = Invoke-GradleBuild `
        -Arguments $gradleArguments `
        -LogPath $gradleLogPath
      $gradleText = if (Test-Path -LiteralPath $gradleLogPath -PathType Leaf) {
        Get-Content -LiteralPath $gradleLogPath -Raw
      } else {
        ''
      }

      if (
        $gradleExitCode -ne 0 -and
        $gradleText -match 'ninja:\s+build stopped|C\+\+ build system.*failed'
      ) {
        Write-Warning 'Native build failed. Retrying once with fresh native caches.'
        Clear-NativeBuildCaches -BuildRootPath $buildRootPath
        $retryLogPath = Join-Path $logDirectory (
          'gradle-retry-{0}.log' -f (Get-Date -Format 'yyyyMMdd-HHmmss')
        )
        $gradleExitCode = Invoke-GradleBuild `
          -Arguments $gradleArguments `
          -LogPath $retryLogPath
        $gradleLogPath = $retryLogPath
      }
      if ($gradleExitCode -ne 0) {
        throw "Gradle build failed with exit code $gradleExitCode. See $gradleLogPath"
      }
    }
    finally {
      Pop-Location
    }
  }
  finally {
    Pop-Location
  }

  $rawApk = Join-Path $buildRootPath 'android\app\build\outputs\apk\release\app-release.apk'
  if (-not (Test-Path -LiteralPath $rawApk -PathType Leaf)) {
    throw "Build finished but the expected APK was not found: $rawApk"
  }

  Write-Step 'Verifying and exporting APK'
  $buildTools = Get-ChildItem -LiteralPath (Join-Path $androidSdk 'build-tools') -Directory |
    Sort-Object {
      try { [version]$_.Name } catch { [version]'0.0' }
    } -Descending |
    Select-Object -First 1
  if (-not $buildTools) {
    throw 'No Android Build Tools installation was found.'
  }

  $apkSigner = Join-Path $buildTools.FullName 'apksigner.bat'
  if (Test-Path -LiteralPath $apkSigner -PathType Leaf) {
    & $apkSigner verify --verbose $rawApk
    if ($LASTEXITCODE -ne 0) {
      throw 'APK signature verification failed.'
    }
  }

  $timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $artifactName = "jiaoda-life-v$versionName-build$versionCode-$timestamp.apk"
  $artifactPath = Join-Path $releaseDirectory $artifactName
  $latestPath = Join-Path $releaseDirectory 'jiaoda-life-latest.apk'
  Copy-Item -LiteralPath $rawApk -Destination $artifactPath -Force
  Copy-Item -LiteralPath $artifactPath -Destination $latestPath -Force

  $hash = (Get-FileHash -LiteralPath $artifactPath -Algorithm SHA256).Hash
  $sizeMb = [math]::Round((Get-Item -LiteralPath $artifactPath).Length / 1MB, 2)
  $checksumPath = Join-Path $releaseDirectory 'SHA256SUMS.txt'
  [IO.File]::WriteAllText(
    $checksumPath,
    "$hash  $artifactName`r`n",
    [Text.UTF8Encoding]::new($false)
  )

  if ($Install) {
    Write-Step 'Installing APK on the connected Android device'
    $adbPath = Join-Path $androidSdk 'platform-tools\adb.exe'
    if (-not (Test-Path -LiteralPath $adbPath -PathType Leaf)) {
      throw "adb was not found: $adbPath"
    }
    $connectedDevices = & $adbPath devices | Select-String -Pattern '\tdevice$'
    if (-not $connectedDevices) {
      throw 'No authorized Android device is connected.'
    }
    & $adbPath install -r $artifactPath
    if ($LASTEXITCODE -ne 0) {
      throw "adb install failed with exit code $LASTEXITCODE"
    }
  }

  Write-Host ''
  Write-Host 'BUILD SUCCEEDED' -ForegroundColor Green
  Write-Host "APK: $artifactPath"
  Write-Host "Latest: $latestPath"
  Write-Host "Size: $sizeMb MB"
  Write-Host "SHA-256: $hash"
  Write-Host "Checksums: $checksumPath"
}
catch {
  $exitCode = 1
  Write-Host ''
  Write-Host 'BUILD FAILED' -ForegroundColor Red
  Write-Host $_.Exception.Message -ForegroundColor Red
}
finally {
  if ($transcriptStarted) {
    Stop-Transcript | Out-Null
  }
  if (-not $ValidateOnly -and (Test-Path -LiteralPath $logPath -PathType Leaf)) {
    Write-Host "Build log: $logPath"
  }
}

if ($exitCode -ne 0) {
  exit $exitCode
}
