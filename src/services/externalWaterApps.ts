import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

export type ExternalWaterAppId = 'drinking' | 'shower' | 'laundry';

export type ExternalWaterApp = {
  id: ExternalWaterAppId;
  category: string;
  name: string;
  description: string;
  note: string;
  icon: 'water-outline' | 'body-outline' | 'shirt-outline';
  accent: string;
  softColor: string;
  androidPackage: string;
  iosStoreUrl: string;
};

export const externalWaterApps: ExternalWaterApp[] = [
  {
    id: 'drinking',
    category: '饮用水',
    name: '慧生活798',
    description: '宿舍饮用水、账户与取水',
    note: '打开原服务',
    icon: 'water-outline',
    accent: '#2879B9',
    softColor: '#E6F1FA',
    androidPackage: 'com.cloudora.android',
    iosStoreUrl: 'https://apps.apple.com/cn/app/id1490809012',
  },
  {
    id: 'shower',
    category: '洗浴',
    name: '趣智校园',
    description: '公共浴室与洗浴服务',
    note: '可能跳转支付宝',
    icon: 'body-outline',
    accent: '#D98B31',
    softColor: '#FFF3DF',
    androidPackage: 'com.klcxkj.zqxy',
    iosStoreUrl: 'https://apps.apple.com/cn/app/id1264484428',
  },
  {
    id: 'laundry',
    category: '公共洗衣机',
    name: 'U净',
    description: '洗衣机查询、预约与启动',
    note: '打开原服务',
    icon: 'shirt-outline',
    accent: '#3C8A63',
    softColor: '#E6F3EB',
    androidPackage: 'com.midea.vm.washer',
    iosStoreUrl: 'https://apps.apple.com/cn/app/id1142157881',
  },
];

export async function launchExternalWaterApp(
  app: ExternalWaterApp,
): Promise<'opened' | 'store-required'> {
  if (Platform.OS !== 'android') {
    return 'store-required';
  }

  try {
    await Promise.resolve(IntentLauncher.openApplication(app.androidPackage));
    return 'opened';
  } catch {
    return 'store-required';
  }
}

export async function openExternalWaterStore(app: ExternalWaterApp) {
  if (Platform.OS === 'ios') {
    await Linking.openURL(app.iosStoreUrl);
    return;
  }

  if (Platform.OS === 'android') {
    const marketUrls = [
      `market://details?id=${encodeURIComponent(app.androidPackage)}`,
      `appmarket://details?id=${encodeURIComponent(app.androidPackage)}`,
    ];

    for (const url of marketUrls) {
      try {
        if (await Linking.canOpenURL(url)) {
          await Linking.openURL(url);
          return;
        }
      } catch {
        // Try the next installed app-store handler.
      }
    }
  }

  await Linking.openURL(
    `https://appgallery.huawei.com/search/${encodeURIComponent(app.name)}`,
  );
}
