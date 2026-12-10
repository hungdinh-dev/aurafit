import Constants from 'expo-constants';
import { Platform } from 'react-native';

export type ClientPlatform = 'ios' | 'android' | 'web';

export type AppInfo = {
  /** `expo.version` from app.json, e.g. "0.1.0". */
  version: string;
  /** Native build number when the config has one (iOS `buildNumber`), else `null`. */
  build: string | null;
  platform: ClientPlatform;
};

/** Version / build / platform shown on the Help screen and sent with feedback (no device ids). */
export function appInfo(): AppInfo {
  const config = Constants.expoConfig;
  const platform: ClientPlatform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
  const build = platform === 'ios' ? config?.ios?.buildNumber : platform === 'android' ? config?.android?.versionCode : null;
  return {
    version: config?.version ?? '0.0.0',
    build: build == null ? null : String(build),
    platform,
  };
}
