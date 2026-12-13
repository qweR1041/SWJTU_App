# 校客天下洗浴接入

## 当前实现

1. 用户首次进入“洗浴”时选择“趣智校园”或“校客天下”，选择结果保存在本机。
2. 选择“趣智校园”时继续打开 App 内的扫码、云端和蓝牙页面。
3. 选择“校客天下”后，点击“洗浴”会进入平台选择页。
4. 支付宝小程序可以通过官方 Scheme 直接跳转。
5. 微信小程序暂未接入，平台选择页会显示说明，用户可以打开微信手动搜索
   “校客天下”。

## 支付宝

当前使用支付宝客户端启动 Scheme：

```text
alipays://platformapi/startapp?appId=<小程序AppID>&page=<编码后的页面路径>
```

配置：

```dotenv
EXPO_PUBLIC_XIAOKE_ALIPAY_APP_ID=2021004146656946
EXPO_PUBLIC_XIAOKE_ALIPAY_PATH=pages/index/index
EXPO_PUBLIC_XIAOKE_ALIPAY_URL=https://ur.alipay.com/...
```

AppID + 页面路径优先；完整支付宝启动链接作为回退。支付宝不可用时，App 会打开
支付宝首页并提示用户搜索“校客天下”。

## 微信暂未接入的原因

微信小程序不能仅凭公开 AppID 直接生成可用的 `weixin://dl/business/?t=...`
启动 Scheme。官方生成接口需要小程序 AppSecret，而 AppSecret 不能放入移动端
代码。当前无法从校客天下运营方取得 AppID/AppSecret，因此已移除微信小程序跳转
功能。

微信平台选择入口保留为不可用状态，点击时会提示：

> 目前无法获取微信直达凭证，请使用支付宝小程序，或打开微信手动搜索“校客天下”。

App 不会尝试拼接无效的微信 Scheme，也不会打开第三方分享中转页。

## 后续恢复微信跳转

只有在取得校客天下运营方授权和微信小程序凭据后，才能恢复：

- 服务端调用 `wxa/generatescheme`，向 App 返回短期 `openlink`；
- 或使用微信 OpenSDK 的 `launchMiniProgram`，并完成移动应用 AppID、签名和
  Universal Link 配置。

AppSecret 只能保存在服务端，不能写入 `.env` 的 `EXPO_PUBLIC_*` 变量。

## 验证清单

1. 选择“校客天下”后，平台页同时显示微信说明和可用的支付宝入口。
2. 点击微信入口只显示提示，不启动任何微信 Scheme。
3. 点击支付宝入口能够打开校客天下支付宝小程序。
4. 切换为趣智校园后，不再显示校客天下平台页。
