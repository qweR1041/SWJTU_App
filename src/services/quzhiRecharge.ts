import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

export type QuzhiRechargeChannel = 'alipay' | 'wechat';
export type QuzhiRechargeLaunchResult = 'mini-program' | 'app-only';

const ALIPAY_PACKAGE = 'com.eg.android.AlipayGphone';
const WECHAT_PACKAGE = 'com.tencent.mm';

// 仅保留官方公开小程序 ID 与页面路径，不附带任何个人会话参数。
const QUZHI_ALIPAY_APP_ID = '2018090661238647';
const QUZHI_ALIPAY_RECHARGE_PAGE = 'pages/recharge/recharge';
const QUZHI_WECHAT_APP_ID = 'wx2ded7c2a06ef15ea';
const QUZHI_WECHAT_HOME_PATH = 'pages/index/index';

function alipayRechargeUrls() {
  const encodedPage = encodeURIComponent(QUZHI_ALIPAY_RECHARGE_PAGE);
  return [
    `alipays://platformapi/startapp?appId=${QUZHI_ALIPAY_APP_ID}&page=${encodedPage}`,
    `alipay://platformapi/startapp?appId=${QUZHI_ALIPAY_APP_ID}&page=${encodedPage}`,
  ];
}

function wechatRechargeUrls() {
  return [
    `weixin://dl/business/?appid=${QUZHI_WECHAT_APP_ID}&path=${QUZHI_WECHAT_HOME_PATH}`,
  ];
}

async function openHostApp(packageName: string, fallbackScheme: string) {
  if (Platform.OS === 'android') {
    await Promise.resolve(IntentLauncher.openApplication(packageName));
    return;
  }
  await Linking.openURL(fallbackScheme);
}

export async function launchQuzhiRecharge(
  channel: QuzhiRechargeChannel,
): Promise<QuzhiRechargeLaunchResult> {
  const urls =
    channel === 'alipay' ? alipayRechargeUrls() : wechatRechargeUrls();

  for (const url of urls) {
    try {
      await Linking.openURL(url);
      return 'mini-program';
    } catch {
      // Try the next scheme candidate.
    }
  }

  try {
    if (channel === 'alipay') {
      await openHostApp(ALIPAY_PACKAGE, 'alipays://');
    } else {
      await openHostApp(WECHAT_PACKAGE, 'weixin://');
    }
    return 'app-only';
  } catch {
    throw new Error(
      channel === 'alipay'
        ? '未检测到支付宝，请先安装支付宝或改用微信小程序充值。'
        : '未检测到微信，请先安装微信或改用支付宝小程序充值。',
    );
  }
}
