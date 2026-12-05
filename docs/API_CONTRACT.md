# 校园服务 API 契约建议（可选）

当前产品按纯客户端模式接入，不使用本文件描述的 BFF。若后续因接口限制、缓存或密钥管理需要增加后端，可把本文件作为服务端契约参考。

客户端不应直接访问学校的内部网页或未经授权的抓包接口。推荐采用以下结构：

```text
React Native App
      │  HTTPS + 短期访问令牌
      ▼
BFF / API Gateway
  ├─ 统一身份认证适配器
  ├─ 教务系统适配器
  ├─ 一卡通适配器
  ├─ 宿舍水电适配器
  └─ 通知与任务队列
```

BFF（Backend for Frontend）负责把不同学校系统的数据归一化。客户端只依赖下面这一套稳定接口，学校系统升级时不需要重新发布 App。

## 认证

推荐 OAuth 2.0 / OIDC 或学校统一身份认证。客户端只持有短期访问令牌，刷新令牌存入 iOS Keychain 或 Android Keystore。

```http
POST /v1/auth/exchange
Content-Type: application/json

{
  "authorizationCode": "..."
}
```

```http
HTTP/1.1 200 OK

{
  "accessToken": "short-lived-token",
  "refreshToken": "device-bound-token",
  "expiresIn": 3600
}
```

禁止让客户端收集并持久化学校密码。

## 学生信息

```http
GET /v1/me
Authorization: Bearer <access-token>
```

```json
{
  "name": "林知夏",
  "studentId": "2023********",
  "college": "计算机与人工智能学院",
  "campus": "犀浦校区",
  "dorm": {
    "building": "5号宿舍楼",
    "room": "412"
  }
}
```

## 课程表

```http
GET /v1/timetable?term=2026-fall&week=8
Authorization: Bearer <access-token>
```

```json
{
  "term": "2026-fall",
  "week": 8,
  "courses": [
    {
      "id": "course-instance-id",
      "title": "数据结构",
      "teacher": "周老师",
      "location": "X3108",
      "weekday": 3,
      "startTime": "08:00",
      "endTime": "09:40"
    }
  ]
}
```

服务端应处理调课、停课和单双周。客户端展示课程实例，而不是只展示静态课程模板。

## 饭卡

```http
GET /v1/card
Authorization: Bearer <access-token>
```

```json
{
  "maskedCardNumber": "2023 **** **** 0712",
  "balance": 128.6,
  "currency": "CNY",
  "updatedAt": "2026-10-21T12:40:00+08:00"
}
```

```http
GET /v1/card/transactions?limit=20&cursor=...
```

充值使用“创建订单”和“查询订单”两步。写请求必须带幂等键：

```http
POST /v1/card/recharges
Authorization: Bearer <access-token>
Idempotency-Key: 4ad3e506-1de2-4b03-a86c-28d8e70ae2a1
Content-Type: application/json

{
  "amount": 100,
  "paymentChannel": "wechat"
}
```

```json
{
  "orderId": "recharge_123",
  "status": "pending",
  "paymentPayload": {
    "provider": "wechat",
    "prepayId": "..."
  }
}
```

只有服务端验签支付回调并确认入账后，才能把订单状态改为 `succeeded`。客户端轮询或通过推送获知最终状态。

## 宿舍用水

```http
GET /v1/water/current-bill
Authorization: Bearer <access-token>
```

```json
{
  "billId": "water-2026-10-412",
  "period": "2026-10",
  "amount": 18.4,
  "status": "unpaid",
  "usageLiters": 1280,
  "dailyUsage": [
    { "date": "2026-10-21", "liters": 21.4 }
  ]
}
```

```http
POST /v1/water/bills/water-2026-10-412/pay
Authorization: Bearer <access-token>
Idempotency-Key: 584a1717-6d76-4a2a-9632-52e392d15af5
```

支付成功后返回明确账单状态，不以客户端本地金额变化代替服务端确认。

## 统一错误格式

```json
{
  "error": {
    "code": "CARD_INSUFFICIENT_BALANCE",
    "message": "校园卡余额不足",
    "requestId": "req_123",
    "retryable": false
  }
}
```

建议至少定义以下错误码：

| 错误码 | 含义 |
| --- | --- |
| `AUTH_REQUIRED` | 登录失效 |
| `UPSTREAM_UNAVAILABLE` | 学校上游系统暂时不可用 |
| `CARD_INSUFFICIENT_BALANCE` | 饭卡余额不足 |
| `PAYMENT_PENDING` | 支付结果待确认 |
| `PAYMENT_DUPLICATED` | 幂等请求已处理 |
| `DATA_NOT_AUTHORIZED` | 未获得数据访问授权 |

## 上线前必须补齐

- HTTPS 强制启用、令牌轮换和最小权限
- 速率限制、接口熔断、超时和重试上限
- 支付回调验签、订单幂等、退款与日终对账
- 敏感字段脱敏、审计日志和个人信息删除机制
- 学校授权、隐私政策、用户协议和支付合规审查
