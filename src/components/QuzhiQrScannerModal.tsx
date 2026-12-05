import { Ionicons } from '@expo/vector-icons';
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  onScan: (value: string) => Promise<void>;
};

export function QuzhiQrScannerModal({ visible, onClose, onScan }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [processing, setProcessing] = useState(false);
  const [scanPaused, setScanPaused] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [error, setError] = useState('');
  const scanLocked = useRef(false);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setProcessing(false);
    setScanPaused(false);
    setTorchEnabled(false);
    setError('');
    scanLocked.current = false;
  }, [visible]);

  const requestCamera = async () => {
    setError('');
    try {
      const result = await requestPermission();
      if (!result.granted) {
        setError('未获得相机权限，无法扫描设备二维码。');
      }
    } catch {
      setError('无法请求相机权限，请稍后重试。');
    }
  };

  const handleBarcode = async (result: BarcodeScanningResult) => {
    if (scanLocked.current || !result.data.trim()) {
      return;
    }

    scanLocked.current = true;
    setScanPaused(true);
    setProcessing(true);
    setError('');
    try {
      await onScan(result.data);
      onClose();
    } catch (scanError) {
      setError(
        scanError instanceof Error
          ? scanError.message
          : '没有识别到有效的趣智校园设备，请重新扫描。',
      );
    } finally {
      setProcessing(false);
    }
  };

  const resumeScanning = () => {
    scanLocked.current = false;
    setScanPaused(false);
    setProcessing(false);
    setError('');
  };

  const openSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      setError('无法打开系统设置，请手动为应用开启相机权限。');
    }
  };

  const permissionBlocked =
    permission && !permission.granted && permission.canAskAgain === false;

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
      visible={visible}
    >
      <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>扫码添加设备</Text>
            <Text style={styles.subtitle}>对准设备上的“扫码用水”二维码</Text>
          </View>
          <Pressable
            accessibilityLabel="关闭扫码"
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons color={colors.white} name="close" size={23} />
          </Pressable>
        </View>

        {!permission ? (
          <View style={styles.permissionState}>
            <ActivityIndicator color={colors.amber} size="large" />
            <Text style={styles.permissionHint}>正在检查相机权限…</Text>
          </View>
        ) : permission.granted ? (
          <>
            <View style={styles.cameraContainer}>
              <CameraView
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                enableTorch={torchEnabled}
                facing="back"
                onBarcodeScanned={
                  processing || scanPaused ? undefined : (result) => {
                    void handleBarcode(result);
                  }
                }
                onMountError={() => {
                  setScanPaused(true);
                  setError('相机启动失败，请退出后重新打开扫码。');
                }}
                style={StyleSheet.absoluteFill}
              />

              <View pointerEvents="none" style={styles.cameraOverlay}>
                <View style={styles.scanFrame}>
                  <View style={[styles.corner, styles.cornerTopLeft]} />
                  <View style={[styles.corner, styles.cornerTopRight]} />
                  <View style={[styles.corner, styles.cornerBottomLeft]} />
                  <View style={[styles.corner, styles.cornerBottomRight]} />
                  <Ionicons
                    color="rgba(255,255,255,0.38)"
                    name="qr-code-outline"
                    size={54}
                  />
                  <Text style={styles.frameHint}>将二维码放入框内</Text>
                </View>
              </View>

              <Pressable
                accessibilityLabel={torchEnabled ? '关闭手电筒' : '打开手电筒'}
                accessibilityRole="button"
                onPress={() => setTorchEnabled((current) => !current)}
                style={({ pressed }) => [
                  styles.torchButton,
                  torchEnabled && styles.torchButtonActive,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  color={torchEnabled ? colors.surface : colors.white}
                  name={torchEnabled ? 'flashlight' : 'flashlight-outline'}
                  size={21}
                />
                <Text
                  style={[
                    styles.torchText,
                    torchEnabled && styles.torchTextActive,
                  ]}
                >
                  {torchEnabled ? '关闭照明' : '打开照明'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.footer}>
              {processing ? (
                <View style={styles.statusRow}>
                  <ActivityIndicator color={colors.amber} size="small" />
                  <Text style={styles.statusText}>已识别，正在添加设备…</Text>
                </View>
              ) : error ? (
                <>
                  <View style={styles.errorBox}>
                    <Ionicons
                      color={colors.coral}
                      name="alert-circle"
                      size={17}
                    />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={resumeScanning}
                    style={({ pressed }) => [
                      styles.retryButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons color={colors.white} name="scan" size={18} />
                    <Text style={styles.retryButtonText}>重新扫描</Text>
                  </Pressable>
                </>
              ) : (
                <Text style={styles.footerHint}>
                  识别后会自动读取设备信息，无需再次点击确认。
                </Text>
              )}
            </View>
          </>
        ) : (
          <View style={styles.permissionState}>
            <View style={styles.permissionIcon}>
              <Ionicons color={colors.amber} name="camera-outline" size={35} />
            </View>
            <Text style={styles.permissionTitle}>需要相机权限</Text>
            <Text style={styles.permissionHint}>
              相机仅用于扫描设备二维码，不会拍照或上传画面。
            </Text>
            {error ? <Text style={styles.permissionError}>{error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                void (permissionBlocked ? openSettings() : requestCamera())
              }
              style={({ pressed }) => [
                styles.permissionButton,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                color={colors.white}
                name={permissionBlocked ? 'settings-outline' : 'camera'}
                size={18}
              />
              <Text style={styles.permissionButtonText}>
                {permissionBlocked ? '打开系统设置' : '允许使用相机'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={({ pressed }) => [
                styles.cancelButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.cancelButtonText}>暂不添加</Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#081318',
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
    color: colors.white,
    fontSize: 21,
    fontWeight: '800',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11,
    marginTop: 3,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: radius.pill,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  cameraContainer: {
    flex: 1,
    marginHorizontal: spacing.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  cameraOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  scanFrame: {
    alignItems: 'center',
    backgroundColor: 'rgba(5, 18, 22, 0.22)',
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: radius.lg,
    borderWidth: 1,
    height: 245,
    justifyContent: 'center',
    position: 'relative',
    width: 245,
  },
  frameHint: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    fontWeight: '600',
    marginTop: spacing.md,
  },
  corner: {
    borderColor: colors.amber,
    height: 32,
    position: 'absolute',
    width: 32,
  },
  cornerTopLeft: {
    borderLeftWidth: 3,
    borderTopLeftRadius: radius.md,
    borderTopWidth: 3,
    left: -2,
    top: -2,
  },
  cornerTopRight: {
    borderRightWidth: 3,
    borderTopRightRadius: radius.md,
    borderTopWidth: 3,
    right: -2,
    top: -2,
  },
  cornerBottomLeft: {
    borderBottomLeftRadius: radius.md,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    bottom: -2,
    left: -2,
  },
  cornerBottomRight: {
    borderBottomRightRadius: radius.md,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    bottom: -2,
    right: -2,
  },
  torchButton: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: radius.pill,
    borderWidth: 1,
    bottom: spacing.xl,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 10,
    position: 'absolute',
  },
  torchButtonActive: {
    backgroundColor: colors.amber,
    borderColor: colors.amber,
  },
  torchText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  torchTextActive: {
    color: colors.surface,
  },
  footer: {
    minHeight: 124,
    padding: spacing.xl,
  },
  footerHint: {
    color: 'rgba(255,255,255,0.66)',
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
  },
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  statusText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  errorBox: {
    alignItems: 'flex-start',
    backgroundColor: 'rgba(227,111,92,0.15)',
    borderColor: 'rgba(227,111,92,0.35)',
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  errorText: {
    color: '#FFB7AD',
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
  },
  retryButton: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: colors.amber,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: 12,
  },
  retryButtonText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  permissionState: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
  },
  permissionIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(217,139,49,0.15)',
    borderRadius: radius.pill,
    height: 72,
    justifyContent: 'center',
    width: 72,
  },
  permissionTitle: {
    ...typography.heading,
    color: colors.white,
    marginTop: spacing.xl,
  },
  permissionHint: {
    color: 'rgba(255,255,255,0.64)',
    fontSize: 12,
    lineHeight: 19,
    marginTop: spacing.md,
    maxWidth: 300,
    textAlign: 'center',
  },
  permissionError: {
    color: '#FFB7AD',
    fontSize: 11,
    lineHeight: 17,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  permissionButton: {
    alignItems: 'center',
    backgroundColor: colors.amber,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xxl,
    minWidth: 210,
    paddingHorizontal: spacing.xl,
    paddingVertical: 14,
    justifyContent: 'center',
  },
  permissionButtonText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  cancelButton: {
    marginTop: spacing.lg,
    padding: spacing.md,
  },
  cancelButtonText: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.68,
  },
});
