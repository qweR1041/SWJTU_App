import { Ionicons } from '@expo/vector-icons';
import type { PropsWithChildren } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '../theme';

type Props = PropsWithChildren<{
  visible: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
}>;

export function WaterIntegrationModalShell({
  visible,
  title,
  subtitle,
  onClose,
  children,
}: Props) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`关闭${title}`}
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.ink} name="close" size={22} />
          </Pressable>
        </View>
        <View style={styles.notice}>
          <Ionicons color={colors.primary} name="shield-checkmark" size={17} />
          <Text style={styles.noticeText}>
            登录凭证只保存在本机。设备启停可能产生真实费用，请确认现场设备后操作。
          </Text>
        </View>
        <View style={styles.body}>{children}</View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  headerCopy: {
    flex: 1,
  },
  title: {
    ...typography.heading,
  },
  subtitle: {
    ...typography.caption,
    fontSize: 11,
    marginTop: 2,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  notice: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
    marginHorizontal: spacing.xl,
    padding: spacing.md,
  },
  noticeText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 10,
    lineHeight: 16,
  },
  body: {
    flex: 1,
    minHeight: 0,
  },
  pressed: {
    opacity: 0.65,
  },
});
