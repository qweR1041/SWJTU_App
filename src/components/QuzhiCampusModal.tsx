import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BottomSheet } from './BottomSheet';
import { QuzhiQrScannerModal } from './QuzhiQrScannerModal';
import { WaterIntegrationModalShell } from './WaterIntegrationModalShell';
import {
  clearQuzhiCampusSession,
  fetchQuzhiCampusBalance,
  fetchQuzhiCampusDevice,
  loadQuzhiCampusSession,
  loginQuzhiCampus,
  parseQuzhiCampusDeviceCode,
  quzhiCampusDevices,
  QuzhiCampusError,
  type QuzhiBleSession,
  type QuzhiCampusDevice,
  type QuzhiCampusSession,
  sendQuzhiCampusSms,
  startQuzhiCampusDevice,
  stopQuzhiCampusDevice,
} from '../services/quzhiCampus';
import {
  disconnectQuzhiBluetooth,
  startQuzhiBluetoothDevice,
  stopQuzhiBluetoothDevice,
} from '../services/quzhiBle';
import {
  launchQuzhiRecharge,
  type QuzhiRechargeChannel,
} from '../services/quzhiRecharge';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请稍后重试';
}

type ActiveShowerSession =
  | { kind: 'cloud'; orderNo: string }
  | { kind: 'bluetooth'; orderNo: string; bleSession: QuzhiBleSession };

function sessionsFromStored(session: QuzhiCampusSession) {
  const active: Record<string, ActiveShowerSession> = {};
  for (const [snCode, bleSession] of Object.entries(session.bleSessions ?? {})) {
    active[snCode] = {
      kind: 'bluetooth',
      orderNo: bleSession.orderNo,
      bleSession,
    };
  }
  return active;
}

export function QuzhiCampusModal({ visible, onClose }: Props) {
  const [session, setSession] = useState<QuzhiCampusSession | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [devices, setDevices] = useState<QuzhiCampusDevice[]>([]);
  const [activeSessions, setActiveSessions] = useState<
    Record<string, ActiveShowerSession>
  >({});
  const [loading, setLoading] = useState(false);
  const [sendingSms, setSendingSms] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [busyDeviceSn, setBusyDeviceSn] = useState('');
  const [scannerVisible, setScannerVisible] = useState(false);
  const [rechargeSheetVisible, setRechargeSheetVisible] = useState(false);
  const [launchingRecharge, setLaunchingRecharge] =
    useState<QuzhiRechargeChannel | null>(null);
  const [closingPage, setClosingPage] = useState(false);
  const [error, setError] = useState('');
  const pendingRechargeRefreshRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const hasActiveUsage = Object.keys(activeSessions).length > 0;

  const refreshBalance = async (nextSession: QuzhiCampusSession) => {
    try {
      setBalance(await fetchQuzhiCampusBalance(nextSession));
    } catch (balanceError) {
      if (
        balanceError instanceof QuzhiCampusError &&
        balanceError.message.includes('重新登录')
      ) {
        await clearQuzhiCampusSession();
        setSession(null);
        setDevices([]);
        setActiveSessions({});
      }
      setError(errorMessage(balanceError));
    }
  };

  useEffect(() => {
    if (!visible) {
      setRechargeSheetVisible(false);
      pendingRechargeRefreshRef.current = false;
      return;
    }
    let active = true;
    setError('');
    void loadQuzhiCampusSession().then(async (stored) => {
      if (!active) {
        return;
      }
      setSession(stored);
      if (stored) {
        setPhone(stored.telephone);
        setDevices(quzhiCampusDevices(stored));
        setActiveSessions(sessionsFromStored(stored));
        await refreshBalance(stored);
      } else {
        setBalance(null);
        setDevices([]);
        setActiveSessions({});
      }
    });
    return () => {
      active = false;
      void disconnectQuzhiBluetooth();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !session) {
      pendingRechargeRefreshRef.current = false;
      return;
    }
    appStateRef.current = AppState.currentState;
    const subscription = AppState.addEventListener('change', (nextState) => {
      const previous = appStateRef.current;
      appStateRef.current = nextState;
      if (
        previous !== 'active' &&
        nextState === 'active' &&
        pendingRechargeRefreshRef.current
      ) {
        pendingRechargeRefreshRef.current = false;
        setLoading(true);
        void refreshBalance(session).finally(() => setLoading(false));
      }
    });
    return () => {
      subscription.remove();
    };
  }, [visible, session]);

  const sendSms = async () => {
    if (!/^1\d{10}$/.test(phone)) {
      setError('请输入 11 位手机号');
      return;
    }
    setSendingSms(true);
    setError('');
    try {
      await sendQuzhiCampusSms(phone);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('短信已发送', '请输入收到的趣智校园短信验证码。');
    } catch (sendError) {
      setError(errorMessage(sendError));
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
      const nextSession = await loginQuzhiCampus(phone, smsCode.trim());
      setSession(nextSession);
      setDevices(quzhiCampusDevices(nextSession));
      setActiveSessions(sessionsFromStored(nextSession));
      setSmsCode('');
      await refreshBalance(nextSession);
    } catch (loginError) {
      setError(errorMessage(loginError));
    } finally {
      setLoggingIn(false);
    }
  };

  const addScannedDevice = async (rawValue: string) => {
    if (!session) {
      throw new QuzhiCampusError('请先登录趣智校园后再扫码添加设备。');
    }
    setError('');
    try {
      const parsed = parseQuzhiCampusDeviceCode(rawValue);
      const result = await fetchQuzhiCampusDevice(session, parsed.macAddress);
      setSession(result.session);
      setDevices(quzhiCampusDevices(result.session));
      await Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      );
    } catch (resolveError) {
      const message = errorMessage(resolveError);
      setError(message);
      throw new Error(message);
    }
  };

  const startShower = async (device: QuzhiCampusDevice) => {
    if (!session) {
      return;
    }
    const anotherBluetoothDevice =
      device.controlMode === 'bluetooth' &&
      Object.entries(activeSessions).some(
        ([snCode, active]) =>
          snCode !== device.snCode && active.kind === 'bluetooth',
      );
    if (anotherBluetoothDevice) {
      Alert.alert(
        '已有蓝牙设备正在使用',
        '请先结束当前蓝牙设备，再启动另一台蓝牙水控设备。',
      );
      return;
    }
    setBusyDeviceSn(device.snCode);
    setError('');
    try {
      if (device.controlMode === 'bluetooth') {
        const result = await startQuzhiBluetoothDevice(session, device);
        setSession(result.session);
        setDevices(quzhiCampusDevices(result.session));
        setActiveSessions((current) => ({
          ...current,
          [device.snCode]: {
            kind: 'bluetooth',
            orderNo: result.activeSession.orderNo,
            bleSession: result.activeSession,
          },
        }));
        if (result.recovered) {
          Alert.alert(
            '已恢复当前用水',
            '设备仍在运行，且订单属于当前账号。已在设备卡片中恢复“结束洗浴”入口。',
          );
        } else if (!result.confirmed) {
          Alert.alert(
            '开阀结果未确认',
            '费率包可能已经写入设备，请先检查是否出水，不要重复点击开始。可在设备卡片中点击结束洗浴。',
          );
        }
      } else {
        const result = await startQuzhiCampusDevice(session, device.snCode);
        setActiveSessions((current) => ({
          ...current,
          [device.snCode]: {
            kind: 'cloud',
            orderNo: result.orderNo,
          },
        }));
        if (result.alreadyRunning) {
          Alert.alert('设备正在使用', '已恢复当前正在进行的订单。');
        }
      }
      await Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      );
    } catch (startError) {
      setError(errorMessage(startError));
    } finally {
      setBusyDeviceSn('');
    }
  };

  const stopShower = (device: QuzhiCampusDevice) => {
    const active = activeSessions[device.snCode];
    if (!session || !active) {
      return;
    }
    Alert.alert(
      '结束洗浴',
      '将发送关阀请求，并复核设备是否已经停止。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '结束',
          style: 'destructive',
          onPress: async () => {
            setBusyDeviceSn(device.snCode);
            setError('');
            try {
              let recordCleared: boolean | undefined;
              if (active.kind === 'bluetooth') {
                const result = await stopQuzhiBluetoothDevice(
                  session,
                  device,
                  active.bleSession,
                );
                setSession(result.session);
                setDevices(quzhiCampusDevices(result.session));
                recordCleared = result.recordCleared;
              } else {
                await stopQuzhiCampusDevice(
                  session,
                  device.snCode,
                  active.orderNo,
                );
              }
              setActiveSessions((current) => {
                const next = { ...current };
                delete next[device.snCode];
                return next;
              });
              await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              );
              await refreshBalance(session);
              if (active.kind === 'bluetooth' && recordCleared === false) {
                Alert.alert(
                  '设备已关闭',
                  '消费数据已提交，但设备记录清理未确认。若下次连接提示遗留数据，请再次点击停止完成清理。',
                );
              }
            } catch (stopError) {
              setError(errorMessage(stopError));
            } finally {
              setBusyDeviceSn('');
            }
          },
        },
      ],
    );
  };

  const logout = () => {
    Alert.alert('退出趣智校园', '将从本机删除当前登录凭证。', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出',
        style: 'destructive',
        onPress: () => {
          void clearQuzhiCampusSession();
          setSession(null);
          setBalance(null);
          setDevices([]);
          setActiveSessions({});
        },
      },
    ]);
  };

  const startRecharge = async (channel: QuzhiRechargeChannel) => {
    if (launchingRecharge) {
      return;
    }
    await Haptics.selectionAsync();
    setLaunchingRecharge(channel);
    setError('');
    try {
      const result = await launchQuzhiRecharge(channel);
      pendingRechargeRefreshRef.current = true;
      setRechargeSheetVisible(false);
      if (result === 'app-only') {
        Alert.alert(
          channel === 'alipay' ? '已打开支付宝' : '已打开微信',
          `未能直达趣智校园小程序，请在${
            channel === 'alipay' ? '支付宝' : '微信'
          }内搜索“趣智校园”完成充值，返回后会自动刷新余额。`,
        );
      }
    } catch (launchError) {
      Alert.alert('无法打开充值页面', errorMessage(launchError));
    } finally {
      setLaunchingRecharge(null);
    }
  };

  const closeActiveDevicesAndExit = async () => {
    if (closingPage) {
      return;
    }
    setClosingPage(true);
    setError('');
    const remainingSessions = { ...activeSessions };
    const failures: string[] = [];
    let latestSession = session;

    for (const [snCode, active] of Object.entries(activeSessions)) {
      const device = devices.find((item) => item.snCode === snCode);
      if (!session || !device) {
        failures.push(`${snCode}：缺少设备信息`);
        continue;
      }
      try {
        if (active.kind === 'bluetooth') {
          const result = await stopQuzhiBluetoothDevice(
            session,
            device,
            active.bleSession,
          );
          latestSession = result.session;
        } else {
          await stopQuzhiCampusDevice(
            session,
            device.snCode,
            active.orderNo,
          );
        }
        delete remainingSessions[snCode];
      } catch (closeError) {
        failures.push(`${device.name}：${errorMessage(closeError)}`);
      }
    }

    if (latestSession) {
      setSession(latestSession);
      setDevices(quzhiCampusDevices(latestSession));
    }
    setActiveSessions(remainingSessions);
    setClosingPage(false);

    if (failures.length > 0) {
      const message = failures.join('\n');
      setError(message);
      Alert.alert(
        '无法自动结束全部用水',
        `${message}\n\n未成功结束的设备仍保留在页面中，可再次操作。`,
      );
      return;
    }

    if (latestSession) {
      await refreshBalance(latestSession);
    }
    onClose();
  };

  const requestPageClose = () => {
    if (closingPage) {
      return;
    }
    if (Object.keys(activeSessions).length === 0) {
      onClose();
      return;
    }
    Alert.alert(
      '结束用水并离开？',
      '离开页面会先自动关闭设备并完成结算。若结算失败，页面会保留以便重试。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '结束并离开',
          style: 'destructive',
          onPress: () => void closeActiveDevicesAndExit(),
        },
      ],
    );
  };

  return (
    <WaterIntegrationModalShell
      visible={visible}
      title="趣智校园"
      subtitle="洗浴余额、设备开阀与关阀复核"
      onClose={requestPageClose}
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
              使用趣智校园绑定手机号。未注册手机号登录时会自动注册。
            </Text>
            <TextInput
              accessibilityLabel="趣智校园手机号"
              keyboardType="phone-pad"
              maxLength={11}
              onChangeText={setPhone}
              placeholder="手机号"
              style={styles.input}
              value={phone}
            />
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
                <ActivityIndicator color={colors.amber} size="small" />
              ) : (
                <Text style={styles.secondaryButtonText}>发送短信验证码</Text>
              )}
            </Pressable>
            <TextInput
              accessibilityLabel="趣智校园短信验证码"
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
                <Text style={styles.balanceLabel}>趣智校园余额</Text>
                <Text style={styles.balanceValue}>
                  {balance === null || (hasActiveUsage && balance <= 0)
                    ? hasActiveUsage
                      ? '结算后更新'
                      : '未读到'
                    : `¥${balance.toFixed(2)}`}
                </Text>
                <Text style={styles.balancePhone}>
                  {session.name || `尾号 ${session.telephone.slice(-4)}`}
                </Text>
              </View>
              <View style={styles.balanceIcon}>
                <Ionicons color={colors.white} name="body" size={30} />
              </View>
            </View>

            <View style={styles.toolbar}>
              <Pressable
                accessibilityRole="button"
                disabled={loading}
                onPress={async () => {
                  setLoading(true);
                  await refreshBalance(session);
                  setLoading(false);
                }}
                style={({ pressed }) => [
                  styles.toolButton,
                  pressed && styles.pressed,
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={colors.amber} size="small" />
                ) : (
                  <Ionicons color={colors.amber} name="refresh" size={17} />
                )}
                <Text style={styles.toolButtonText}>刷新</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="趣智校园充值"
                onPress={() => {
                  setError('');
                  setRechargeSheetVisible(true);
                }}
                style={({ pressed }) => [
                  styles.toolButton,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons color={colors.amber} name="wallet-outline" size={17} />
                <Text style={styles.toolButtonText}>充值</Text>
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
              <Text style={styles.sectionTitle}>扫码添加洗浴设备</Text>
            </View>
            <View style={styles.scanCard}>
              <View style={styles.scanPreview}>
                <Ionicons
                  color={colors.amber}
                  name="qr-code-outline"
                  size={38}
                />
              </View>
              <View style={styles.scanCopy}>
                <Text style={styles.scanTitle}>扫描设备二维码</Text>
                <Text style={styles.scanCaption}>
                  对准“扫码用水”二维码，识别后自动添加。
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="扫码添加趣智校园设备"
                onPress={() => {
                  setError('');
                  setScannerVisible(true);
                }}
                style={({ pressed }) => [
                  styles.scanButton,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  color={colors.white}
                  name="scan-outline"
                  size={15}
                />
                <Text style={styles.scanButtonText}>扫码添加</Text>
              </Pressable>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>我的洗浴设备</Text>
              <Text style={styles.deviceCount}>{devices.length} 台</Text>
            </View>
            {devices.length > 0 ? (
              devices.map((device) => {
                const active = activeSessions[device.snCode];
                const busy = busyDeviceSn === device.snCode;
                const unavailable =
                  device.controlMode === 'cloud' && !device.online;
                return (
                  <View key={device.snCode} style={styles.deviceCard}>
                    <View style={styles.deviceHeader}>
                      <View style={styles.deviceIcon}>
                        <Ionicons
                          color={colors.amber}
                          name={
                            device.controlMode === 'bluetooth'
                              ? 'bluetooth'
                              : 'water-outline'
                          }
                          size={23}
                        />
                      </View>
                      <View style={styles.deviceCopy}>
                        <Text style={styles.deviceName}>{device.name}</Text>
                        <Text style={styles.deviceMeta}>
                          {device.snCode} ·{' '}
                          {device.controlMode === 'bluetooth'
                            ? '蓝牙直连'
                            : device.online
                              ? '云端在线'
                              : '云端离线'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          active ? styles.statusActive : styles.statusIdle,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            active && styles.statusTextActive,
                          ]}
                        >
                          {active ? '使用中' : '空闲'}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      disabled={busy || unavailable}
                      onPress={() =>
                        active ? stopShower(device) : void startShower(device)
                      }
                      style={[
                        styles.deviceControl,
                        active && styles.deviceControlStop,
                        (busy || unavailable) && styles.deviceControlDisabled,
                      ]}
                    >
                      {busy ? (
                        <ActivityIndicator
                          color={active ? colors.coral : colors.white}
                          size="small"
                        />
                      ) : (
                        <>
                          <Ionicons
                            color={active ? colors.coral : colors.white}
                            name={active ? 'stop-circle' : 'water'}
                            size={19}
                          />
                          <Text
                            style={[
                              styles.deviceControlText,
                              active && styles.deviceControlTextStop,
                            ]}
                          >
                            {active
                              ? '结束洗浴'
                              : unavailable
                                ? '设备离线'
                                : device.controlMode === 'bluetooth'
                                  ? '蓝牙开始洗浴'
                                  : '开始洗浴'}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                );
              })
            ) : (
              <View style={styles.noDevices}>
                <Ionicons
                  color={colors.inkSoft}
                  name="bluetooth-outline"
                  size={26}
                />
                <Text style={styles.noDevicesText}>
                  还没有添加设备，扫描设备二维码后会显示在这里。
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
      <QuzhiQrScannerModal
        onClose={() => setScannerVisible(false)}
        onScan={addScannedDevice}
        visible={scannerVisible}
      />
      <BottomSheet
        visible={rechargeSheetVisible}
        title="趣智校园充值"
        description={
          session
            ? `跳转官方小程序完成充值，返回后自动刷新余额。当前账号：${
                session.name
                  ? `${session.name}（尾号 ${session.telephone.slice(-4)}）`
                  : `尾号 ${session.telephone.slice(-4)}`
              }`
            : '跳转官方小程序完成充值，返回后自动刷新余额。'
        }
        onClose={() => {
          if (!launchingRecharge) {
            setRechargeSheetVisible(false);
          }
        }}
      >
        <View style={styles.rechargeOptions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="使用支付宝小程序为趣智校园充值"
            disabled={launchingRecharge !== null}
            onPress={() => void startRecharge('alipay')}
            style={({ pressed }) => [
              styles.rechargeOption,
              pressed && styles.pressed,
              launchingRecharge !== null && styles.rechargeOptionDisabled,
            ]}
          >
            <View
              style={[
                styles.rechargeOptionIcon,
                { backgroundColor: colors.blueSoft },
              ]}
            >
              <Ionicons color={colors.blue} name="wallet-outline" size={25} />
            </View>
            <View style={styles.rechargeOptionCopy}>
              <Text style={styles.rechargeOptionTitle}>支付宝小程序</Text>
              <Text style={styles.rechargeOptionDesc}>
                直达趣智校园充值页，无需安装官方 App
              </Text>
            </View>
            <Text style={[styles.rechargeOptionAction, { color: colors.blue }]}>
              {launchingRecharge === 'alipay' ? '打开中' : '去充值'}
            </Text>
            <Ionicons color={colors.inkSoft} name="chevron-forward" size={18} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="使用微信小程序为趣智校园充值"
            disabled={launchingRecharge !== null}
            onPress={() => void startRecharge('wechat')}
            style={({ pressed }) => [
              styles.rechargeOption,
              pressed && styles.pressed,
              launchingRecharge !== null && styles.rechargeOptionDisabled,
            ]}
          >
            <View
              style={[
                styles.rechargeOptionIcon,
                { backgroundColor: colors.successSoft },
              ]}
            >
              <Ionicons
                color={colors.success}
                name="chatbubble-ellipses-outline"
                size={25}
              />
            </View>
            <View style={styles.rechargeOptionCopy}>
              <Text style={styles.rechargeOptionTitle}>微信小程序</Text>
              <Text style={styles.rechargeOptionDesc}>
                跳转趣智校园微信小程序首页充值
              </Text>
            </View>
            <Text
              style={[styles.rechargeOptionAction, { color: colors.success }]}
            >
              {launchingRecharge === 'wechat' ? '打开中' : '去充值'}
            </Text>
            <Ionicons color={colors.inkSoft} name="chevron-forward" size={18} />
          </Pressable>
        </View>
        <View style={styles.rechargeHint}>
          <Ionicons
            color={colors.inkSoft}
            name="shield-checkmark-outline"
            size={16}
          />
          <Text style={styles.rechargeHintText}>
            支付与退款均由趣智校园官方小程序处理，请确认充值手机号与当前登录账号一致。
          </Text>
        </View>
      </BottomSheet>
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
    fontSize: 15,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.amber,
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
    backgroundColor: colors.amberSoft,
    borderRadius: radius.md,
    height: 46,
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#A56518',
    fontSize: 13,
    fontWeight: '700',
  },
  balanceCard: {
    alignItems: 'center',
    backgroundColor: '#AD6B20',
    borderRadius: radius.xl,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.xl,
  },
  balanceLabel: {
    color: 'rgba(255,255,255,0.68)',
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
    color: 'rgba(255,255,255,0.62)',
    fontSize: 10,
    marginTop: 3,
  },
  balanceIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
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
  deviceCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginTop: spacing.md,
    padding: spacing.lg,
  },
  scanCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  scanPreview: {
    alignItems: 'center',
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(217,139,49,0.22)',
    borderRadius: radius.md,
    borderWidth: 1,
    height: 54,
    justifyContent: 'center',
    width: 54,
  },
  scanCopy: {
    flex: 1,
  },
  scanTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  scanCaption: {
    color: colors.inkMuted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 3,
  },
  scanButton: {
    alignItems: 'center',
    backgroundColor: colors.amber,
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 4,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 11,
  },
  scanButtonText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '800',
  },
  deviceCount: {
    color: colors.inkMuted,
    fontSize: 10,
  },
  deviceHeader: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  deviceIcon: {
    alignItems: 'center',
    backgroundColor: colors.amberSoft,
    borderRadius: radius.md,
    height: 46,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 46,
  },
  deviceCopy: {
    flex: 1,
  },
  deviceName: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  deviceMeta: {
    color: colors.inkSoft,
    fontSize: 9,
    marginTop: 4,
  },
  statusBadge: {
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  statusIdle: {
    backgroundColor: colors.successSoft,
  },
  statusActive: {
    backgroundColor: colors.coralSoft,
  },
  statusText: {
    color: colors.success,
    fontSize: 9,
    fontWeight: '800',
  },
  statusTextActive: {
    color: colors.coral,
  },
  deviceControl: {
    alignItems: 'center',
    backgroundColor: colors.amber,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    height: 50,
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  deviceControlStop: {
    backgroundColor: colors.coralSoft,
  },
  deviceControlDisabled: {
    opacity: 0.5,
  },
  deviceControlText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  deviceControlTextStop: {
    color: colors.coral,
  },
  noDevices: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    gap: spacing.sm,
    padding: spacing.xl,
  },
  noDevicesText: {
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 17,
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
  rechargeOptions: {
    gap: spacing.md,
  },
  rechargeOption: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.line,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
  },
  rechargeOptionDisabled: {
    opacity: 0.6,
  },
  rechargeOptionIcon: {
    alignItems: 'center',
    borderRadius: radius.md,
    height: 46,
    justifyContent: 'center',
    width: 46,
  },
  rechargeOptionCopy: {
    flex: 1,
  },
  rechargeOptionTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  rechargeOptionDesc: {
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  rechargeOptionAction: {
    fontSize: 12,
    fontWeight: '700',
  },
  rechargeHint: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  rechargeHintText: {
    color: colors.inkMuted,
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
  },
  pressed: {
    opacity: 0.68,
  },
});
