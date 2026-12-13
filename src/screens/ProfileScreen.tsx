import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import {
  GitHubUpdateInstallModal,
  useGitHubUpdateInstaller,
} from '../components/GitHubUpdateInstallModal';
import { SecondClassroomModal } from '../components/SecondClassroomModal';
import {
  PageHeader,
  PageScroll,
  SectionHeader,
  Surface,
  Tag,
  uiStyles,
} from '../components/ui';
import { useCampus } from '../context/CampusContext';
import { services } from '../data/mockData';
import { avatarStore } from '../services/avatarStore';
import {
  checkGitHubUpdate,
} from '../services/githubUpdate';
import { colors, radius, spacing, typography } from '../theme';
import { ServiceStatus } from '../types';

const statusConfig: Record<
  ServiceStatus,
  { label: string; tone: 'green' | 'amber' | 'neutral'; icon: 'checkmark-circle' | 'time' | 'remove-circle' }
> = {
  ready: { label: '已连接', tone: 'green', icon: 'checkmark-circle' },
  pending: { label: '待接入', tone: 'amber', icon: 'time' },
  offline: { label: '不可用', tone: 'neutral', icon: 'remove-circle' },
};

const aboutItems = [
  { icon: 'shield-checkmark-outline' as const, label: '隐私与数据安全' },
  { icon: 'document-text-outline' as const, label: '用户协议' },
  { icon: 'cloud-download-outline' as const, label: '检查更新' },
  { icon: 'chatbubble-ellipses-outline' as const, label: '意见反馈' },
];

export function ProfileScreen() {
  const { student, studentSource } = useCampus();
  const { installState, startInstall } = useGitHubUpdateInstaller();
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarUpdating, setAvatarUpdating] = useState(false);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [secondClassroomVisible, setSecondClassroomVisible] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);

  useEffect(() => {
    let active = true;
    void avatarStore.load().then((uri) => {
      if (active) {
        setAvatarUri(uri);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const showComingSoon = (title: string) => {
    Alert.alert(title, '该能力已预留入口，会在后续版本中接入。');
  };

  const selectAvatar = async () => {
    if (avatarUpdating) {
      return;
    }
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('需要相册权限', '请允许“交大生活”访问相册后再选择头像。');
        return;
      }

      setAvatarUpdating(true);
      const result = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: true,
        aspect: [1, 1],
        mediaTypes: ['images'],
        quality: 0.82,
      });
      if (result.canceled) {
        return;
      }

      const selected = result.assets[0];
      if (!selected) {
        return;
      }
      const savedUri = await avatarStore.save(selected.uri);
      setAvatarUri(savedUri);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert('头像更新失败', '无法保存所选图片，请稍后重试。');
    } finally {
      setAvatarUpdating(false);
    }
  };

  const checkForUpdates = async () => {
    if (updateChecking) {
      return;
    }
    setUpdateChecking(true);
    try {
      const result = await checkGitHubUpdate();
      if (result.status === 'not-configured') {
        Alert.alert(
          '更新源未配置',
          '请在 .env 中配置 EXPO_PUBLIC_GITHUB_OWNER 和 EXPO_PUBLIC_GITHUB_REPO。',
        );
        return;
      }
      if (result.status === 'up-to-date') {
        Alert.alert(
          '已是最新版本',
          `当前版本 v${result.currentVersion}\nGitHub 最新版本 v${result.latestVersion}`,
        );
        return;
      }
      if (result.status === 'error') {
        Alert.alert('检查更新失败', result.message);
        return;
      }

      const notes = result.update.releaseNotes
        .replace(/[#*_>`-]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      Alert.alert(
        `发现新版本 v${result.latestVersion}`,
        [
          `当前版本：v${result.currentVersion}`,
          notes ? (notes.length > 300 ? `${notes.slice(0, 300)}…` : notes) : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        [
          { text: '稍后', style: 'cancel' },
          {
            text: '下载并安装',
            onPress: () => {
              startInstall(result.update);
            },
          },
        ],
      );
    } finally {
      setUpdateChecking(false);
    }
  };

  return (
    <>
      <PageScroll>
      <PageHeader
        eyebrow="个人中心"
        title="我的"
        description="课程表同步后自动更新姓名、学号和学院信息。"
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="设置"
            onPress={() => showComingSoon('设置')}
            style={({ pressed }) => [styles.headingAction, pressed && styles.pressed]}
          >
            <Ionicons color={colors.ink} name="settings-outline" size={21} />
          </Pressable>
        }
      />

      <Surface style={styles.profileCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="更换头像"
          disabled={avatarUpdating}
          onPress={() => void selectAvatar()}
          style={({ pressed }) => [
            styles.avatarButton,
            pressed && styles.avatarPressed,
          ]}
        >
          <View style={styles.avatar}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{student.initials}</Text>
            )}
            {avatarUpdating ? (
              <View style={styles.avatarLoading}>
                <ActivityIndicator color={colors.white} size="small" />
              </View>
            ) : null}
          </View>
          <View style={styles.avatarEditBadge}>
            <Ionicons color={colors.white} name="camera" size={12} />
          </View>
        </Pressable>
        <View style={styles.profileCopy}>
          <View style={uiStyles.row}>
            <Text style={styles.profileName}>{student.name}</Text>
            <Tag
              label={studentSource === 'yethan' ? '教务同步' : '待同步'}
              tone={studentSource === 'yethan' ? 'green' : 'amber'}
            />
          </View>
          <Text style={styles.profileMeta}>
            {student.college || '学院同步后显示'}
          </Text>
          <Text style={styles.profileSubMeta}>
            {student.studentId ? `学号 ${student.studentId}` : '同步课程表后显示学号'}
          </Text>
        </View>
      </Surface>

      <View style={styles.campusRow}>
        <Ionicons color={colors.primary} name="location" size={15} />
        <Text style={styles.campusText}>{student.campus}</Text>
        <Text style={styles.campusAction}>
          {studentSource === 'yethan' ? '来自教务' : '等待教务同步'}
        </Text>
      </View>

      <SectionHeader title="服务连接" actionLabel="管理" onPress={() => showComingSoon('服务管理')} />
      <Surface style={styles.serviceSurface}>
        {services.map((service, index) => {
          const status = statusConfig[service.status];
          return (
            <Pressable
              key={service.id}
              accessibilityRole="button"
              accessibilityLabel={`${service.name}，${status.label}`}
              onPress={() =>
                service.id === 'second-classroom'
                  ? setSecondClassroomVisible(true)
                  : service.status === 'pending'
                  ? showComingSoon(service.name)
                  : Alert.alert(service.name, `${service.description}\n\n演示连接正常。`)
              }
              style={({ pressed }) => [
                styles.serviceRow,
                index < services.length - 1 && styles.serviceRowBorder,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.serviceIcon}>
                <Ionicons
                  color={service.status === 'ready' ? colors.primary : colors.inkMuted}
                  name={
                    service.id === 'academic'
                      ? 'school-outline'
                      : service.id === 'card'
                        ? 'card-outline'
                        : service.id === 'water'
                          ? 'water-outline'
                        : service.id === 'second-classroom'
                          ? 'ribbon-outline'
                          : service.id === 'library'
                            ? 'book-outline'
                            : service.id === 'network'
                              ? 'wifi-outline'
                              : 'bus-outline'
                  }
                  size={19}
                />
              </View>
              <View style={styles.serviceCopy}>
                <Text style={styles.serviceName}>{service.name}</Text>
                <Text style={styles.serviceDescription}>{service.description}</Text>
              </View>
              <Tag
                label={service.id === 'second-classroom' ? '可查询' : status.label}
                tone={status.tone}
                icon={status.icon}
              />
            </Pressable>
          );
        })}
      </Surface>

      <SectionHeader title="应用偏好" />
      <Surface style={styles.settingsSurface}>
        <View style={styles.settingRow}>
          <View style={styles.settingIcon}>
            <Ionicons color={colors.blue} name="notifications-outline" size={19} />
          </View>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>服务提醒</Text>
            <Text style={styles.settingCaption}>欠费、课程变动和余额提醒</Text>
          </View>
          <Switch
            accessibilityLabel="服务提醒"
            onValueChange={setNotificationsEnabled}
            thumbColor={colors.white}
            trackColor={{ false: '#D5DEE3', true: colors.primary }}
            value={notificationsEnabled}
          />
        </View>
        <View style={[styles.settingRow, styles.settingBorder]}>
          <View style={styles.settingIcon}>
            <Ionicons color="#7B69B5" name="finger-print-outline" size={19} />
          </View>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>生物识别</Text>
            <Text style={styles.settingCaption}>快速查看敏感校园信息</Text>
          </View>
          <Switch
            accessibilityLabel="生物识别"
            onValueChange={setBiometricsEnabled}
            thumbColor={colors.white}
            trackColor={{ false: '#D5DEE3', true: colors.primary }}
            value={biometricsEnabled}
          />
        </View>
      </Surface>

      <SectionHeader title="关于" />
      <Surface style={styles.menuSurface}>
        {aboutItems.map((item, index) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={() =>
              item.label === '意见反馈'
                ? setFeedbackVisible(true)
                : item.label === '检查更新'
                  ? void checkForUpdates()
                : showComingSoon(item.label)
            }
            style={({ pressed }) => [
              styles.menuRow,
              index < aboutItems.length - 1 && styles.serviceRowBorder,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.inkMuted} name={item.icon} size={19} />
            <Text style={styles.menuLabel}>{item.label}</Text>
            {updateChecking && item.label === '检查更新' ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <Ionicons color={colors.inkSoft} name="chevron-forward" size={17} />
            )}
          </Pressable>
        ))}
      </Surface>

      <View style={styles.versionBlock}>
        <View style={styles.versionMark}>
          <Ionicons color={colors.primary} name="leaf" size={18} />
        </View>
        <Text style={styles.versionName}>交大生活</Text>
      </View>
      </PageScroll>

      <BottomSheet
        visible={feedbackVisible}
        title="意见反馈"
        description="加入交流群，反馈问题或提出功能建议。"
        onClose={() => setFeedbackVisible(false)}
      >
        <ScrollView
          contentContainerStyle={styles.feedbackContent}
          showsVerticalScrollIndicator={false}
          style={styles.feedbackScroll}
        >
          <Text style={styles.feedbackCopy}>
            欢迎大家加入QQ群交流反馈意见^_^  群号：1005159678
          </Text>
          <View style={styles.feedbackEmailRow}>
            <Ionicons color={colors.primary} name="mail-outline" size={19} />
            <Text selectable style={styles.feedbackEmail}>
              反馈邮箱：3261688230@qq.com
            </Text>
          </View>
        </ScrollView>
      </BottomSheet>

      <SecondClassroomModal
        onClose={() => setSecondClassroomVisible(false)}
        visible={secondClassroomVisible}
      />
      <GitHubUpdateInstallModal state={installState} />
    </>
  );
}

const styles = StyleSheet.create({
  headingAction: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 43,
    justifyContent: 'center',
    width: 43,
  },
  profileCard: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  avatarButton: {
    marginRight: spacing.lg,
    position: 'relative',
  },
  avatarPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }],
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 9,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 22,
    height: 62,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 62,
  },
  avatarImage: {
    height: '100%',
    width: '100%',
  },
  avatarLoading: {
    alignItems: 'center',
    backgroundColor: 'rgba(12,23,33,0.42)',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  avatarText: {
    color: colors.white,
    fontSize: 24,
    fontWeight: '800',
  },
  avatarEditBadge: {
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    borderColor: colors.white,
    borderRadius: radius.pill,
    borderWidth: 2,
    bottom: -2,
    height: 19,
    justifyContent: 'center',
    position: 'absolute',
    right: -2,
    width: 19,
  },
  profileCopy: {
    flex: 1,
    gap: 4,
  },
  profileName: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
    marginRight: spacing.sm,
  },
  profileMeta: {
    color: colors.inkMuted,
    fontSize: 11,
  },
  profileSubMeta: {
    color: colors.inkSoft,
    fontSize: 10,
  },
  chevronButton: {
    padding: spacing.sm,
  },
  campusRow: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  campusText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  campusAction: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  serviceSurface: {
    paddingBottom: 2,
    paddingTop: 2,
  },
  serviceRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 67,
  },
  serviceRowBorder: {
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  serviceIcon: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    height: 39,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 39,
  },
  serviceCopy: {
    flex: 1,
  },
  serviceName: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  serviceDescription: {
    color: colors.inkSoft,
    fontSize: 9,
    marginTop: 3,
  },
  settingsSurface: {
    paddingBottom: 2,
    paddingTop: 2,
  },
  settingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 72,
  },
  settingBorder: {
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  settingIcon: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: radius.md,
    height: 38,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 38,
  },
  settingCopy: {
    flex: 1,
  },
  settingTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  settingCaption: {
    color: colors.inkSoft,
    fontSize: 9,
    marginTop: 3,
  },
  menuSurface: {
    paddingBottom: 2,
    paddingTop: 2,
  },
  menuRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 55,
  },
  menuLabel: {
    color: colors.ink,
    flex: 1,
    fontSize: 13,
    marginLeft: spacing.md,
  },
  versionBlock: {
    alignItems: 'center',
    marginTop: spacing.xxxl,
  },
  versionMark: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    height: 35,
    justifyContent: 'center',
    width: 35,
  },
  versionName: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '700',
    marginTop: spacing.sm,
  },
  feedbackScroll: {
    maxHeight: 600,
  },
  feedbackContent: {
    alignItems: 'center',
    paddingBottom: spacing.md,
    paddingTop: spacing.sm,
  },
  feedbackCopy: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 24,
    marginBottom: spacing.xl,
    textAlign: 'center',
  },
  feedbackEmailRow: {
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: colors.primarySoft,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  feedbackEmail: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 20,
  },
  pressed: {
    opacity: 0.65,
  },
});
