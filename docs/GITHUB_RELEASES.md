# GitHub Upload and Release Guide

## Repository configuration

Create a public GitHub repository and configure its owner and name in `.env`:

```dotenv
EXPO_PUBLIC_GITHUB_OWNER=your-github-user
EXPO_PUBLIC_GITHUB_REPO=jiaoda-life
```

These are public values embedded in the app. Do not put a GitHub token in an
`EXPO_PUBLIC_*` variable.

## Upload source

```powershell
git remote add origin https://github.com/OWNER/REPOSITORY.git
git add .
git commit -m "Initial source-visible release"
git branch -M main
git push -u origin main
```

Before the first public push, complete the checks in
`docs/OPEN_SOURCE_CHECKLIST.md`. The repository is source-visible and is not
licensed as OSI open source.

## Build and publish the latest APK

1. Build with `一键编译APK.bat`.
2. Install and authenticate GitHub CLI:

```powershell
winget install GitHub.cli
gh auth login
```

3. Double-click `发布GitHubRelease.bat`, or run:

```powershell
pwsh -File scripts/publish-github-release.ps1 -Repo OWNER/REPOSITORY
```

The script:

- reads the version from `app.json`;
- uses the `v<version>` tag;
- uploads `release/jiaoda-life-latest.apk`;
- uploads `release/SHA256SUMS.txt`;
- marks the release as GitHub Latest.

## In-app update check

The app calls:

```text
GET https://api.github.com/repos/OWNER/REPOSITORY/releases/latest
```

It compares the release tag with the installed app version. A newer release
shows a startup prompt once per version, and “我的 → 关于 → 检查更新” provides a
manual check.

Only GitHub Release assets are downloaded. An APK must be attached to the
release; AAB files cannot be installed directly by Android users.

## Mainland China download mirrors

The update action downloads the APK inside the app and shows byte progress.
It probes mirror URLs in order, verifies the GitHub-provided SHA-256 digest,
and then opens the Android package installer. If every mirror fails, the
original GitHub asset URL is tried automatically.

Default mirror order:

```dotenv
EXPO_PUBLIC_GITHUB_DOWNLOAD_MIRRORS=https://ghfast.top/,https://gh-proxy.com/
```

The value is a comma-separated list of URL prefixes. Each mirror receives the
full GitHub Release asset URL as its path. Keep the trailing slash optional;
the app normalizes it. Mirror availability can change, so the GitHub original
URL always remains the final fallback. The app only sends a short availability
probe to the mirror and does not send credentials or private data.

Android requires the user to allow “install unknown apps” for 交大生活 on the
first in-app installation. This is a system-level permission and cannot be
granted silently by the app. The APK must also be signed with the same release
key as the installed version, otherwise Android rejects the update.
