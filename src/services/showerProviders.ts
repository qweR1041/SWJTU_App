import AsyncStorage from '@react-native-async-storage/async-storage';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

export type ShowerProviderId = 'quzhi' | 'xiaoke';

export type ShowerProvider = {
  id: ShowerProviderId;
  name: string;
  description: string;
  note: string;
};

export const showerProviders: ShowerProvider[] = [
  {
    id: 'quzhi',
    name: '趣智校园',
    description: 'App 内扫码、云端与蓝牙直连洗浴',
    note: 'App 内操作',
  },
  {
    id: 'xiaoke',
    name: '校客天下',
    description: '支付宝官方小程序，微信端请手动搜索',
    note: '支付宝直达',
  },
];

const PROVIDER_KEY = 'jiaoda.shower.provider.v1';
const ALIPAY_PACKAGE = 'com.eg.android.AlipayGphone';

export async function loadShowerProvider(): Promise<ShowerProviderId | null> {
  try {
    const value = await AsyncStorage.getItem(PROVIDER_KEY);
    return value === 'quzhi' || value === 'xiaoke' ? value : null;
  } catch {
    return null;
  }
}

export async function saveShowerProvider(provider: ShowerProviderId) {
  await AsyncStorage.setItem(PROVIDER_KEY, provider);
}

async function openAlipay() {
  if (Platform.OS === 'android') {
    await IntentLauncher.openApplication(ALIPAY_PACKAGE);
    return;
  }
  await Linking.openURL('alipays://');
}

export async function launchXiaokeTianxia() {
  const alipayAppId =
    process.env.EXPO_PUBLIC_XIAOKE_ALIPAY_APP_ID?.trim() ?? '';
  const alipayUrl =
    process.env.EXPO_PUBLIC_XIAOKE_ALIPAY_URL?.trim() ?? '';
  const alipayPath =
    process.env.EXPO_PUBLIC_XIAOKE_ALIPAY_PATH?.trim() ?? '';
  const alipayPage = alipayPath
    ? `&page=${encodeURIComponent(alipayPath)}`
    : '';
  const candidates = [
    alipayAppId
      ? `alipays://platformapi/startapp?appId=${encodeURIComponent(
          alipayAppId,
        )}${alipayPage}`
      : '',
    alipayAppId
      ? `alipay://platformapi/startapp?appId=${encodeURIComponent(
          alipayAppId,
        )}${alipayPage}`
      : '',
    alipayUrl,
  ].filter(Boolean);

  for (const url of candidates) {
    try {
      await Linking.openURL(url);
      return 'alipay-mini-program' as const;
    } catch {
      // Try the next configured Alipay entry.
    }
  }
  await openAlipay();
  return 'alipay-only' as const;
}
