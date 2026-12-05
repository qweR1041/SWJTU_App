import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Linking } from 'react-native';

const GITHUB_OWNER =
  process.env.EXPO_PUBLIC_GITHUB_OWNER?.trim() ?? '';
const GITHUB_REPO =
  process.env.EXPO_PUBLIC_GITHUB_REPO?.trim() ?? '';
const NOTIFIED_VERSION_KEY = 'jiaoda.github.notified-version.v1';

type GitHubAsset = {
  name?: string;
  browser_download_url?: string;
};

type GitHubReleaseResponse = {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubAsset[];
};

export type GitHubUpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string;
  releaseUrl: string;
  apkUrl: string;
  publishedAt: string;
};

export type GitHubUpdateResult =
  | {
      status: 'not-configured';
      currentVersion: string;
    }
  | {
      status: 'up-to-date';
      currentVersion: string;
      latestVersion: string;
    }
  | {
      status: 'update-available';
      currentVersion: string;
      latestVersion: string;
      update: GitHubUpdateInfo;
    }
  | {
      status: 'error';
      currentVersion: string;
      message: string;
    };

function normalizeVersion(value: string) {
  return value.trim().replace(/^v/i, '');
}

function versionParts(value: string) {
  const normalized = normalizeVersion(value).split('-')[0] ?? '0';
  const parts = normalized
    .split('.')
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0));
  while (parts.length < 3) {
    parts.push(0);
  }
  return parts.slice(0, 3);
}

export function compareVersions(left: string, right: string) {
  const a = versionParts(left);
  const b = versionParts(right);
  for (let index = 0; index < 3; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

function currentAppVersion() {
  return normalizeVersion(Constants.expoConfig?.version ?? '0.0.0');
}

function findApkAsset(assets: GitHubAsset[] | undefined) {
  const apkAssets = (assets ?? []).filter(
    (asset) =>
      typeof asset.name === 'string' &&
      /\.apk$/i.test(asset.name) &&
      typeof asset.browser_download_url === 'string',
  );
  const preferred =
    apkAssets.find((asset) => /arm64|latest/i.test(asset.name ?? '')) ??
    apkAssets[0];
  return preferred?.browser_download_url ?? '';
}

export function isGitHubUpdateConfigured() {
  return Boolean(GITHUB_OWNER && GITHUB_REPO);
}

export async function checkGitHubUpdate(): Promise<GitHubUpdateResult> {
  const currentVersion = currentAppVersion();
  if (!isGitHubUpdateConfigured()) {
    return { status: 'not-configured', currentVersion };
  }

  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(
        GITHUB_OWNER,
      )}/${encodeURIComponent(GITHUB_REPO)}/releases/latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'jiaoda-life-update-checker',
        },
      },
    );
    if (!response.ok) {
      return {
        status: 'error',
        currentVersion,
        message:
          response.status === 404
            ? 'GitHub 仓库或最新 Release 不存在'
            : `GitHub 返回 HTTP ${response.status}`,
      };
    }
    const release = (await response.json()) as GitHubReleaseResponse;
    const latestVersion = normalizeVersion(
      String(release.tag_name ?? release.name ?? ''),
    );
    if (!latestVersion) {
      return {
        status: 'error',
        currentVersion,
        message: 'GitHub Release 没有有效版本号',
      };
    }
    if (compareVersions(latestVersion, currentVersion) <= 0) {
      return {
        status: 'up-to-date',
        currentVersion,
        latestVersion,
      };
    }

    return {
      status: 'update-available',
      currentVersion,
      latestVersion,
      update: {
        currentVersion,
        latestVersion,
        releaseName:
          String(release.name ?? '').trim() || `v${latestVersion}`,
        releaseNotes: String(release.body ?? '').trim(),
        releaseUrl: String(release.html_url ?? '').trim(),
        apkUrl: findApkAsset(release.assets),
        publishedAt: String(release.published_at ?? '').trim(),
      },
    };
  } catch {
    return {
      status: 'error',
      currentVersion,
      message: '无法连接 GitHub，请检查网络后重试',
    };
  }
}

export async function openGitHubUpdate(update: GitHubUpdateInfo) {
  const url = update.apkUrl || update.releaseUrl;
  if (!url) {
    throw new Error('该 Release 没有可打开的下载地址');
  }
  await Linking.openURL(url);
}

export async function shouldNotifyGitHubRelease(version: string) {
  try {
    const notified = await AsyncStorage.getItem(NOTIFIED_VERSION_KEY);
    return normalizeVersion(notified ?? '') !== normalizeVersion(version);
  } catch {
    return true;
  }
}

export async function markGitHubReleaseNotified(version: string) {
  try {
    await AsyncStorage.setItem(
      NOTIFIED_VERSION_KEY,
      normalizeVersion(version),
    );
  } catch {
    // A storage failure only means the next launch may check again.
  }
}
