# 纯客户端课表接入方案

本项目采用“用户登录后，所有凭证只保存在设备本地”的模式，不建设学校代理后端。

## 已确认的学校接口

```text
页面：https://yhxt.swjtu.edu.cn/study/teach/course/stu-course-list
登录：https://yhxt.swjtu.edu.cn/study/user-login
API： https://yhxt.swjtu.edu.cn/yethan
课表：GET /yethan/common/course-schedule/student-course-schedule
```

登录后的请求依赖以下信息：

- 浏览器 Cookie，包括 `ytoken` 等会话 Cookie
- `Authorization` 请求头
- `ytoken` 请求头
- URL 中的短时参数 `_j`

`_j` 不能长期复用。把一次抓包 URL 写死到 App 后，会返回“请求参数过期”。

## 推荐客户端链路

```text
App 内 WebView
  ↓ 打开扬华学堂登录页
学校 CAS 统一认证
  ↓
系统 WebView Cookie Store
  ↓ 自动加载课表页面
拦截 student-course-schedule JSON 响应
  ↓
解析并缓存为 App 的 Course 模型
```

由 WebView 中的学校页面自己生成短时签名，可以避免在 React Native 中复刻容易变化的加密逻辑。Cookie 保留在 iOS/Android WebView 的应用沙箱中，不发送给第三方服务器。

当前课表页右上角的“同步”按钮已经接入这个全屏 WebView。登录成功后，应用只拦截目标课表接口的 JSON 响应，其他页面、Cookie 和请求头不会进入 React Native 业务层。

## 凭证边界

- 不获取或保存用户密码。
- 不在 `AsyncStorage`、Redux 持久化或明文中保存 Cookie。
- 如果必须把 Cookie 或令牌传给 React Native 层，使用 `expo-secure-store`：

```ts
import { yethanSessionStore } from '../security/yethanSessionStore';

await yethanSessionStore.save({
  cookies,
  authorization,
  ytoken,
  expiresAt,
});
```

- iOS 使用 Keychain，Android 使用安全存储实现。
- Web 预览只在当前内存中保存会话，刷新页面后需要重新登录。
- 不把凭证写入日志、崩溃报告、埋点事件或截图。
- 会话失效时清除本地凭证并要求重新登录，不尝试静默绕过。

## 课表缓存

登录失败或校园网络不可用时，可展示最近一次成功同步的课表。缓存应包含：

```text
termId
termName
termStartDate
syncedAt
courses[]
customEvents[]
```

缓存只保存整理后的课程数据，不保存原始 `Cookie`、`Authorization`、`ytoken` 或 `_j`。实现位于 `src/services/timetableCache.ts`，App 重启后会恢复最近一次成功同步的课程。

## 需要补上的数据

已确认成功响应的 `code` 为 `00000`，`data` 为课程数组。每门课包含 `classTime1` 到 `classTime40` 以及对应的 `classPlace1` 到 `classPlace40`，每个非空时段格式类似：

```text
1-17周 星期二 6-8节@X2335(犀浦)
```

解析器位于 `src/services/yethanTimetable.ts`，已经支持：

- 多时段课程
- 连续周次
- 单周和双周
- 指定周次列表
- 地点和校区拆分
- 根据学校节次表转换上下课时间
- 无排课时段的课程计数

当前样本包含 11 门课程：成功转换为 10 个可展示时段，另有 1 门课没有上课时间。

后续需要继续核对：

```text
学校字段 → Course
课程名称 → title
教师名称 → teacher
教室名称 → location
星期 → weekday
节次 → 根据 termLessonStr 转换为 startTime / endTime
周次 → 用于判断当前周是否显示
```

不能只依据一个成功响应推断所有情况。后续仍需核对调课、停课、跨校区课程和学期切换。

## 校园通知同步

学校通知页是公开页面：

```text
页面：https://yhxt.swjtu.edu.cn/study/news/detail
列表：GET /yethan/public/web/webPage
分类：GET /yethan/public/web/webMainType
详情：https://yhxt.swjtu.edu.cn/study/news/detail?newsId=...
```

通知接口同样使用短时 `_j` 参数。`NewsSyncPortal` 在本机隐藏 WebView 中加载通知页，由学校页面生成签名并完成请求，App 只接收 `webPage` 的 JSON 响应。

通知解析后会保存标题、摘要、分类、发布时间、阅读量、重要标记和详情链接，不保存 Cookie 或签名。首页启动、下拉刷新以及课表同步完成后都会刷新通知。
