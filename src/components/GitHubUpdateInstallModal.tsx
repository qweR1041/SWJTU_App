import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  downloadAndInstallGitHubUpdate,
  GitHubUpdateInstallPermissionError,
  openInstallPermissionSettings,
  type GitHubUpdateInfo,
  type GitHubUpdateInstallProgress,
} from '../services/githubUpdate';
import { colors, radius, spacing, typography } from '../theme';

type InstallUiState = {
  title: string;
  detail: string;
  percent: number | null;
};

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return '0 MB';
  }
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function toUiState(
  version: string,
  progress: GitHubUpdateInstallProgress,
): InstallUiState {
  if (progress.stage === 'preparing') {
    return {
      title: `准备更新 v${version}`,
      detail: '正在选择可用下载镜像…',
      percent: null,
    };
  }
  if (progress.stage === 'verifying') {
    return {
      title: '正在校验安装包',
      detail: '核对 APK 大小和 SHA-256 完整性…',
      percent: 100,
    };
  }
  if (progress.stage === 'installing') {
    return {
      title: '正在打开安装器',
      detail: '下载完成，请在系统弹窗中确认安装。',
      percent: 100,
    };
  }
  const total =
    progress.totalBytes > 0
      ? ` / ${formatBytes(progress.totalBytes)}`
      : '';
  return {
    title: `正在下载 v${version}`,
    detail: `${formatBytes(progress.bytesWritten)}${total}`,
    percent: progress.percent,
  };
}

export function useGitHubUpdateInstaller() {
  const [installState, setInstallState] = useState<InstallUiState | null>(null);
  const busyRef = useRef(false);

  const startInstall = (update: GitHubUpdateInfo) => {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setInstallState(toUiState(update.latestVersion, {
      stage: 'preparing',
      bytesWritten: 0,
      totalBytes: update.apkSize,
      percent: null,
    }));

    void downloadAndInstallGitHubUpdate(update, (progress) => {
      setInstallState(toUiState(update.latestVersion, progress));
    })
      .then(() => {
        setInstallState(null);
      })
      .catch((error: unknown) => {
        setInstallState(null);
        const permissionBlocked =
          error instanceof GitHubUpdateInstallPermissionError;
        const message =
          error instanceof Error ? error.message : '下载或安装更新失败';
        Alert.alert(
          '更新失败',
          message,
          permissionBlocked
            ? [
                { text: '取消', style: 'cancel' },
                {
                  text: '打开安装权限',
                  onPress: () => {
                    void openInstallPermissionSettings().catch(() => {
                      Alert.alert(
                        '无法打开设置',
                        '请手动在系统设置中允许“交大生活”安装未知应用。',
                      );
                    });
                  },
                },
              ]
            : [{ text: '知道了' }],
        );
      })
      .finally(() => {
        busyRef.current = false;
      });
  };

  return { installState, startInstall };
}

export function GitHubUpdateInstallModal({
  state,
}: {
  state: InstallUiState | null;
}) {
  const percent = state?.percent;
  const width =
    percent === null || percent === undefined
      ? 8
      : Math.max(2, Math.min(100, percent));

  return (
    <Modal
      animationType="fade"
      onRequestClose={() => {}}
      statusBarTranslucent
      transparent
      visible={state !== null}
    >
      <View style={styles.modal}>
        <View style={styles.card}>
          <View style={styles.icon}>
            <Ionicons
              color={colors.primary}
              name="cloud-download-outline"
              size={30}
            />
          </View>
          <ActivityIndicator color={colors.primary} size="small" />
          <Text style={styles.title}>{state?.title}</Text>
          <Text style={styles.detail}>{state?.detail}</Text>
          <View style={styles.track}>
            <View
              style={[
                styles.progress,
                { width: `${width}%` as `${number}%` },
              ]}
            />
          </View>
          <Text style={styles.percent}>
            {percent === null || percent === undefined
              ? '正在连接镜像…'
              : `${Math.round(percent)}%`}
          </Text>
          <Text style={styles.hint}>
            下载完成后会自动打开系统安装器。首次安装需允许“交大生活”安装未知应用。
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: {
    alignItems: 'center',
    backgroundColor: colors.overlay,
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    maxWidth: 420,
    padding: spacing.xxl,
    width: '100%',
  },
  icon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    height: 58,
    justifyContent: 'center',
    marginBottom: spacing.lg,
    width: 58,
  },
  title: {
    ...typography.heading,
    fontSize: 18,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  detail: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  track: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    height: 8,
    marginTop: spacing.xl,
    overflow: 'hidden',
    width: '100%',
  },
  progress: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: '100%',
  },
  percent: {
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '800',
    marginTop: spacing.sm,
  },
  hint: {
    color: colors.inkSoft,
    fontSize: 10,
    lineHeight: 16,
    marginTop: spacing.lg,
    textAlign: 'center',
  },
});
