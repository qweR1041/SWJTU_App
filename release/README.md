# Release Artifacts

APK and AAB files are intentionally excluded from Git. Upload them as assets on
the corresponding GitHub Release.

## Build

On Windows, double-click `一键编译APK.bat`. The script:

1. synchronizes source files to a short build path;
2. installs locked dependencies;
3. applies the local release signing configuration;
4. runs TypeScript checks and builds the Android release;
5. writes the APK and `SHA256SUMS.txt` here.

## Publish

1. Build from the final source revision.
2. Verify the APK with `apksigner verify --print-certs`.
3. Create a GitHub Release with a tag such as `v1.0.0`.
4. Attach the timestamped APK and `SHA256SUMS.txt`.

Never upload a keystore, `keystore.properties`, captured HAR file, or build log.
