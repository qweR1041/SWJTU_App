# 外部校园生活应用入口

饮用水、洗浴和公共洗衣机实际由三个外部服务提供。慧生活798和趣智校园已在 App 内接入官方服务接口；U净仍提供受控跳转入口。

| 分类 | 应用 | iOS Bundle ID | Android 初始包名 |
| --- | --- | --- | --- |
| 饮用水 | 慧生活798 | `com.hnkzy.smartLife` | `com.cloudora.android` |
| 洗浴 | 趣智校园 | `com.klcxkj.qschool` | `com.klcxkj.zqxy` |
| 公共洗衣机 | U净 | `com.midea.vm.washer` | `com.midea.vm.washer` |

## 当前接入能力

- 慧生活798：图形验证码、短信验证码登录、余额、已绑定饮水设备、开始接水，以及独立的停止并结算操作。充值仍跳转官方 App。
- 趣智校园：短信验证码登录、余额、相机扫描并保存多个设备、云端设备开关阀、蓝牙直连设备开关阀及消费上传；充值支持直达支付宝/微信官方小程序，并在返回 App 后自动刷新余额。
- 校客天下：用户首次选择洗浴服务商后，点击“洗浴”会进入平台选择页。支付宝小程序可直达；微信小程序暂未接入，会提示用户在微信内手动搜索“校客天下”。
- 仅服务端明确返回 `isBle: true` 的设备进入蓝牙通道；`smallTypeId` 只描述设备类别，不能用于推断蓝牙能力。
- 蓝牙直连使用 `FF00/FF01/FF02` 私有 GATT 服务，登录凭证和进行中的蓝牙订单保存在本机安全存储中。关阀后若结算失败，会保留待结算状态，用户可再次点击结束重试。
- U净：仍使用 Android `expo-intent-launcher` 或应用商店跳转。

两个已接入服务都不经过自建服务器。Token 等敏感会话由 `expo-secure-store` 保存到系统 Keychain/Keystore，应用不记录短信验证码。

## 外部 App 跳转

Android 使用 `expo-intent-launcher` 的 `openApplication` 直接启动已安装应用。如果启动失败，会提示用户前往应用商店。iOS 当前默认打开对应的 App Store 页面；只有在厂商提供明确的 URL Scheme 后，才能直接唤起已安装的 iOS 应用。

Android 11 及更高版本需要声明包可见性。项目通过 `plugins/withExternalWaterApps.js` 写入目标包名与 `alipays`/`alipay`/`weixin` Scheme 查询。Expo Go 使用自身宿主 Manifest，无法包含这项配置，因此 Expo Go 中可能错误提示“未安装”；需要使用开发构建或正式安装包验证。

配置位于 `src/services/externalWaterApps.ts`。如果 Android 直接启动失败，应通过设备确认实际包名，不要继续猜测：

```powershell
adb shell pm list packages | Select-String "cloudora|klcxkj|midea"
```

App 不保存密码、Cookie 或支付信息。慧生活798和趣智校园的短期会话凭证只保存在本机安全存储中，用户可在各自界面主动退出并删除。

## 上游参考

接口方案参考了 [yehu-imei/linyu](https://github.com/yehu-imei/linyu) 和 [nocookies111/life-798](https://github.com/nocookies111/life-798)。两者均以 MIT License 发布，来源说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
