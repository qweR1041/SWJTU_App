import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

const GITHUB_OWNER =
  process.env.EXPO_PUBLIC_GITHUB_OWNER?.trim() ?? '';
const GITHUB_REPO =
  process.env.EXPO_PUBLIC_GITHUB_REPO?.trim() ?? '';
const DOWNLOAD_MIRRORS = (
  process.env.EXPO_PUBLIC_GITHUB_DOWNLOAD_MIRRORS?.trim() ||
  'https://ghfast.top/,https://gh-proxy.com/'
)
  .split(',')
  .map((value) => value.trim())
  .filter((value) => /^https?:\/\//i.test(value))
  .map((value) => (value.endsWith('/') ? value : `${value}/`));
const NOTIFIED_VERSION_KEY = 'jiaoda.github.notified-version.v1';
const MIRROR_PROBE_TIMEOUT_MS = 6_000;
const DOWNLOAD_STALL_TIMEOUT_MS = 60_000;

type GitHubAsset = {
  name?: string;
  browser_download_url?: string;
  digest?: string;
  size?: number;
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
  apkName: string;
  apkSize: number;
  apkDigest: string;
  publishedAt: string;
};

export type GitHubUpdateInstallStage =
  | 'preparing'
  | 'downloading'
  | 'verifying'
  | 'installing';

export type GitHubUpdateInstallProgress = {
  stage: GitHubUpdateInstallStage;
  bytesWritten: number;
  totalBytes: number;
  percent: number | null;
};

export class GitHubUpdateInstallPermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubUpdateInstallPermissionError';
  }
}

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
  return preferred ?? null;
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

    const apkAsset = findApkAsset(release.assets);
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
        apkUrl: String(apkAsset?.browser_download_url ?? ''),
        apkName: String(apkAsset?.name ?? ''),
        apkSize: Number(apkAsset?.size ?? 0),
        apkDigest: String(apkAsset?.digest ?? ''),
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

async function canDownloadFrom(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    MIRROR_PROBE_TIMEOUT_MS,
  );
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      headers: { Range: 'bytes=0-0' },
      signal: controller.signal,
    });
    const contentType = response.headers.get('content-type') ?? '';
    return response.ok && !/text\/html/i.test(contentType);
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function digestValue(value: string) {
  const normalized = value.trim().toLowerCase();
  return normalized.startsWith('sha256:')
    ? normalized.slice('sha256:'.length)
    : normalized;
}

function downloadCandidates(update: GitHubUpdateInfo) {
  return [
    ...DOWNLOAD_MIRRORS.map((mirror) => `${mirror}${update.apkUrl}`),
    update.apkUrl,
  ].filter((value, index, values) => value && values.indexOf(value) === index);
}

async function downloadApk(
  update: GitHubUpdateInfo,
  onProgress: (progress: GitHubUpdateInstallProgress) => void,
) {
  let lastError: unknown = null;
  for (const candidate of downloadCandidates(update)) {
    if (!(await canDownloadFrom(candidate))) {
      continue;
    }

    const safeVersion = update.latestVersion.replace(/[^0-9A-Za-z._-]/g, '_');
    const destination = new File(
      Paths.cache,
      `jiaoda-life-v${safeVersion}.apk`,
    );
    if (destination.exists) {
      destination.delete();
    }

    const controller = new AbortController();
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    const resetStallTimer = () => {
      if (stallTimer) {
        clearTimeout(stallTimer);
      }
      stallTimer = setTimeout(
        () => controller.abort(),
        DOWNLOAD_STALL_TIMEOUT_MS,
      );
    };

    try {
      resetStallTimer();
      const downloaded = await File.downloadFileAsync(
        candidate,
        destination,
        {
          idempotent: true,
          signal: controller.signal,
          onProgress: ({ bytesWritten, totalBytes }) => {
            resetStallTimer();
            onProgress({
              stage: 'downloading',
              bytesWritten,
              totalBytes,
              percent:
                totalBytes > 0
                  ? Math.min(100, (bytesWritten / totalBytes) * 100)
                  : null,
            });
          },
        },
      );

      onProgress({
        stage: 'verifying',
        bytesWritten: downloaded.size,
        totalBytes: update.apkSize || downloaded.size,
        percent: 100,
      });

      const expectedDigest = digestValue(update.apkDigest);
      if (expectedDigest) {
        const actualDigest = await downloaded.digest('SHA-256');
        if (actualDigest.toLowerCase() !== expectedDigest) {
          downloaded.delete();
          lastError = new Error('下载文件未通过 SHA-256 校验');
          continue;
        }
      }
      if (update.apkSize > 0 && downloaded.size !== update.apkSize) {
        downloaded.delete();
        lastError = new Error('下载文件大小与 Release 记录不一致');
        continue;
      }
      return downloaded;
    } catch (error) {
      lastError = error;
      if (destination.exists) {
        destination.delete();
      }
    } finally {
      if (stallTimer) {
        clearTimeout(stallTimer);
      }
    }
  }

  const detail = lastError instanceof Error ? lastError.message : '';
  throw new Error(
    detail
      ? `所有下载源均失败：${detail}`
      : '下载镜像和 GitHub 原站当前均不可用',
  );
}

export async function downloadAndInstallGitHubUpdate(
  update: GitHubUpdateInfo,
  onProgress: (progress: GitHubUpdateInstallProgress) => void = () => {},
) {
  if (!update.apkUrl) {
    throw new Error('该 Release 没有可用的 APK 安装包');
  }
  if (Platform.OS !== 'android') {
    await Linking.openURL(update.releaseUrl || update.apkUrl);
    return;
  }

  onProgress({
    stage: 'preparing',
    bytesWritten: 0,
    totalBytes: update.apkSize,
    percent: 0,
  });
  const downloaded = await downloadApk(update, onProgress);

  onProgress({
    stage: 'installing',
    bytesWritten: downloaded.size,
    totalBytes: update.apkSize || downloaded.size,
    percent: 100,
  });
  try {
    const contentUri = await getContentUriAsync(downloaded.uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 1,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/permission|security|unknown source|not allowed/i.test(message)) {
      throw new GitHubUpdateInstallPermissionError(
        '系统禁止当前应用安装未知来源应用，请先允许“交大生活”安装应用。',
      );
    }
    throw new Error('无法打开系统安装器，请检查安装权限后重试');
  }
}

export async function openInstallPermissionSettings() {
  const packageName =
    Constants.expoConfig?.android?.package ??
    'cn.edu.swjtu.jiaodalife';
  try {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
      { data: `package:${packageName}` },
    );
  } catch {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS,
      { data: `package:${packageName}` },
    );
  }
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
