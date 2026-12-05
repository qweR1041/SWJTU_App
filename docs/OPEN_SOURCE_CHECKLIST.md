# Source-Release Checklist

## Before creating the public repository

- Confirm the project name, university branding and campus-service wording are
  allowed for public distribution.
- The project uses `LICENSE` 1.0: source-available for personal noncommercial
  study, with redistribution and commercial use prohibited. It is not an
  OSI-approved open-source license.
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

## License status

The repository uses a custom source-available license that prohibits
redistribution and charging. Describe the repository as “source-available”, not
as OSI-approved open source. Third-party dependencies retain their own licenses.
