import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '../theme';

const DISCLAIMER_ACCEPTED_KEY = 'jiaoda.disclaimer.accepted.v2';

const noticeItems = [
  {
    icon: 'school-outline' as const,
    title: '使用范围',
    content: '本软件仅供西南交通大学同学学习交流使用，请勿用于任何非法行为。',
  },
  {
    icon: 'heart-outline' as const,
    title: '免费公开',
    content: '本软件永久免费并公开源代码，严禁二次分发或收费。',
  },
  {
    icon: 'shield-checkmark-outline' as const,
    title: '谨慎甄别',
    content: '请同学们谨慎甄别软件来源，保护个人信息与账户安全。',
  },
];

export function FirstLaunchDisclaimerModal() {
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(DISCLAIMER_ACCEPTED_KEY)
      .then((accepted) => {
        if (active) {
          setVisible(accepted !== 'accepted');
        }
      })
      .catch(() => {
        if (active) {
          setVisible(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const acceptDisclaimer = async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      await AsyncStorage.setItem(DISCLAIMER_ACCEPTED_KEY, 'accepted');
    } catch {
      // If local storage fails, allow entry but show the disclaimer again next launch.
    } finally {
      setSaving(false);
      setVisible(false);
    }
  };

  return (
    <Modal
      animationType="fade"
      onRequestClose={() => undefined}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <SafeAreaView edges={['top', 'bottom']} style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.card}>
          <View style={styles.hero}>
            <View style={styles.heroGlow} />
            <View style={styles.heroIcon}>
              <Ionicons
                color={colors.white}
                name="shield-checkmark"
                size={30}
              />
            </View>
            <Text style={styles.eyebrow}>交大生活 · 使用前须知</Text>
            <Text style={styles.title}>免责声明</Text>
            <Text style={styles.subtitle}>
              感谢使用。请在继续前阅读以下说明。
            </Text>
          </View>

          <ScrollView
            contentContainerStyle={styles.noticeList}
            showsVerticalScrollIndicator={false}
          >
            {noticeItems.map((item, index) => (
              <View key={item.title} style={styles.noticeRow}>
                <View style={styles.noticeIndex}>
                  <Text style={styles.noticeIndexText}>{index + 1}</Text>
                </View>
                <View style={styles.noticeCopy}>
                  <View style={styles.noticeTitleRow}>
                    <Ionicons
                      color={colors.primary}
                      name={item.icon}
                      size={16}
                    />
                    <Text style={styles.noticeTitle}>{item.title}</Text>
                  </View>
                  <Text style={styles.noticeText}>{item.content}</Text>
                </View>
              </View>
            ))}
          </ScrollView>

          <Text style={styles.persistHint}>确认后本提示不再重复显示</Text>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void acceptDisclaimer()}
            style={({ pressed }) => [
              styles.acceptButton,
              pressed && styles.pressed,
              saving && styles.disabled,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={colors.white} size="small" />
            ) : (
              <>
                <Text style={styles.acceptButtonText}>我已阅读并知晓</Text>
                <Ionicons
                  color={colors.white}
                  name="checkmark-circle-outline"
                  size={19}
                />
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(8, 23, 31, 0.66)',
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    maxHeight: '92%',
    maxWidth: 460,
    overflow: 'hidden',
    width: '100%',
  },
  hero: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    overflow: 'hidden',
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    position: 'relative',
  },
  heroGlow: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radius.pill,
    height: 190,
    position: 'absolute',
    right: -55,
    top: -90,
    width: 190,
  },
  heroIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 58,
    justifyContent: 'center',
    width: 58,
  },
  eyebrow: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: spacing.md,
  },
  title: {
    ...typography.title,
    color: colors.white,
    fontSize: 26,
    marginTop: 3,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 11,
    marginTop: spacing.xs,
  },
  noticeList: {
    gap: spacing.md,
    padding: spacing.xl,
  },
  noticeRow: {
    alignItems: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    flexDirection: 'row',
    padding: spacing.md,
  },
  noticeIndex: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: 24,
    justifyContent: 'center',
    marginRight: spacing.md,
    marginTop: 1,
    width: 24,
  },
  noticeIndexText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  noticeCopy: {
    flex: 1,
  },
  noticeTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  noticeTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  noticeText: {
    color: colors.inkMuted,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 5,
  },
  persistHint: {
    color: colors.inkSoft,
    fontSize: 9,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    textAlign: 'center',
  },
  acceptButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    height: 52,
    justifyContent: 'center',
    margin: spacing.xl,
    marginTop: spacing.md,
  },
  acceptButtonText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.62,
  },
});
