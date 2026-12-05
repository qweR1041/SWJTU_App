# Security Policy

## Sensitive data

This project stores session credentials on the user's device through
`expo-secure-store` or a platform WebView. It does not operate an application
backend for those credentials.

Never commit or publish:

- Android keystores or `keystore.properties`;
- HAR files, cookies, authorization headers, SMS codes or tokens;
- screenshots containing a campus-card QR code or other live credentials;
- locally generated build logs.

## Reporting a vulnerability

Please do not disclose a working credential or exploitable issue in a public
issue. Send a private report to:

`3261688230@qq.com`

Include the affected version, reproduction steps and a redacted log. Do not send
passwords or active session tokens.

## Scope and limitations

This is an unofficial client. Course, card and water-service integrations depend
on interfaces that may change without notice. Users are responsible for using
only accounts and devices they are authorized to access.
