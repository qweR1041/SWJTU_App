import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { ILife798Modal } from '../components/ILife798Modal';
import { QuzhiCampusModal } from '../components/QuzhiCampusModal';
import { PageHeader, PageScroll, SectionHeader } from '../components/ui';
import type { ExternalWaterApp } from '../services/externalWaterApps';
import {
  externalWaterApps,
  launchExternalWaterApp,
  openExternalWaterStore,
} from '../services/externalWaterApps';
import {
  launchXiaokeTianxia,
  loadShowerProvider,
  saveShowerProvider,
  showerProviders,
  type ShowerProvider,
  type ShowerProviderId,
} from '../services/showerProviders';
import { colors, radius, spacing } from '../theme';

export function WaterScreen() {
  const [ilife798Visible, setILife798Visible] = useState(false);
  const [quzhiCampusVisible, setQuzhiCampusVisible] = useState(false);
  const [providerPickerVisible, setProviderPickerVisible] = useState(false);
  const [xiaokePlatformPickerVisible, setXiaokePlatformPickerVisible] =
    useState(false);
  const [launchingXiaoke, setLaunchingXiaoke] = useState(false);
  const [showerProvider, setShowerProvider] =
    useState<ShowerProviderId | null>(null);

  useEffect(() => {
    let active = true;
    void loadShowerProvider().then((provider) => {
      if (active) {
        setShowerProvider(provider);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedProvider =
    showerProviders.find((provider) => provider.id === showerProvider) ?? null;
  const showerAppBase = externalWaterApps.find((app) => app.id === 'shower');
  const showerApp: ExternalWaterApp | null = showerAppBase
    ? {
        ...showerAppBase,
        name: selectedProvider?.name ?? '选择洗浴服务商',
        description:
          selectedProvider?.description ?? '在趣智校园和校客天下中选择',
        note: selectedProvider?.note ?? '首次进入时选择',
      }
    : null;
  const displayedApps = externalWaterApps.map((app) =>
    app.id === 'shower' && showerApp ? showerApp : app,
  );

  const openXiaoke = async () => {
    await Haptics.selectionAsync();
    setXiaokePlatformPickerVisible(false);
    setLaunchingXiaoke(true);
    try {
      const result = await launchXiaokeTianxia();
      if (result === 'alipay-only') {
        Alert.alert(
          '已打开支付宝',
          '当前安装包尚未配置“校客天下”支付宝小程序直达参数。请在支付宝内搜索“校客天下”，或配置官方 AppID 与页面路径。',
        );
      }
    } catch (error) {
      Alert.alert(
        '无法打开校客天下',
        error instanceof Error
          ? error.message
          : '请确认已安装支付宝。当前版本通过官方小程序提供服务。',
      );
    } finally {
      setLaunchingXiaoke(false);
    }
  };

  const showWechatUnavailable = () => {
    Alert.alert(
      '微信小程序暂未接入',
      '目前无法获取校客天下小程序的微信直达凭证。请使用支付宝小程序，或打开微信手动搜索“校客天下”。',
    );
  };

  const openSelectedShowerProvider = async (provider: ShowerProviderId) => {
    if (provider === 'quzhi') {
      setQuzhiCampusVisible(true);
      return;
    }
    setXiaokePlatformPickerVisible(true);
  };

  const chooseShowerProvider = async (provider: ShowerProvider) => {
    await Haptics.selectionAsync();
    try {
      await saveShowerProvider(provider.id);
      setShowerProvider(provider.id);
      setProviderPickerVisible(false);
      await openSelectedShowerProvider(provider.id);
    } catch {
      Alert.alert('保存失败', '无法保存洗浴服务商设置，请稍后重试。');
    }
  };

  const openProvider = async (app: ExternalWaterApp) => {
    await Haptics.selectionAsync();
    if (app.id === 'drinking') {
      setILife798Visible(true);
      return;
    }
    if (app.id === 'shower') {
      if (!showerProvider) {
        setProviderPickerVisible(true);
        return;
      }
      await openSelectedShowerProvider(showerProvider);
      return;
    }
    const result = await launchExternalWaterApp(app);
    if (result === 'opened') {
      return;
    }

    Alert.alert(
      `无法直接打开${app.name}`,
      app.name === '趣智校园'
        ? '趣智校园可能未安装，或当前环境无法唤起它。部分洗浴操作需要在支付宝小程序内完成。'
        : '应用可能未安装，或当前环境无法直接唤起它。可以前往应用商店查找并安装。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '前往应用商店',
          onPress: () => {
            void openExternalWaterStore(app).catch(() => {
              Alert.alert('无法打开应用商店', '请手动在应用商店搜索该应用。');
            });
          },
        },
      ],
    );
  };

  return (
    <>
      <PageScroll>
        <PageHeader
        eyebrow="校园生活服务"
        title="日常用水"
        description="饮用水、洗浴和公共洗衣机服务统一从这里进入。"
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="用水服务说明"
            onPress={() =>
              Alert.alert(
                '用水服务说明',
                '慧生活798和趣智校园通过官方服务接口接入，登录凭证仅加密保存在本机。校客天下暂时仅支持支付宝小程序直达，微信端需要手动搜索。公共洗衣机 U净仍跳转官方应用。',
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

        <SectionHeader title="服务入口" />
        <View style={styles.providerList}>
          {displayedApps.map((app) => (
            <Pressable
            key={app.id}
            accessibilityRole="button"
            accessibilityLabel={`打开${app.name}，${app.category}`}
            onPress={() => void openProvider(app)}
            style={({ pressed }) => [
              styles.providerCard,
              pressed && styles.providerCardPressed,
            ]}
          >
            <View style={[styles.providerIcon, { backgroundColor: app.softColor }]}>
              <Ionicons color={app.accent} name={app.icon} size={25} />
            </View>
            <View style={styles.providerCopy}>
              <View style={styles.providerTitleRow}>
                <Text style={styles.providerCategory}>{app.category}</Text>
                <Text style={styles.providerDot}>·</Text>
                <Text style={[styles.providerName, { color: app.accent }]}>
                  {app.name}
                </Text>
              </View>
              <Text style={styles.providerDescription}>{app.description}</Text>
              <View style={styles.providerNote}>
                <Ionicons color={colors.inkSoft} name="open-outline" size={11} />
                <Text style={styles.providerNoteText}>{app.note}</Text>
              </View>
            </View>
              <View style={[styles.providerAction, { backgroundColor: app.softColor }]}>
                <Text style={[styles.providerActionText, { color: app.accent }]}>
                  {app.id === 'laundry' ? '打开' : '进入'}
                </Text>
                <Ionicons color={app.accent} name="arrow-forward" size={14} />
              </View>
            </Pressable>
          ))}
        </View>

        <View style={styles.providerSelection}>
          <View style={styles.providerSelectionCopy}>
            <Text style={styles.providerSelectionLabel}>洗浴服务商</Text>
            <Text style={styles.providerSelectionValue}>
              {selectedProvider?.name ?? '尚未选择'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="切换洗浴服务商"
            onPress={() => setProviderPickerVisible(true)}
            style={({ pressed }) => [
              styles.providerSelectionAction,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.providerSelectionActionText}>
              {selectedProvider ? '切换' : '选择'}
            </Text>
            <Ionicons color={colors.primary} name="swap-horizontal" size={14} />
          </Pressable>
        </View>

        <View style={styles.tip}>
          <Ionicons color={colors.inkSoft} name="shield-checkmark-outline" size={17} />
          <Text style={styles.tipText}>
            慧生活798和趣智校园登录凭证仅加密保存在本机。校客天下暂时仅支持支付宝小程序直达，微信端请在微信中手动搜索“校客天下”。
          </Text>
        </View>
      </PageScroll>

      <BottomSheet
        visible={providerPickerVisible}
        title="选择洗浴服务商"
        description="根据宿舍区使用的系统选择。以后可以随时切换。"
        onClose={() => setProviderPickerVisible(false)}
      >
        <View style={styles.providerOptions}>
          {showerProviders.map((provider) => {
            const selected = provider.id === showerProvider;
            return (
              <Pressable
                key={provider.id}
                accessibilityRole="button"
                accessibilityLabel={`选择${provider.name}`}
                onPress={() => void chooseShowerProvider(provider)}
                style={({ pressed }) => [
                  styles.providerOption,
                  selected && styles.providerOptionSelected,
                  pressed && styles.providerOptionPressed,
                ]}
              >
                <View
                  style={[
                    styles.providerOptionIcon,
                    provider.id === 'quzhi'
                      ? styles.providerOptionIconAmber
                      : styles.providerOptionIconBlue,
                  ]}
                >
                  <Ionicons
                    color={
                      provider.id === 'quzhi' ? colors.amber : colors.blue
                    }
                    name={
                      provider.id === 'quzhi' ? 'water-outline' : 'school-outline'
                    }
                    size={23}
                  />
                </View>
                <View style={styles.providerOptionCopy}>
                  <Text style={styles.providerOptionName}>{provider.name}</Text>
                  <Text style={styles.providerOptionDescription}>
                    {provider.description}
                  </Text>
                </View>
                <Ionicons
                  color={selected ? colors.primary : colors.inkSoft}
                  name={selected ? 'checkmark-circle' : 'chevron-forward'}
                  size={20}
                />
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>

      <BottomSheet
        visible={xiaokePlatformPickerVisible}
        title="选择打开方式"
        description="校客天下目前支持支付宝小程序直达；微信端暂未接入，可手动前往微信搜索。"
        onClose={() => {
          if (!launchingXiaoke) {
            setXiaokePlatformPickerVisible(false);
          }
        }}
      >
        <View style={styles.platformOptions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="使用微信小程序打开校客天下"
            disabled={launchingXiaoke}
            onPress={showWechatUnavailable}
            style={({ pressed }) => [
              styles.platformOption,
              styles.platformOptionUnavailable,
              pressed && styles.providerOptionPressed,
              launchingXiaoke && styles.platformOptionDisabled,
            ]}
          >
            <View
              style={[
                styles.platformOptionIcon,
                { backgroundColor: colors.successSoft },
              ]}
            >
              <Ionicons
                color={colors.success}
                name="chatbubble-ellipses-outline"
                size={27}
              />
            </View>
            <View style={styles.providerOptionCopy}>
              <Text style={styles.providerOptionName}>微信小程序</Text>
              <Text style={styles.providerOptionDescription}>
                暂未接入，请在微信内手动搜索
              </Text>
            </View>
            <Text
              style={[
                styles.platformOptionAction,
                { color: colors.inkMuted },
              ]}
            >
              暂未接入
            </Text>
            <Ionicons color={colors.inkSoft} name="information-circle-outline" size={18} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="使用支付宝小程序打开校客天下"
            disabled={launchingXiaoke}
            onPress={() => void openXiaoke()}
            style={({ pressed }) => [
              styles.platformOption,
              pressed && styles.providerOptionPressed,
              launchingXiaoke && styles.platformOptionDisabled,
            ]}
          >
            <View
              style={[
                styles.platformOptionIcon,
                { backgroundColor: colors.blueSoft },
              ]}
            >
              <Ionicons color={colors.blue} name="wallet-outline" size={27} />
            </View>
            <View style={styles.providerOptionCopy}>
              <Text style={styles.providerOptionName}>支付宝小程序</Text>
              <Text style={styles.providerOptionDescription}>
                打开支付宝并进入校客天下
              </Text>
            </View>
            <Text style={[styles.platformOptionAction, { color: colors.blue }]}>
              {launchingXiaoke ? '打开中' : '打开'}
            </Text>
            <Ionicons color={colors.inkSoft} name="chevron-forward" size={18} />
          </Pressable>
        </View>
        <View style={styles.platformHint}>
          <Ionicons
            color={colors.inkSoft}
            name="information-circle-outline"
            size={16}
          />
          <Text style={styles.platformHintText}>
            微信端暂无小程序 AppID，无法生成直达 Scheme。支付宝入口不受影响。
          </Text>
        </View>
      </BottomSheet>

      <ILife798Modal
        visible={ilife798Visible}
        onClose={() => setILife798Visible(false)}
      />
      <QuzhiCampusModal
        visible={quzhiCampusVisible}
        onClose={() => setQuzhiCampusVisible(false)}
      />
    </>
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
  providerList: {
    gap: spacing.md,
  },
  providerSelection: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  providerSelectionCopy: {
    flex: 1,
  },
  providerSelectionLabel: {
    color: colors.primaryDark,
    fontSize: 10,
    fontWeight: '700',
  },
  providerSelectionValue: {
    color: colors.primaryDark,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 3,
  },
  providerSelectionAction: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    padding: spacing.sm,
  },
  providerSelectionActionText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  providerOptions: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  platformOptions: {
    gap: spacing.md,
  },
  platformOption: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    padding: spacing.lg,
  },
  platformOptionDisabled: {
    opacity: 0.62,
  },
  platformOptionUnavailable: {
    backgroundColor: colors.surfaceMuted,
    borderStyle: 'dashed',
  },
  platformOptionIcon: {
    alignItems: 'center',
    borderRadius: radius.md,
    height: 48,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 48,
  },
  platformOptionAction: {
    fontSize: 11,
    fontWeight: '800',
    marginRight: 2,
  },
  platformHint: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.lg,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.xs,
  },
  platformHintText: {
    color: colors.inkMuted,
    flex: 1,
    fontSize: 10,
    lineHeight: 16,
  },
  providerOption: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    padding: spacing.lg,
  },
  providerOptionSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  providerOptionPressed: {
    opacity: 0.72,
  },
  providerOptionIcon: {
    alignItems: 'center',
    borderRadius: radius.md,
    height: 46,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 46,
  },
  providerOptionIconAmber: {
    backgroundColor: colors.amberSoft,
  },
  providerOptionIconBlue: {
    backgroundColor: colors.blueSoft,
  },
  providerOptionCopy: {
    flex: 1,
  },
  providerOptionName: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  providerOptionDescription: {
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 4,
  },
  providerCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    padding: spacing.lg,
  },
  providerCardPressed: {
    backgroundColor: '#F8FAFB',
    transform: [{ scale: 0.995 }],
  },
  providerIcon: {
    alignItems: 'center',
    borderRadius: radius.md,
    height: 50,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 50,
  },
  providerCopy: {
    flex: 1,
  },
  providerTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  providerCategory: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  providerDot: {
    color: colors.inkSoft,
    fontSize: 12,
    marginHorizontal: 5,
  },
  providerName: {
    fontSize: 12,
    fontWeight: '700',
  },
  providerDescription: {
    color: colors.inkMuted,
    fontSize: 10,
    marginTop: 5,
  },
  providerNote: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
    marginTop: 6,
  },
  providerNoteText: {
    color: colors.inkSoft,
    fontSize: 9,
  },
  providerAction: {
    alignItems: 'center',
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 3,
    marginLeft: spacing.sm,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  providerActionText: {
    fontSize: 10,
    fontWeight: '800',
  },
  tip: {
    alignItems: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xl,
    padding: spacing.lg,
  },
  tipText: {
    color: colors.inkMuted,
    flex: 1,
    fontSize: 11,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.65,
  },
});
