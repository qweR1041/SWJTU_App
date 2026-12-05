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
