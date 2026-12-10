import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { create } from 'zustand';

import {
  defaultAnswers,
  removeDraftItem,
  replaceDraftItem,
  type DraftItem,
  type MealDraft,
  type MealSlot,
} from './analysis';

/**
 * Hand-off between the add-food sheet, the confirm / describe screens and the item editor (objects
 * are too big for route params). `pendingPhoto` = picked but not analysed yet; `draft` = analysed /
 * built draft; `answers` = clarifying answers (on device, NUT-03) – shared so the item editor (62)
 * starts from the numbers the confirm screen shows.
 */
type DraftStore = {
  pendingPhoto: { uri: string; slot: MealSlot } | null;
  draft: MealDraft | null;
  answers: Record<string, string>;
  setPendingPhoto: (p: { uri: string; slot: MealSlot } | null) => void;
  /** A new analysis: answers reset to the AI defaults. */
  setDraft: (d: MealDraft | null) => void;
  setAnswer: (questionId: string, optionId: string) => void;
  /** Item editor result for item `index` (its questions are dropped). */
  updateItem: (index: number, item: DraftItem) => void;
  removeItem: (index: number) => void;
  clear: () => void;
};

export const useMealDraft = create<DraftStore>((set, get) => ({
  pendingPhoto: null,
  draft: null,
  answers: {},
  setPendingPhoto: (pendingPhoto) => set({ pendingPhoto, draft: null, answers: {} }),
  setDraft: (draft) => set({ draft, answers: draft ? defaultAnswers(draft.questions) : {} }),
  setAnswer: (questionId, optionId) => set({ answers: { ...get().answers, [questionId]: optionId } }),
  updateItem: (index, item) => {
    const { draft, answers } = get();
    if (draft) set(replaceDraftItem(draft, answers, index, item));
  },
  removeItem: (index) => {
    const { draft, answers } = get();
    if (draft) set(removeDraftItem(draft, answers, index));
  },
  clear: () => set({ pendingPhoto: null, draft: null, answers: {} }),
}));

/** Longest edge sent to the AI (analyze-meal expects ~1024 px, ≤ 4 MB). */
export const PHOTO_MAX_EDGE = 1024;

export type PhotoPickResult = { uri: string } | { error: 'permission' } | null;

const isWeb = Platform.OS === 'web';

/**
 * Opens the camera or the photo library. `null` = cancelled.
 *
 * Web: both open a hidden `<input type="file">` (blob: URI result). There is no permission step
 * there, and the input must be clicked inside the user's tap (mobile Safari ignores it after an
 * await), so the permission round-trip is skipped. `capture="environment"` opens the rear camera
 * on iPhone; desktop browsers show a file picker.
 */
export async function pickMealPhoto(from: 'camera' | 'library'): Promise<PhotoPickResult> {
  if (from === 'camera' && !isWeb) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { error: 'permission' };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  if (isWeb) options.cameraType = ImagePicker.CameraType.back;
  const result =
    from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri } : null;
}

/** Resizes so the longest edge is ≤ 1024 px and re-encodes as JPEG (~0.7). */
export async function compressMealPhoto(uri: string): Promise<string> {
  if (isWeb) return compressMealPhotoWeb(uri);
  const ctx = ImageManipulator.ImageManipulator.manipulate(uri);
  const probe = await ctx.renderAsync();
  const landscape = probe.width >= probe.height;
  const longest = Math.max(probe.width, probe.height);
  if (longest > PHOTO_MAX_EDGE) {
    ctx.resize(landscape ? { width: PHOTO_MAX_EDGE } : { height: PHOTO_MAX_EDGE });
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
  return saved.uri;
}

/**
 * Web: decode straight into a ≤ 1024 px canvas (the browser downsamples and applies EXIF
 * orientation). Loading a full 24–48 MP iPhone photo first would exceed mobile Safari's canvas
 * size limit and the JS resampler is slow. Returns a blob: URI of the JPEG; canvases are freed.
 */
async function compressMealPhotoWeb(uri: string): Promise<string> {
  const ctx = ImageManipulator.ImageManipulator.manipulate(uri, {
    maxWidth: PHOTO_MAX_EDGE,
    maxHeight: PHOTO_MAX_EDGE,
  });
  try {
    const image = await ctx.renderAsync();
    try {
      const saved = await image.saveAsync({ compress: 0.7, format: ImageManipulator.SaveFormat.JPEG });
      return saved.uri;
    } finally {
      image.release();
    }
  } finally {
    ctx.release();
  }
}
