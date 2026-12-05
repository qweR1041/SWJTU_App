# 慧生活798接口抓包工具

这个工具直接调用慧生活798的 HTTPS 接口，并在 Python 请求层生成 HAR，
不经过 Android 官方 App，因此不受 Android 证书固定影响。

仅在已授权的测试账号和设备上使用。

## 运行

推荐直接运行启动脚本，它会自动准备本工具需要的依赖：

```powershell
powershell -ExecutionPolicy Bypass -File tools\run-ilife798-capture.ps1
```

也可以手动安装依赖后运行：

```powershell
python -m pip install requests
python tools\ilife798_capture.py
```

脚本会依次提示：

1. 手机号
2. 图形验证码
3. 短信验证码

默认只抓取：

- 登录
- 钱包/余额
- 设备列表
- 消费记录
- 充值套餐

默认**不会**启动设备、停止设备、创建充值订单或支付。

## 抓取有副作用接口

确认设备周围安全且测试账号余额较少后，可以运行：

```powershell
powershell -ExecutionPolicy Bypass -File tools\run-ilife798-capture.ps1 --allow-side-effects
```

脚本仍会再次要求输入：

- `START`：确认启动真实设备
- `CREATE ORDER`：确认创建真实充值订单

创建订单后脚本只获取支付宝支付参数，不自动打开或支付。

## 输出

默认输出到：

```text
tools\ilife798-capture\
  ilife798-capture.har
  ilife798-capture-sanitized.har
  captcha.png
```

- `ilife798-capture.har`：完整原始 HAR，含 token、验证码和签名，禁止公开分享。
- `ilife798-capture-sanitized.har`：已脱敏的手机号、token、验证码、签名和 Cookie。

分析完成后建议删除原始 HAR 和验证码图片。
