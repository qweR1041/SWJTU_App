# 校客天下洗浴接入调研

## 结论

MorJS 是多端小程序编译框架，不是支付宝小程序运行时，也没有 React Native
目标。它不能把已经发布的支付宝小程序包直接嵌入当前 Expo/React Native App。

MorJS 的已验证编译目标包括：

- 支付宝小程序；
- 微信小程序；
- 百度小程序；
- 字节小程序；
- 钉钉、快手、QQ、淘宝小程序；
- Web/H5。

当前 App 采用的可行方案是：

1. 用户首次使用洗浴功能时选择“趣智校园”或“校客天下”。
2. 选择结果保存在本机。
3. 趣智校园继续使用 App 内页面和蓝牙协议。
4. 校客天下优先通过微信官方小程序启动，支付宝小程序作为备用。
5. 后续配置微信 URL Link/Short Link，或 AppID + 页面路径后，可直接打开目标小程序页面。

## 配置

复制 `.env.example` 中的变量，优先配置微信小程序：

```dotenv
EXPO_PUBLIC_XIAOKE_WECHAT_URL=从微信获取的URL Link或Short Link
```

或者：

```dotenv
EXPO_PUBLIC_XIAOKE_WECHAT_APP_ID=微信小程序AppID
EXPO_PUBLIC_XIAOKE_WECHAT_PATH=pages/example/index
```

支付宝小程序可作为备用：

```dotenv
EXPO_PUBLIC_XIAOKE_ALIPAY_APP_ID=支付宝小程序AppID
```

或者配置从官方分享中得到的完整启动链接：

```dotenv
EXPO_PUBLIC_XIAOKE_ALIPAY_URL=alipays://...
```

未配置时，App 会优先打开微信并提示用户搜索“校客天下”；微信不可用时再尝试支付宝。这不等同于直接进入官方小程序。

## 为什么不能直接抓包重写

支付宝小程序不是普通 H5：

- 登录态由支付宝 `my.*` 运行时提供；
- 手机号授权、支付和签约依赖支付宝开放平台；
- 蓝牙、扫码和支付可能经过支付宝容器桥接；
- 服务端请求可能包含小程序运行时生成的签名、票据和风控参数。

在没有“校客天下”源码或官方 API 的情况下，仅凭 AppID 无法复刻完整下单和支付链路。

## 使用 MorJS 的完整路线

只有在取得厂商提供的支付宝小程序源码和书面授权后，才可进一步尝试：

1. 使用 `@morjs/plugin-compiler-alipay` 将支付宝 DSL 编译为 Web/H5。
2. 用 `@morjs/runtime-web` 替换 `my.*` 小程序 API。
3. 重写支付宝登录、手机号授权、支付、蓝牙和扫码桥接。
4. 由学校或厂商提供受控 H5 域名和 CORS 接口。
5. 将 H5 放进 App 的标准 WebView，并单独处理登录与支付跳转。

这条路线工作量接近重新开发一套客户端，并不能通过 MorJS 一条命令完成。

## 推荐优先级

1. 优先向“校客天下”运营方获取微信小程序 URL Link/Short Link、AppID 和页面路径；支付宝小程序信息作为备用。
2. 询问是否提供学校专用 H5、API 或原生 SDK。
3. 如果只能使用支付宝小程序，保留外部启动方案。
4. 只有拿到源码和接口授权后，再评估 MorJS Web 改造。
