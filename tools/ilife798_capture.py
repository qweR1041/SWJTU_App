#!/usr/bin/env python3
"""Interactive ILife798 API capture tool.

This script talks directly to the same HTTPS API used by the ILife798 client.
It records requests and responses into a HAR file, so Android certificate
pinning is not involved.

Use only with an account you are authorized to test. The raw HAR contains
one-time login material and access tokens; keep it private.
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import json
import os
import re
import secrets
import string
import sys
import time
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import requests


GATEWAY = "https://i.ilife798.com/api/v1"
OFFICIAL_VER = "3.1.9"
USER_AGENT = f"Android_ilife798_{OFFICIAL_VER}"
APP_TYPE_DEVICE = "1,1"
LOGIN_SALT = "AbCdEfGhIjKlMnOpQrStUvWxYz12345"
CAPTCHA_DIR = Path(__file__).resolve().parent / "ilife798-capture"

SENSITIVE_HEADERS = {
    "authorization",
    "cookie",
    "set-cookie",
    "proxy-authorization",
}
SENSITIVE_QUERY_KEYS = {"sign", "ticket"}
SENSITIVE_JSON_KEYS = {
    "token",
    "authorization",
    "authcode",
    "sign",
    "phone",
    "un",
    "uid",
}


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace(
        "+00:00", "Z"
    )


def login_signature(phone: str, sms_code: str) -> str:
    raw = f"authCode={sms_code}&un={phone}{LOGIN_SALT}"
    return hashlib.md5(raw.encode("utf-8")).hexdigest()


def normalize_headers(headers: dict[str, str]) -> list[dict[str, str]]:
    return [{"name": str(name), "value": str(value)} for name, value in headers.items()]


def cookie_header_objects(value: str) -> list[dict[str, str]]:
    result = []
    for part in value.split(";"):
        name, separator, cookie_value = part.strip().partition("=")
        if separator and name:
            result.append({"name": name, "value": cookie_value})
    return result


def request_content(request: requests.PreparedRequest) -> tuple[list, dict | None]:
    query = [
        {"name": name, "value": value}
        for name, value in parse_qsl(urlsplit(request.url or "").query, keep_blank_values=True)
    ]
    body = request.body
    if body is None:
        return query, None

    raw = body if isinstance(body, bytes) else str(body).encode("utf-8")
    mime = request.headers.get("Content-Type", "application/octet-stream")
    post_data: dict[str, Any] = {
        "mimeType": mime,
        "encoding": "base64",
        "text": base64.b64encode(raw).decode("ascii"),
    }
    if "application/x-www-form-urlencoded" in mime:
        post_data["params"] = [
            {"name": name, "value": value}
            for name, value in parse_qsl(raw.decode("utf-8", errors="replace"))
        ]
    return query, post_data


def response_content(response: requests.Response) -> dict[str, Any]:
    mime = response.headers.get("Content-Type", "application/octet-stream")
    body = response.content
    is_text = (
        mime.startswith("text/")
        or "json" in mime.lower()
        or "javascript" in mime.lower()
        or "xml" in mime.lower()
    )
    content: dict[str, Any] = {
        "size": len(body),
        "mimeType": mime,
    }
    if is_text:
        content["text"] = body.decode("utf-8", errors="replace")
    else:
        content["text"] = base64.b64encode(body).decode("ascii")
        content["encoding"] = "base64"
    return content


class HarRecorder:
    def __init__(self) -> None:
        self.entries: list[dict[str, Any]] = []

    def record(self, response: requests.Response, started: dt.datetime) -> None:
        request = response.request
        elapsed_ms = max(0.0, (dt.datetime.now(dt.timezone.utc) - started).total_seconds() * 1000)
        query, post_data = request_content(request)
        request_data: dict[str, Any] = {
            "method": request.method or "GET",
            "url": request.url or "",
            "httpVersion": "HTTP/1.1",
            "headers": normalize_headers(dict(request.headers)),
            "queryString": query,
            "cookies": cookie_header_objects(request.headers.get("Cookie", "")),
            "headersSize": -1,
            "bodySize": len(request.body or b""),
        }
        if post_data:
            request_data["postData"] = post_data

        response_data: dict[str, Any] = {
            "status": response.status_code,
            "statusText": response.reason or "",
            "httpVersion": "HTTP/1.1",
            "headers": normalize_headers(dict(response.headers)),
            "cookies": [
                {
                    "name": name,
                    "value": value,
                    "path": "/",
                    "domain": urlsplit(request.url or "").hostname or "",
                }
                for name, value in response.cookies.items()
            ],
            "content": response_content(response),
            "redirectURL": response.headers.get("Location", ""),
            "headersSize": -1,
            "bodySize": len(response.content),
        }
        self.entries.append(
            {
                "startedDateTime": started.isoformat(timespec="milliseconds").replace(
                    "+00:00", "Z"
                ),
                "time": round(elapsed_ms, 3),
                "request": request_data,
                "response": response_data,
                "cache": {},
                "timings": {
                    "blocked": -1,
                    "dns": -1,
                    "connect": -1,
                    "send": 0,
                    "wait": round(elapsed_ms, 3),
                    "receive": 0,
                    "ssl": -1,
                },
            }
        )

    def write(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        har = {
            "log": {
                "version": "1.2",
                "creator": {
                    "name": "jiaoda-life-ilife798-capture",
                    "version": "1.0",
                },
                "pages": [
                    {
                        "startedDateTime": now_iso(),
                        "id": "ilife798-capture",
                        "title": "ILife798 authorized test capture",
                        "pageTimings": {},
                    }
                ],
                "entries": self.entries,
            }
        }
        path.write_text(json.dumps(har, ensure_ascii=False, indent=2), encoding="utf-8")


class APIClient:
    def __init__(self) -> None:
        self.session = requests.Session()
        self.recorder = HarRecorder()
        self.token = ""

    def request(
        self,
        method: str,
        path: str,
        *,
        body: dict[str, Any] | None = None,
        authenticated: bool = False,
        timeout: int = 25,
    ) -> requests.Response:
        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "zh-Hans-CN;q=1",
            "Content-Type": "application/json",
            "ApplicationType": APP_TYPE_DEVICE,
            "VersionCode": OFFICIAL_VER,
        }
        if authenticated:
            if not self.token:
                raise RuntimeError("No access token")
            headers["Authorization"] = self.token

        started = dt.datetime.now(dt.timezone.utc)
        response = self.session.request(
            method,
            GATEWAY + path,
            headers=headers,
            data=None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8"),
            timeout=timeout,
        )
        self.recorder.record(response, started)
        return response

    def json_request(
        self,
        method: str,
        path: str,
        *,
        body: dict[str, Any] | None = None,
        authenticated: bool = False,
    ) -> dict[str, Any]:
        response = self.request(method, path, body=body, authenticated=authenticated)
        if response.status_code != 200:
            raise RuntimeError(f"HTTP {response.status_code}: {response.text[:300]}")
        try:
            payload = response.json()
        except ValueError as exc:
            raise RuntimeError("Service returned non-JSON data") from exc
        if not isinstance(payload, dict):
            raise RuntimeError("Service returned an unexpected response shape")
        return payload


def check_api_code(payload: dict[str, Any], operation: str) -> Any:
    try:
        code = int(payload.get("code"))
    except (TypeError, ValueError) as exc:
        raise RuntimeError(f"{operation}: response has no code") from exc
    if code == 0:
        return payload.get("data")
    message = str(payload.get("msg") or payload.get("message") or "").strip()
    raise RuntimeError(f"{operation} failed: code={code}, message={message or 'unknown'}")


def open_image(path: Path) -> None:
    try:
        if sys.platform.startswith("win"):
            os.startfile(path)  # type: ignore[attr-defined]
        elif sys.platform == "darwin":
            os.system(f'open "{path}"')
        else:
            os.system(f'xdg-open "{path}" >/dev/null 2>&1 &')
    except Exception:
        print(f"请手动打开验证码图片：{path}")


def prompt_nonempty(label: str) -> str:
    while True:
        value = input(label).strip()
        if value:
            return value


def ask_yes(label: str, default: bool = False) -> bool:
    suffix = " [Y/n] " if default else " [y/N] "
    value = input(label + suffix).strip().lower()
    if not value:
        return default
    return value in {"y", "yes", "是", "1"}


def print_safe_summary(payload: dict[str, Any], label: str) -> None:
    data = payload.get("data")
    print(f"{label}: code={payload.get('code')!r}, dataType={type(data).__name__}")


def collect_wallets(wallet_data: Any) -> list[dict[str, str]]:
    if not isinstance(wallet_data, dict):
        return []
    candidates: list[dict[str, Any]] = []
    if isinstance(wallet_data.get("aw"), dict):
        candidates.append(wallet_data["aw"])
    if isinstance(wallet_data.get("eps"), list):
        candidates.extend(item for item in wallet_data["eps"] if isinstance(item, dict))

    result: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for item in candidates:
        endpoint = item.get("ep")
        owner = item.get("owner")
        if not isinstance(endpoint, dict):
            continue
        endpoint_id = str(endpoint.get("id") or "").strip()
        owner_id = str(owner.get("id") or "").strip() if isinstance(owner, dict) else ""
        key = (endpoint_id, owner_id)
        if not endpoint_id or key in seen:
            continue
        seen.add(key)
        result.append(
            {
                "endpointId": endpoint_id,
                "ownerId": owner_id,
                "name": str(endpoint.get("name") or endpoint_id),
            }
        )
    return result


def collect_devices(device_data: Any) -> list[dict[str, str]]:
    if not isinstance(device_data, dict) or not isinstance(device_data.get("favos"), list):
        return []
    result = []
    for item in device_data["favos"]:
        if not isinstance(item, dict):
            continue
        device_id = str(item.get("id") or "").strip()
        if device_id:
            result.append(
                {
                    "id": device_id,
                    "name": str(item.get("name") or "未命名设备"),
                }
            )
    return result


def redact_url(url: str) -> str:
    parts = urlsplit(url)
    query = [
        (key, "***" if key.lower() in SENSITIVE_QUERY_KEYS else value)
        for key, value in parse_qsl(parts.query, keep_blank_values=True)
    ]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


def redact_json(value: Any) -> Any:
    if isinstance(value, list):
        return [redact_json(item) for item in value]
    if not isinstance(value, dict):
        return value
    redacted: dict[str, Any] = {}
    for key, item in value.items():
        if str(key).lower() in SENSITIVE_JSON_KEYS:
            redacted[key] = "***"
        else:
            redacted[key] = redact_json(item)
    return redacted


def redact_har(har: dict[str, Any]) -> dict[str, Any]:
    clone = json.loads(json.dumps(har))
    for entry in clone.get("log", {}).get("entries", []):
        request = entry.get("request", {})
        request["url"] = redact_url(request.get("url", ""))
        for header in request.get("headers", []):
            if header.get("name", "").lower() in SENSITIVE_HEADERS:
                header["value"] = "***"
        for cookie in request.get("cookies", []):
            cookie["value"] = "***"

        post_data = request.get("postData")
        if isinstance(post_data, dict):
            body_text = str(post_data.get("text", ""))
            if post_data.get("encoding") == "base64":
                try:
                    body_text = base64.b64decode(body_text).decode("utf-8")
                except Exception:
                    body_text = ""
            if "json" in str(post_data.get("mimeType", "")).lower():
                try:
                    post_data["text"] = json.dumps(
                        redact_json(json.loads(body_text)),
                        ensure_ascii=False,
                    )
                except json.JSONDecodeError:
                    post_data["text"] = "***"
            else:
                post_data["text"] = "***"
            post_data.pop("encoding", None)
            for param in post_data.get("params", []):
                if str(param.get("name", "")).lower() in SENSITIVE_JSON_KEYS:
                    param["value"] = "***"

        response = entry.get("response", {})
        for header in response.get("headers", []):
            if header.get("name", "").lower() in SENSITIVE_HEADERS:
                header["value"] = "***"
        for cookie in response.get("cookies", []):
            cookie["value"] = "***"

        content = response.get("content", {})
        if isinstance(content.get("text"), str) and "json" in str(content.get("mimeType", "")).lower():
            try:
                payload = json.loads(content["text"])
                content["text"] = json.dumps(redact_json(payload), ensure_ascii=False)
            except json.JSONDecodeError:
                pass
    return clone


def main() -> int:
    parser = argparse.ArgumentParser(description="Capture ILife798 API traffic into HAR")
    parser.add_argument(
        "--output",
        default=str(CAPTCHA_DIR / "ilife798-capture.har"),
        help="Raw HAR output path",
    )
    parser.add_argument(
        "--allow-side-effects",
        action="store_true",
        help="Enable explicit prompts for device start/stop and recharge order creation",
    )
    args = parser.parse_args()

    CAPTCHA_DIR.mkdir(parents=True, exist_ok=True)
    client = APIClient()

    phone = prompt_nonempty("手机号：")
    if not re.fullmatch(r"1\d{10}", phone):
        print("手机号格式不正确。")
        return 2

    alphabet = string.ascii_letters + string.digits
    captcha_key = "".join(secrets.choice(alphabet) for _ in range(10))
    captcha_url = f"{GATEWAY}/captcha/?s={requests.utils.quote(captcha_key)}&r={int(time.time() * 1000)}"
    captcha_path = CAPTCHA_DIR / "captcha.png"
    started = dt.datetime.now(dt.timezone.utc)
    captcha_response = client.session.get(captcha_url, timeout=20)
    client.recorder.record(captcha_response, started)
    if captcha_response.status_code != 200:
        print(f"验证码下载失败：HTTP {captcha_response.status_code}")
        return 2
    captcha_path.write_bytes(captcha_response.content)
    print(f"验证码图片：{captcha_path}")
    open_image(captcha_path)

    graph_code = prompt_nonempty("图形验证码：")
    sms_response = client.json_request(
        "POST",
        "/acc/login/code",
        body={"un": phone, "authCode": graph_code, "s": captcha_key},
    )
    check_api_code(sms_response, "发送短信")
    print("短信已发送。")

    sms_code = prompt_nonempty("短信验证码：")
    signature = login_signature(phone, sms_code)
    login_response = client.json_request(
        "POST",
        f"/acc/login?sign={signature}",
        body={"authCode": sms_code, "un": phone},
    )
    login_data = check_api_code(login_response, "登录")
    account = login_data.get("al") if isinstance(login_data, dict) else None
    if not isinstance(account, dict):
        account = login_data if isinstance(login_data, dict) else {}
    client.token = str(account.get("token") or "").strip()
    if not client.token:
        print("登录成功响应里没有 token。")
        return 2
    print("登录成功。")

    wallet_response = client.json_request(
        "GET", "/acc/wallet/owner", authenticated=True
    )
    wallet_data = check_api_code(wallet_response, "查询钱包")
    print_safe_summary(wallet_response, "钱包")

    device_response = client.json_request("GET", "/ui/app/master", authenticated=True)
    device_data = check_api_code(device_response, "查询设备")
    print_safe_summary(device_response, "设备")

    try:
        bill_response = client.json_request(
            "GET", "/bill/lst-owner?page=0&size=20", authenticated=True
        )
        check_api_code(bill_response, "查询消费记录")
        print_safe_summary(bill_response, "消费记录")
    except Exception as exc:
        print(f"消费记录未抓到：{exc}")

    wallets = collect_wallets(wallet_data)
    if wallets:
        wallet = wallets[0]
        product_path = (
            "/prd/lst?eid="
            + requests.utils.quote(wallet["endpointId"], safe="")
            + "&type=1&status=1&all=false&did=&page=0&size=100&hasCount=false"
        )
        try:
            product_response = client.json_request("GET", product_path, authenticated=True)
            check_api_code(product_response, "查询充值套餐")
            print_safe_summary(product_response, "充值套餐")
        except Exception as exc:
            print(f"充值套餐未抓到：{exc}")

    if args.allow_side_effects:
        devices = collect_devices(device_data)
        for index, device in enumerate(devices, start=1):
            print(f"{index}. {device['name']}  {device['id']}")
        if devices and ask_yes("是否抓取启动/停止接水请求？", False):
            selected = prompt_nonempty("输入设备序号或设备 ID：")
            if selected.isdigit() and 1 <= int(selected) <= len(devices):
                selected = devices[int(selected) - 1]["id"]
            print("即将启动真实设备，可能出水并扣费。")
            if input("输入 START 确认：").strip() == "START":
                start_response = client.json_request(
                    "GET",
                    "/dev/start?did="
                    + requests.utils.quote(selected, safe="")
                    + "&upgrade=true&ptype=91&rcp=false",
                    authenticated=True,
                )
                check_api_code(start_response, "启动设备")
                print("启动请求已记录。请在真实设备上确认状态。")
                input("按回车后发送停止请求……")
                stop_response = client.json_request(
                    "GET",
                    "/dev/end?did="
                    + requests.utils.quote(selected, safe="")
                    + "&rcp=false",
                    authenticated=True,
                )
                check_api_code(stop_response, "停止设备")
                print("停止请求已记录。")

        if wallets and ask_yes("是否创建真实充值订单？会产生订单但不会自动付款。", False):
            wallet = wallets[0]
            print(
                f"钱包：{wallet['name']} endpointId={wallet['endpointId']} "
                f"ownerId={wallet['ownerId']}"
            )
            product_id = prompt_nonempty("套餐 ID：")
            if input("输入 CREATE ORDER 确认：").strip() == "CREATE ORDER":
                order_body = {
                    "cata": 1,
                    "contact": {"id": wallet["ownerId"]},
                    "ep": {"id": wallet["endpointId"]},
                    "note": "钱包充值",
                    "owner": {"id": wallet["ownerId"]},
                    "prds": [{"id": product_id, "count": 1}],
                }
                order_response = client.json_request(
                    "POST", "/bill/save", body=order_body, authenticated=True
                )
                order_id = check_api_code(order_response, "创建充值订单")
                print(f"充值订单已创建，订单尾号：{str(order_id)[-6:]}")
                try:
                    prepay_response = client.json_request(
                        "GET",
                        "/trans/prepay/21?id="
                        + requests.utils.quote(str(order_id), safe=""),
                        authenticated=True,
                    )
                    check_api_code(prepay_response, "获取支付参数")
                    print("支付参数已记录到 HAR，未自动打开支付宝。")
                    bill_response = client.json_request(
                        "GET",
                        "/bill/view-full?id="
                        + requests.utils.quote(str(order_id), safe=""),
                        authenticated=True,
                    )
                    check_api_code(bill_response, "查询充值订单")
                    print("充值订单状态已记录到 HAR。")
                except Exception as exc:
                    print(f"订单已创建，但后续支付请求未完成：{exc}")

    raw_path = Path(args.output).resolve()
    client.recorder.write(raw_path)
    har_document = json.loads(raw_path.read_text(encoding="utf-8"))
    sanitized_path = raw_path.with_name(raw_path.stem + "-sanitized.har")
    sanitized_path.write_text(
        json.dumps(redact_har(har_document), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"原始 HAR：{raw_path}")
    print(f"脱敏 HAR：{sanitized_path}")
    print("原始 HAR 含登录凭据，请勿公开分享。")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\n已取消。")
        raise SystemExit(130)
    except Exception as error:
        print(f"\n抓取失败：{error}", file=sys.stderr)
        raise SystemExit(1)
