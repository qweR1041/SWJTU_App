import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { PropsWithChildren, ReactElement, ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, shadow, spacing, typography } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

type PageScrollProps = PropsWithChildren<{
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: ReactElement;
}>;

export function PageScroll({ children, contentStyle, refreshControl }: PageScrollProps) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.pageContent, contentStyle]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
      >
        <View style={styles.pageInner}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
};

export function PageHeader({ eyebrow, title, description, action }: PageHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerCopy}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.pageTitle}>{title}</Text>
        {description ? <Text style={styles.pageDescription}>{description}</Text> : null}
      </View>
      {action}
    </View>
  );
}

type SectionHeaderProps = {
  title: string;
  actionLabel?: string;
  onPress?: () => void;
};

export function SectionHeader({ title, actionLabel, onPress }: SectionHeaderProps) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={typography.subheading}>{title}</Text>
      {actionLabel && onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onPress}
          hitSlop={10}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type SurfaceProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
}>;

export function Surface({ children, style }: SurfaceProps) {
  return <View style={[styles.surface, style]}>{children}</View>;
}

type AppButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'light';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
}: AppButtonProps) {
  const isDisabled = disabled || loading;
  const iconColor = variant === 'primary' ? colors.white : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        buttonStyles[variant],
        isDisabled && styles.buttonDisabled,
        pressed && !isDisabled && styles.buttonPressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={iconColor} size="small" />
      ) : (
        <>
          {icon ? <Ionicons color={iconColor} name={icon} size={18} /> : null}
          <Text
            style={[
              styles.buttonLabel,
              variant === 'primary' ? styles.buttonLabelPrimary : styles.buttonLabelSecondary,
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

type IconButtonProps = {
  icon: IconName;
  onPress: () => void;
  label: string;
  badge?: boolean;
};

export function IconButton({ icon, onPress, label, badge = false }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <Ionicons color={colors.ink} name={icon} size={21} />
      {badge ? <View style={styles.notificationDot} /> : null}
    </Pressable>
  );
}

type TagProps = {
  label: string;
  tone?: 'green' | 'blue' | 'amber' | 'coral' | 'neutral';
  icon?: IconName;
};

export function Tag({ label, tone = 'neutral', icon }: TagProps) {
  return (
    <View style={[styles.tag, tagStyles[tone]]}>
      {icon ? <Ionicons color={tagTextColors[tone]} name={icon} size={12} /> : null}
      <Text style={[styles.tagLabel, { color: tagTextColors[tone] }]}>{label}</Text>
    </View>
  );
}

export const uiStyles = {
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  },
  spaceBetween: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
  },
};

const buttonStyles: Record<NonNullable<AppButtonProps['variant']>, ViewStyle> = {
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.primarySoft,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  light: {
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
};

const tagStyles: Record<NonNullable<TagProps['tone']>, ViewStyle> = {
  green: { backgroundColor: colors.successSoft },
  blue: { backgroundColor: colors.blueSoft },
  amber: { backgroundColor: colors.amberSoft },
  coral: { backgroundColor: colors.coralSoft },
  neutral: { backgroundColor: colors.surfaceMuted },
};

const tagTextColors: Record<NonNullable<TagProps['tone']>, string> = {
  green: colors.success,
  blue: colors.blue,
  amber: colors.amber,
  coral: colors.coral,
  neutral: colors.inkMuted,
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  pageContent: {
    flexGrow: 1,
    paddingBottom: 118,
  },
  pageInner: {
    alignSelf: 'center',
    maxWidth: 560,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    width: '100%',
  },
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    marginBottom: spacing.xxl,
  },
  headerCopy: {
    flex: 1,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  pageTitle: {
    ...typography.title,
  },
  pageDescription: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 21,
    marginTop: spacing.sm,
    maxWidth: 360,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginTop: spacing.xxl,
  },
  sectionAction: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  surface: {
    ...shadow.card,
    backgroundColor: colors.surface,
    borderColor: 'rgba(227, 234, 238, 0.7)',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  button: {
    alignItems: 'center',
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    height: 50,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  buttonLabelPrimary: {
    color: colors.white,
  },
  buttonLabelSecondary: {
    color: colors.primary,
  },
  iconButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    position: 'relative',
    width: 44,
  },
  notificationDot: {
    backgroundColor: colors.coral,
    borderColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 2,
    height: 10,
    position: 'absolute',
    right: 9,
    top: 8,
    width: 10,
  },
  tag: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  tagLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.65,
  },
});
