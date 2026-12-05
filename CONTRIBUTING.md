# Contributing

The repository is source-available under a custom no-redistribution license. It
is not an OSI-approved open-source project. Contributions are accepted under the
terms in `LICENSE`.

## Development

Requirements:

- Node.js 20 or newer;
- pnpm 11;
- Android Studio or an Android SDK for native builds.

```powershell
pnpm install
pnpm typecheck
pnpm start
```

Bluetooth controls and `expo-camera` require a native development build. They
cannot be fully tested in Expo Go.

## Pull requests

- Keep credentials, captured traffic and personal information out of commits.
- Run `pnpm typecheck` before opening a pull request.
- Describe any real-device water, camera or Bluetooth test that was performed.
- Do not include generated APK, HAR, keystore or log files.

## Unofficial integrations

Changes to school or third-party service protocols should include evidence of
authorization, redacted fixtures and a clear description of side effects such as
real charges or valve control.
