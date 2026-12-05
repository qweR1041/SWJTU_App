import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { WaterIntegrationModalShell } from './WaterIntegrationModalShell';
import {
  clearILife798Session,
  createILife798Captcha,
  fetchILife798Home,
  ILife798Error,
  type ILife798Home,
  type ILife798Session,
  loadILife798Session,
  loginILife798,
  sendILife798Sms,
  startILife798Device,
  stopILife798Device,
} from '../services/ilife798';
import {
  externalWaterApps,
  launchExternalWaterApp,
  openExternalWaterStore,
} from '../services/externalWaterApps';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请稍后重试';
}

export function ILife798Modal({ visible, onClose }: Props) {
  const [session, setSession] = useState<ILife798Session | null>(null);
  const [home, setHome] = useState<ILife798Home | null>(null);
  const [phone, setPhone] = useState('');
  const [graphCode, setGraphCode] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [captcha, setCaptcha] = useState(createILife798Captcha);
  const [loading, setLoading] = useState(false);
  const [sendingSms, setSendingSms] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [busyDeviceId, setBusyDeviceId] = useState('');
  const [busyDeviceAction, setBusyDeviceAction] = useState<
    'start' | 'stop' | ''
  >('');
  const [error, setError] = useState('');

  const loadHome = async (nextSession: ILife798Session) => {
    setLoading(true);
    setError('');
    try {
      setHome(await fetchILife798Home(nextSession));
    } catch (loadError) {
      if (loadError instanceof ILife798Error && loadError.code === -99) {
        await clearILife798Session();
        setSession(null);
        setHome(null);
      }
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!visible) {
      return;
    }
    let active = true;
    setError('');
    setCaptcha(createILife798Captcha());
    void loadILife798Session().then(async (stored) => {
      if (!active) {
        return;
      }
      setSession(stored);
      if (stored) {
        setPhone(stored.phone);
        await loadHome(stored);
      } else {
        setHome(null);
      }
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const sendSms = async () => {
    if (!/^1\d{10}$/.test(phone)) {
      setError('请输入 11 位手机号');
      return;
    }
    if (!graphCode.trim()) {
      setError('请先输入图形验证码');
      return;
    }
    setSendingSms(true);
    setError('');
    try {
      await sendILife798Sms(phone, captcha.key, graphCode.trim());
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('短信已发送', '请输入收到的短信验证码。');
    } catch (sendError) {
      setError(errorMessage(sendError));
      setCaptcha(createILife798Captcha());
      setGraphCode('');
    } finally {
      setSendingSms(false);
    }
  };

  const login = async () => {
    if (!smsCode.trim()) {
      setError('请输入短信验证码');
      return;
    }
    setLoggingIn(true);
    setError('');
    try {
      const nextSession = await loginILife798(phone, smsCode.trim());
      setSession(nextSession);
      setSmsCode('');
      setGraphCode('');
      await loadHome(nextSession);
    } catch (loginError) {
      setError(errorMessage(loginError));
    } finally {
      setLoggingIn(false);
    }
  };

  const logout = () => {
    Alert.alert('退出慧生活798', '将从本机删除当前登录凭证。', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出',
        style: 'destructive',
        onPress: () => {
          void clearILife798Session();
          setSession(null);
          setHome(null);
          setCaptcha(createILife798Captcha());
        },
      },
    ]);
  };

  const startDevice = (deviceId: string, name: string) => {
    if (!session) {
      return;
    }
    Alert.alert(
      '启动饮水设备',
      `即将启动“${name}”。设备会真实出水并按用量扣费，请确认你就在设备旁。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '启动',
          onPress: async () => {
            setBusyDeviceId(deviceId);
            setBusyDeviceAction('start');
            setError('');
            try {
              await startILife798Device(session, deviceId);
              await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
            } catch (startError) {
              setError(errorMessage(startError));
            } finally {
              setBusyDeviceId('');
              setBusyDeviceAction('');
            }
          },
        },
      ],
    );
  };

  const stopDevice = async (deviceId: string) => {
    if (!session) {
      return;
    }
    setBusyDeviceId(deviceId);
    setBusyDeviceAction('stop');
    setError('');
    try {
      await stopILife798Device(session, deviceId);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await new Promise((resolve) => setTimeout(resolve, 800));
      await loadHome(session);
    } catch (stopError) {
      setError(errorMessage(stopError));
    } finally {
      setBusyDeviceId('');
      setBusyDeviceAction('');
    }
  };

  const openOfficial = async () => {
    const app = externalWaterApps.find((item) => item.id === 'drinking');
    if (!app) {
      return;
    }
    const result = await launchExternalWaterApp(app);
    if (result === 'store-required') {
      await openExternalWaterStore(app);
    }
  };

  return (
    <WaterIntegrationModalShell
      visible={visible}
      title="慧生活798"
      subtitle="直饮水余额、设备和一键接水"
      onClose={onClose}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!session ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>短信验证码登录</Text>
            <Text style={styles.caption}>
              使用慧生活798绑定手机号。图形验证码需手动识别，失败后会自动换一张。
            </Text>

            <TextInput
              accessibilityLabel="慧生活798手机号"
              keyboardType="phone-pad"
              maxLength={11}
              onChangeText={setPhone}
              placeholder="手机号"
              style={styles.input}
              value={phone}
            />

            <View style={styles.captchaRow}>
              <TextInput
                accessibilityLabel="慧生活798图形验证码"
                autoCapitalize="none"
                onChangeText={setGraphCode}
                placeholder="图形验证码"
                style={[styles.input, styles.captchaInput]}
                value={graphCode}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="刷新图形验证码"
                onPress={() => {
                  setCaptcha(createILife798Captcha());
                  setGraphCode('');
                }}
                style={styles.captchaButton}
              >
                <Image source={{ uri: captcha.url }} style={styles.captchaImage} />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={sendingSms}
              onPress={() => void sendSms()}
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.pressed,
              ]}
            >
              {sendingSms ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <Text style={styles.secondaryButtonText}>发送短信验证码</Text>
              )}
            </Pressable>

            <TextInput
              accessibilityLabel="慧生活798短信验证码"
              keyboardType="number-pad"
              maxLength={8}
              onChangeText={setSmsCode}
              placeholder="短信验证码"
              style={styles.input}
              value={smsCode}
            />
            <Pressable
              accessibilityRole="button"
              disabled={loggingIn}
              onPress={() => void login()}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
              ]}
            >
              {loggingIn ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>登录</Text>
              )}
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.balanceCard}>
              <View>
                <Text style={styles.balanceLabel}>饮水钱包余额</Text>
                <Text style={styles.balanceValue}>
                  {home?.balance === null || home?.balance === undefined
                    ? '未读到'
                    : `¥${home.balance.toFixed(2)}`}
                </Text>
                <Text style={styles.balancePhone}>
                  尾号 {session.phone.slice(-4)}
                </Text>
              </View>
              <View style={styles.balanceIcon}>
                <Ionicons color={colors.white} name="water" size={30} />
              </View>
            </View>

            <View style={styles.toolbar}>
              <Pressable
                accessibilityRole="button"
                disabled={loading}
                onPress={() => void loadHome(session)}
                style={({ pressed }) => [
                  styles.toolButton,
                  pressed && styles.pressed,
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Ionicons color={colors.primary} name="refresh" size={17} />
                )}
                <Text style={styles.toolButtonText}>刷新</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void openOfficial()}
                style={({ pressed }) => [
                  styles.toolButton,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons color={colors.primary} name="wallet-outline" size={17} />
                <Text style={styles.toolButtonText}>官方充值</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={logout}
                style={({ pressed }) => [
                  styles.toolButton,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons color={colors.inkMuted} name="log-out-outline" size={17} />
                <Text style={styles.toolButtonText}>退出</Text>
              </Pressable>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>我的饮水设备</Text>
              <Text style={styles.count}>{home?.devices.length ?? 0} 台</Text>
            </View>
            {home?.devices.length ? (
              home.devices.map((device) => (
                <View key={device.id} style={styles.deviceCard}>
                  <View style={styles.deviceIcon}>
                    <Ionicons color={colors.blue} name="water-outline" size={22} />
                  </View>
                  <View style={styles.deviceCopy}>
                    <Text style={styles.deviceName}>{device.name}</Text>
                    <Text style={styles.deviceId}>{device.id}</Text>
                  </View>
                  <View style={styles.deviceActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`启动${device.name}接水`}
                      disabled={busyDeviceId === device.id}
                      onPress={() => startDevice(device.id, device.name)}
                      style={({ pressed }) => [
                        styles.deviceButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      {busyDeviceId === device.id &&
                      busyDeviceAction === 'start' ? (
                        <ActivityIndicator
                          color={colors.primary}
                          size="small"
                        />
                      ) : (
                        <Text style={styles.deviceButtonText}>接水</Text>
                      )}
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`停止${device.name}接水并结算`}
                      disabled={busyDeviceId === device.id}
                      onPress={() => void stopDevice(device.id)}
                      style={({ pressed }) => [
                        styles.stopButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      {busyDeviceId === device.id &&
                      busyDeviceAction === 'stop' ? (
                        <ActivityIndicator color={colors.coral} size="small" />
                      ) : (
                        <Text style={styles.stopButtonText}>停止</Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.empty}>
                <Ionicons color={colors.inkSoft} name="water-outline" size={28} />
                <Text style={styles.emptyText}>
                  未读到设备。可点击刷新，或确认官方 App 中已完成设备绑定。
                </Text>
              </View>
            )}
          </>
        )}

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons color={colors.coral} name="alert-circle" size={16} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
      </ScrollView>
    </WaterIntegrationModalShell>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    marginTop: spacing.xl,
  },
  sectionTitle: {
    ...typography.subheading,
  },
  caption: {
    ...typography.caption,
    lineHeight: 18,
  },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
  },
  captchaRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  captchaInput: {
    flex: 1,
  },
  captchaButton: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    height: 50,
    overflow: 'hidden',
    width: 116,
  },
  captchaImage: {
    height: '100%',
    width: '100%',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    height: 50,
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    height: 46,
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  balanceCard: {
    alignItems: 'center',
    backgroundColor: colors.navy,
    borderRadius: radius.xl,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.xl,
  },
  balanceLabel: {
    color: 'rgba(255,255,255,0.66)',
    fontSize: 11,
  },
  balanceValue: {
    color: colors.white,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginTop: 4,
  },
  balancePhone: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 10,
    marginTop: 3,
  },
  balanceIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.pill,
    height: 58,
    justifyContent: 'center',
    width: 58,
  },
  toolbar: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  toolButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.md,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    height: 44,
    justifyContent: 'center',
  },
  toolButtonText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  count: {
    color: colors.inkMuted,
    fontSize: 10,
  },
  deviceCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  deviceIcon: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: radius.md,
    height: 44,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 44,
  },
  deviceCopy: {
    flex: 1,
  },
  deviceName: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  deviceId: {
    color: colors.inkSoft,
    fontSize: 9,
    marginTop: 3,
  },
  deviceButton: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    height: 34,
    justifyContent: 'center',
    minWidth: 48,
    paddingHorizontal: 10,
  },
  deviceButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  stopButton: {
    alignItems: 'center',
    backgroundColor: colors.coralSoft,
    borderRadius: radius.pill,
    height: 34,
    justifyContent: 'center',
    minWidth: 48,
    paddingHorizontal: 10,
  },
  stopButtonText: {
    color: colors.coral,
    fontSize: 12,
    fontWeight: '800',
  },
  deviceActions: {
    gap: 6,
    marginLeft: spacing.sm,
  },
  empty: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    gap: spacing.sm,
    padding: spacing.xl,
  },
  emptyText: {
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
  },
  errorBox: {
    alignItems: 'flex-start',
    backgroundColor: colors.coralSoft,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.md,
  },
  errorText: {
    color: colors.coral,
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
  },
  pressed: {
    opacity: 0.68,
  },
});
