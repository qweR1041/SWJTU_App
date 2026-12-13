# 交大生活

面向西南交通大学学生的一站式校园生活客户端，将课程表、校园通知、校园卡入口、用水服务和常用校园链接整合到一个 App 中。

> 本项目为非官方客户端。请仅使用本人有权访问的账号和设备，并遵守学校及服务提供方的使用规则。



## 功能

- **首页**：今日课程表格、教务通知、快捷链接和自定义问候语
- **课程表**：App 内登录扬华学堂，同步课程、学生信息和通知；支持周次切换、课程冲突提示
- **日程**：添加本地待办事项，并同步到系统日历提醒
- **校园卡**：从 App 跳转微信或学校官方校园卡入口
- **第二课堂**：同步学时记录、历史数据并展示雷达图
- **慧生活798**：验证码登录、余额、设备列表、接水，以及停止并结算
- **洗浴服务商**：首次使用选择趣智校园或校客天下；趣智校园支持扫码、多设备、云端和 Android 蓝牙控制，校客天下支持支付宝小程序直达，微信端需手动搜索
- **U净**：跳转官方 App 处理公共洗衣机服务
- **本地优先**：登录凭证保存在系统 Keychain/Keystore，不经过自建校园账号后端

界面截图位于 [docs/screenshots](docs/screenshots)，部分图片记录的是开发过程中的界面。

## 技术栈

- Expo SDK 58
- React Native 0.88
- TypeScript
- React Navigation
- Expo SecureStore / WebView / Camera
- React Native BLE PLX

## 本地开发

环境要求：

- Node.js 20 或更高版本
- pnpm 11
- Android 原生构建需要 JDK 和 Android SDK

```powershell
pnpm install
pnpm typecheck
pnpm start
```

Web 预览：

```powershell
pnpm web
```

相机、蓝牙和自定义原生权限无法在 Expo Go 中完整验证，请使用原生开发构建或安装 APK。

## 构建 Android APK

Windows 用户可以双击 `一键编译APK.bat`。脚本会自动：

1. 将源码同步到短路径构建目录；
2. 从镜像安装锁定依赖；
3. 执行 `expo prebuild`；
4. 运行 TypeScript 检查；
5. 使用本机正式签名构建 `arm64-v8a` APK；
6. 将 APK 和 `SHA256SUMS.txt` 写入 `release/`。

常用参数：

```powershell
.\一键编译APK.bat -Clean
.\一键编译APK.bat -Prebuild
.\一键编译APK.bat -Install
```

签名配置位于用户目录，不应提交到 Git：

```text
%USERPROFILE%\.android\keystores\keystore.properties
```

首次配置或重建签名文件时，双击 `配置正式签名.bat`。

## 项目结构

```text
App.tsx
src/
  components/        通用组件、登录、扫码和业务弹层
  context/           应用状态
  data/              静态数据和快捷链接
  navigation/        底部导航
  screens/           首页、课表、校园卡、用水、我的
  security/          WebView 会话存储
  services/          课程、通知、校园卡、慧生活798、趣智校园和 BLE
  utils/             日期与格式化工具
docs/                接口、安全、第三方来源和发布说明
scripts/             签名配置与一键构建脚本
release/             Release 说明和本地构建产物
```

关键接口说明：

- [仅客户端课表方案](docs/CLIENT_ONLY_TIMETABLE.md)
- [WebView 适配规范](docs/WEBVIEW_STANDARD.md)
- [外部生活服务接入](docs/EXTERNAL_WATER_APPS.md)
- [校客天下接入调研](docs/XIAOKE_TIANXIA_INTEGRATION.md)
- [第三方项目来源](docs/THIRD_PARTY_NOTICES.md)
- [源码发布检查清单](docs/OPEN_SOURCE_CHECKLIST.md)

## 数据与安全

- 不在仓库中保存学校密码、短信验证码、设备 Token、Cookie、HAR 或支付凭证。
- WebView 与原生服务会话保存在设备本地安全存储中。
- 蓝牙水控操作可能产生真实费用，启动前会要求用户确认设备位置。
- 蓝牙费率包、消费上传和设备清理之间存在真实扣费风险，请先使用低余额测试账号验证。
- 充值、支付、校园卡身份认证由学校或对应官方服务处理。
- 漏洞和敏感数据问题请按 [SECURITY.md](SECURITY.md) 私下反馈。
- 权限、数据存储和网络请求说明见 [PRIVACY.md](PRIVACY.md)。

以下目录不会进入 Git：

```text
zhuabao/
node_modules/
android/
ios/
.build-logs/
release/**/*.apk
tools/.ilife798-deps/
```

## Release

APK/AAB 作为 GitHub Release 附件发布，不建议直接提交到源码仓库。构建、签名验证和发布步骤见 [release/README.md](release/README.md)。

应用支持从 GitHub 最新 Release 检查版本。配置 `.env` 中的
`EXPO_PUBLIC_GITHUB_OWNER` 和 `EXPO_PUBLIC_GITHUB_REPO` 后，启动时会自动检查，
也可在“我的 → 关于 → 检查更新”手动触发。APK 会在 App 内通过镜像下载、
校验 SHA-256 后交给 Android 系统安装器。完整流程见
[GitHub 上传与发布说明](docs/GITHUB_RELEASES.md)。

## 参与贡献

提交代码前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，运行：

```powershell
pnpm typecheck
```

## 第三方与致谢

部分校园用水接入方案参考以下 MIT 项目：

- https://github.com/yehu-imei/linyu
- https://github.com/nocookies111/life-798

完整来源和许可证文本见 [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md)。

## 许可证

本项目采用自定义的 [Jiaoda Life Source-Available License 1.0](LICENSE)：

- 源代码公开可见；
- 允许个人学习、研究和非商业测试；
- 允许私有修改；
- 禁止再分发源代码或 APK；
- 禁止销售、收费、转授权或其他商业使用。

这是一份源码可见许可证，不是 OSI 认可的开源许可证。第三方依赖继续遵循其各自
许可证，详见 [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md)。

## 品牌说明

正式公开分发前，请确认校名、校徽、校园服务名称和接口使用授权。若未获授权，应更换为独立产品名称和视觉标识。
