import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function YethanLoginModal({ visible, onClose }: Props) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.icon}>
            <Ionicons color={colors.primary} name="phone-portrait-outline" size={28} />
          </View>
          <Text style={styles.title}>请在手机端登录</Text>
          <Text style={styles.description}>
            教务登录依赖系统 WebView 保存学校会话。请在 Android 或 iOS
            设备上打开本项目完成登录，Web 预览不会保存任何凭证。
          </Text>
          <Pressable style={styles.button} onPress={onClose}>
            <Text style={styles.buttonLabel}>知道了</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    backgroundColor: colors.overlay,
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    maxWidth: 400,
    padding: spacing.xxl,
    width: '100%',
  },
  icon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    height: 58,
    justifyContent: 'center',
    width: 58,
  },
  title: {
    ...typography.heading,
    marginTop: spacing.lg,
  },
  description: {
    ...typography.body,
    color: colors.inkMuted,
    fontSize: 13,
    lineHeight: 21,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    marginTop: spacing.xl,
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.md,
    width: '100%',
  },
  buttonLabel: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
});
