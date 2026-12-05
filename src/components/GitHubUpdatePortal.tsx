import { useEffect } from 'react';
import { Alert } from 'react-native';
import {
  checkGitHubUpdate,
  markGitHubReleaseNotified,
  openGitHubUpdate,
  shouldNotifyGitHubRelease,
} from '../services/githubUpdate';

function shortNotes(value: string) {
  const compact = value
    .replace(/[#*_>`-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return compact.length > 280 ? `${compact.slice(0, 280)}…` : compact;
}

export function GitHubUpdatePortal() {
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void checkGitHubUpdate().then(async (result) => {
        if (
          !active ||
          result.status !== 'update-available' ||
          !(await shouldNotifyGitHubRelease(result.latestVersion))
        ) {
          return;
        }
        await markGitHubReleaseNotified(result.latestVersion);
        if (!active) {
          return;
        }
        Alert.alert(
          `发现新版本 v${result.latestVersion}`,
          [
            `当前版本：v${result.currentVersion}`,
            shortNotes(result.update.releaseNotes),
          ]
            .filter(Boolean)
            .join('\n\n'),
          [
            { text: '稍后', style: 'cancel' },
            {
              text: '前往更新',
              onPress: () => {
                void openGitHubUpdate(result.update).catch(() => {
                  Alert.alert('无法打开下载页面', '请稍后前往 GitHub Releases 下载。');
                });
              },
            },
          ],
        );
      });
    }, 10_000);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return null;
}
