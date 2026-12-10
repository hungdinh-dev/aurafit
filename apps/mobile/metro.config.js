// Expo SDK 52+ configures Metro for npm-workspace monorepos automatically
// (watchFolders + nodeModulesPaths), so @aurafit/* packages resolve from source.
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// Bundle size: zod's `z.locales` namespace pulls in ~60 locale packs (~290 KB minified, part of
// the web startup JS). The app never uses it; English, the default, is imported by zod itself
// (v4/classic/schemas.js -> ../locales/en.js), not through this index. So zod's own re-exports of
// the index resolve to an empty module. A direct `import … from 'zod/locales'` is left alone.
const ZOD_V4_DIR = /[\\/]node_modules[\\/]zod[\\/]v4[\\/]/;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '../locales/index.js' && ZOD_V4_DIR.test(context.originModulePath)) {
    return { type: 'empty' };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './global.css' });
