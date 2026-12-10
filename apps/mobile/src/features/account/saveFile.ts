import { File, Paths } from 'expo-file-system';
import { Share } from 'react-native';

export type SaveResult = 'shared' | 'downloaded' | 'dismissed';

/**
 * iOS: writes the JSON file to the cache folder and opens the share sheet (Save to Files, AirDrop,
 * Mail…). Web: saveFile.web.ts (browser download).
 * expo-file-system ships with `expo` itself (its native module is in every build).
 */
export async function saveJsonFile(name: string, contents: string): Promise<SaveResult> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(contents);
  const result = await Share.share({ url: file.uri, title: name }, { subject: name });
  return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
}
