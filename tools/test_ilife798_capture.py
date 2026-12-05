import base64
import json
import unittest

import ilife798_capture as capture


class ILife798CaptureTests(unittest.TestCase):
    def test_login_signature_matches_known_protocol_value(self):
        self.assertEqual(
            capture.login_signature("13800138000", "123456"),
            "c680c9431948f79c8a3253a100b03944",
        )

    def test_redaction_keeps_structure_and_removes_credentials(self):
        body = json.dumps(
            {"authCode": "123456", "un": "13800138000"}
        ).encode("utf-8")
        har = {
            "log": {
                "entries": [
                    {
                        "request": {
                            "url": "https://i.ilife798.com/api/v1/acc/login?sign=abc",
                            "headers": [
                                {"name": "Authorization", "value": "secret-token"}
                            ],
                            "cookies": [{"name": "session", "value": "secret-cookie"}],
                            "postData": {
                                "mimeType": "application/json",
                                "encoding": "base64",
                                "text": base64.b64encode(body).decode("ascii"),
                            },
                        },
                        "response": {
                            "headers": [
                                {"name": "Set-Cookie", "value": "session=secret-cookie"}
                            ],
                            "cookies": [{"name": "session", "value": "secret-cookie"}],
                            "content": {
                                "mimeType": "application/json",
                                "text": json.dumps(
                                    {
                                        "code": 0,
                                        "data": {
                                            "token": "secret-token",
                                            "phone": "13800138000",
                                            "balance": 12.3,
                                        },
                                    }
                                ),
                            },
                        },
                    }
                ]
            }
        }

        redacted_har = capture.redact_har(har)
        redacted = json.dumps(redacted_har, ensure_ascii=False)
        self.assertNotIn("secret-token", redacted)
        self.assertNotIn("secret-cookie", redacted)
        self.assertNotIn("13800138000", redacted)
        self.assertNotIn("123456", redacted)
        response_payload = json.loads(
            redacted_har["log"]["entries"][0]["response"]["content"]["text"]
        )
        self.assertEqual(response_payload["data"]["balance"], 12.3)


if __name__ == "__main__":
    unittest.main()
