module.exports = function (api) {
  // Babel caches this config per platform (api.caller replaces api.cache(true)).
  const isWeb = api.caller((caller) => caller?.platform === 'web');
  return {
    presets: [
      // Web: the worklets plugin comes from `plugins` below, so the preset must not add it too.
      ['babel-preset-expo', { jsxImportSource: 'nativewind', web: { worklets: false, reanimated: false } }],
      'nativewind/babel',
    ],
    // Bundle size (web): `omitNativeOnlyData` drops the worklet source strings that only native
    // Reanimated / Gesture Handler need (~270 KB minified in the web startup JS). Native keeps the
    // plugin babel-preset-expo adds with its default options.
    plugins: isWeb ? [['react-native-worklets/plugin', { omitNativeOnlyData: true }]] : [],
  };
};
