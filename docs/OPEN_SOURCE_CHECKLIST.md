# Open-Source Release Checklist

## Before creating the public repository

- Confirm the project name, university branding and campus-service wording are
  allowed for public distribution.
- Choose and add a software license. An OSI open-source license permits
  redistribution and commercial use, which conflicts with the in-app request
  prohibiting redistribution or charging.
- Confirm the final APK was built from the latest committed source revision.
- Run `pnpm typecheck`.
- Verify the APK signature and retain a secure offline keystore backup.

## Data audit

- Do not commit `zhuabao/`, HAR files, `.build-logs/`, keystores or
  `keystore.properties`.
- Search screenshots for names, phone numbers, student IDs, addresses, live QR
  codes and tokens.
- Treat captured API salts and unofficial protocol constants as public once
  source is published.
- Ensure test fixtures use synthetic phone numbers only.

## GitHub Release

- Build with `一键编译APK.bat`.
- Attach the timestamped APK and `release/SHA256SUMS.txt`.
- Publish release notes covering supported Android versions, required
  permissions and known service-provider limitations.
- Do not attach source archives containing local configuration or captured data.

## License decision

The app currently states that redistribution and charging are prohibited. That
is not compatible with a standard open-source license. Choose one direction
before publishing:

1. True open source, for example MIT or Apache-2.0, while treating the in-app
   wording as a request rather than a license restriction.
2. Source-available with explicit restrictions, which must not be described as
   OSI-approved open source.
