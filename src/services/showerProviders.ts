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
    description: '通过微信官方小程序使用',
    note: '微信官方入口',
  },
];

const PROVIDER_KEY = 'jiaoda.shower.provider.v1';
const ALIPAY_PACKAGE = 'com.eg.android.AlipayGphone';
const WECHAT_PACKAGE = 'com.tencent.mm';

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

async function openWechat() {
  if (Platform.OS === 'android') {
    await IntentLauncher.openApplication(WECHAT_PACKAGE);
    return;
  }
  await Linking.openURL('weixin://');
}

async function openAlipay() {
  if (Platform.OS === 'android') {
    await IntentLauncher.openApplication(ALIPAY_PACKAGE);
    return;
  }
  await Linking.openURL('alipays://');
}

export async function launchXiaokeTianxia() {
  const wechatUrl =
    process.env.EXPO_PUBLIC_XIAOKE_WECHAT_URL?.trim() ?? '';
  const wechatAppId =
    process.env.EXPO_PUBLIC_XIAOKE_WECHAT_APP_ID?.trim() ?? '';
  const wechatPath =
    process.env.EXPO_PUBLIC_XIAOKE_WECHAT_PATH?.trim() ?? '';
  const alipayAppId =
    process.env.EXPO_PUBLIC_XIAOKE_ALIPAY_APP_ID?.trim() ?? '';
  const alipayUrl =
    process.env.EXPO_PUBLIC_XIAOKE_ALIPAY_URL?.trim() ?? '';

  const wechatCandidates = [
    wechatUrl,
    wechatAppId
      ? `weixin://dl/business/?appid=${encodeURIComponent(wechatAppId)}${
          wechatPath ? `&path=${encodeURIComponent(wechatPath)}` : ''
        }&env_version=release`
      : '',
  ].filter(Boolean);
  for (const url of wechatCandidates) {
    try {
      await Linking.openURL(url);
      return 'wechat-mini-program' as const;
    } catch {
      // Try the next WeChat mini-program entry.
    }
  }

  const alipayCandidates = [
    alipayUrl,
    alipayAppId
      ? `alipays://platformapi/startapp?appId=${encodeURIComponent(alipayAppId)}`
      : '',
    alipayAppId
      ? `alipay://platformapi/startapp?appId=${encodeURIComponent(alipayAppId)}`
      : '',
  ].filter(Boolean);
  for (const url of alipayCandidates) {
    try {
      await Linking.openURL(url);
      return 'alipay-mini-program' as const;
    } catch {
      // Try the next configured Alipay scheme.
    }
  }

  try {
    await openWechat();
    return 'wechat-only' as const;
  } catch {
    await openAlipay();
    return 'alipay-only' as const;
  }
}
