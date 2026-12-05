# WebView 移动端标准

所有需要用户登录、查看或操作的 WebView 必须复用
`src/components/StandardWebView.tsx`。

统一标准：

- 使用系统 WebView 双指缩放，不显示内置放大/缩小按钮。
- 同时允许页面横向和纵向滚动。
- 页面加载、跳转和重新渲染后重新应用 viewport。
- 输入框获得焦点或软键盘出现时，将输入框滚动到可视区域。
- 允许主页面和 iframe 执行必要的桥接脚本。
- 不保存 Cookie、Token 或密码到 AsyncStorage；登录态继续由系统 WebView 管理。

页面特有的 CSS 不得重新设置 `overflow-x: hidden` 或
`touch-action: none`，否则会破坏双向滑动和双指缩放。
