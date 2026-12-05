const { withAndroidManifest } = require('@expo/config-plugins');

const externalAppPackages = [
  'com.cloudora.android',
  'com.klcxkj.zqxy',
  'com.midea.vm.washer',
  'com.tencent.mm',
  'com.eg.android.AlipayGphone',
];

module.exports = function withExternalWaterApps(config) {
  return withAndroidManifest(config, (configWithManifest) => {
    const manifest = configWithManifest.modResults.manifest;
    const queries = manifest.queries ?? [];
    const packageQueries = queries[0]?.package ?? [];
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

    manifest.queries = [
      {
        ...(queries[0] ?? {}),
        package: packageQueries,
      },
      ...queries.slice(1),
    ];

    return configWithManifest;
  });
};
