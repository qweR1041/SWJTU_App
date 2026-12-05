import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

const WECHAT_ANDROID_PACKAGE = 'com.tencent.mm';
const WECHAT_IOS_SCHEME = 'weixin://';
const WECHAT_IOS_STORE_URL = 'https://apps.apple.com/cn/app/id414478124';

/**
 * Optional official workbench deep link, for example:
 * weixin://... or https://... provided by the school.
 * Configure it as EXPO_PUBLIC_CAMPUS_CARD_DEEPLINK.
 */
const campusCardDeepLink =
  process.env.EXPO_PUBLIC_CAMPUS_CARD_DEEPLINK?.trim() ?? '';

export const hasDirectCampusCardLink = campusCardDeepLink.length > 0;

export type CampusCardLaunchResult =
  | 'card-opened'
  | 'wechat-opened'
  | 'store-opened'
  | 'unavailable';

async function openIfPossible(url: string) {
  try {
    if (await Linking.canOpenURL(url)) {
      await Linking.openURL(url);
      return true;
    }
  } catch {
    // Fall through to the platform-specific fallback.
  }
  return false;
}

export async function openCampusCardInWeChat(): Promise<CampusCardLaunchResult> {
  if (campusCardDeepLink && (await openIfPossible(campusCardDeepLink))) {
    return 'card-opened';
  }

  if (Platform.OS === 'android') {
    try {
      await Promise.resolve(IntentLauncher.openApplication(WECHAT_ANDROID_PACKAGE));
      return 'wechat-opened';
    } catch {
      try {
        await Linking.openURL(`market://details?id=${WECHAT_ANDROID_PACKAGE}`);
        return 'store-opened';
      } catch {
        return 'unavailable';
      }
    }
  }

  if (Platform.OS === 'ios') {
    if (await openIfPossible(WECHAT_IOS_SCHEME)) {
      return 'wechat-opened';
    }
    try {
      await Linking.openURL(WECHAT_IOS_STORE_URL);
      return 'store-opened';
    } catch {
      return 'unavailable';
    }
  }

  return 'unavailable';
}
