import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { PageHeader, PageScroll, Surface, Tag } from '../components/ui';
import {
  hasDirectCampusCardLink,
  openCampusCardInWeChat,
} from '../services/wechatCampusCard';
import { colors, radius, spacing } from '../theme';

export function CardScreen() {
  const openOfficialCard = async () => {
    await Haptics.selectionAsync();
    const result = await openCampusCardInWeChat();
    if (result === 'unavailable') {
      Alert.alert(
        '无法打开微信',
        '请确认已安装微信，或联系学校确认校园卡入口。',
      );
    }
  };

  return (
    <PageScroll>
      <PageHeader
        eyebrow="校园一卡通"
        title="校园卡"
        description="动态二维码、余额查询和充值统一通过学校微信服务完成。"
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="校园卡服务说明"
            onPress={() =>
              Alert.alert(
                '校园卡服务说明',
                '本应用不保存校园卡余额或交易记录。点击官方服务入口后，由学校微信页面完成身份认证、二维码展示和充值。',
              )
            }
            style={({ pressed }) => [styles.helpButton, pressed && styles.pressed]}
          >
            <Ionicons
              color={colors.inkMuted}
              name="information-circle-outline"
              size={22}
            />
          </Pressable>
        }
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="打开微信校园卡"
        onPress={() => void openOfficialCard()}
        style={({ pressed }) => [
          styles.officialCard,
          pressed && styles.officialCardPressed,
        ]}
      >
        <View style={styles.iconWrap}>
          <Ionicons color={colors.white} name="qr-code-outline" size={29} />
        </View>
        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>校园卡官方服务</Text>
            <Tag label="微信" tone="green" />
          </View>
          <Text style={styles.description}>
            {hasDirectCampusCardLink
              ? '直达校园卡二维码、余额与充值页面'
              : '打开微信后，请进入学校校园卡服务'}
          </Text>
          <View style={styles.actionRow}>
            <Text style={styles.actionText}>打开校园卡</Text>
            <Ionicons color={colors.primary} name="arrow-forward" size={16} />
          </View>
        </View>
      </Pressable>

      <Surface style={styles.infoCard}>
        <Ionicons color={colors.primary} name="shield-checkmark-outline" size={21} />
        <View style={styles.infoCopy}>
          <Text style={styles.infoTitle}>凭证不会上传</Text>
          <Text style={styles.infoText}>
            微信登录、动态二维码和支付由学校官方页面处理。本应用不读取余额，也不保存消费记录或支付凭证。
          </Text>
        </View>
      </Surface>
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  helpButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 43,
    justifyContent: 'center',
    width: 43,
  },
  officialCard: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderColor: 'rgba(8,127,123,0.24)',
    borderRadius: radius.xl,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  officialCardPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.995 }],
  },
  iconWrap: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    height: 62,
    justifyContent: 'center',
    width: 62,
  },
  copy: {
    flex: 1,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  title: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '800',
  },
  description: {
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: spacing.sm,
  },
  actionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    marginTop: spacing.md,
  },
  actionText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  infoCard: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  infoCopy: {
    flex: 1,
  },
  infoTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  infoText: {
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 4,
  },
  pressed: {
    opacity: 0.65,
  },
});
