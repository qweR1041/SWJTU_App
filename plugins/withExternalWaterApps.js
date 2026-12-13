const { withAndroidManifest } = require('@expo/config-plugins');

const externalAppPackages = [
  'com.cloudora.android',
  'com.klcxkj.zqxy',
  'com.midea.vm.washer',
  'com.tencent.mm',
  'com.eg.android.AlipayGphone',
];

const externalUrlSchemes = ['alipays', 'alipay', 'weixin'];

module.exports = function withExternalWaterApps(config) {
  return withAndroidManifest(config, (configWithManifest) => {
    const manifest = configWithManifest.modResults.manifest;
    const queries = manifest.queries ?? [];
    const primaryQuery = queries[0] ?? {};
    const packageQueries = primaryQuery.package ?? [];
    const intentQueries = primaryQuery.intent ?? [];

    const existingPackages = new Set(
      packageQueries.map((entry) => entry?.$?.['android:name']).filter(Boolean),
    );

    for (const packageName of externalAppPackages) {
      if (!existingPackages.has(packageName)) {
        packageQueries.push({
          $: {
            'android:name': packageName,
          },
        });
      }
    }

    const existingSchemes = new Set(
      intentQueries
        .flatMap((entry) => entry?.data ?? [])
        .map((dataEntry) => dataEntry?.$?.['android:scheme'])
        .filter(Boolean),
    );

    for (const scheme of externalUrlSchemes) {
      if (!existingSchemes.has(scheme)) {
        intentQueries.push({
          action: [
            {
              $: {
                'android:name': 'android.intent.action.VIEW',
              },
            },
          ],
          data: [
            {
              $: {
                'android:scheme': scheme,
              },
            },
          ],
        });
      }
    }

    manifest.queries = [
      {
        ...primaryQuery,
        package: packageQueries,
        intent: intentQueries,
      },
      ...queries.slice(1),
    ];

    return configWithManifest;
  });
};
