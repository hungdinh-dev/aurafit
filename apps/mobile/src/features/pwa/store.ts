import { create } from 'zustand';

/**
 * `available`: a new service worker (new deploy) is waiting – "Có bản cập nhật mới".
 * `required`: this page is an old deploy and a screen's code is gone – reload to continue.
 */
export type UpdateStatus = 'none' | 'available' | 'required';

type PwaState = {
  update: UpdateStatus;
  /** "Để sau" – hidden until the next update event. */
  dismissed: boolean;
  setUpdate: (update: UpdateStatus) => void;
  dismissUpdate: () => void;
};

/** Small UI state of the web app shell (update banner). Online state lives in TanStack's onlineManager. */
export const usePwaStore = create<PwaState>((set) => ({
  update: 'none',
  dismissed: false,
  // `required` is stronger than `available`: a waiting worker found later must not downgrade it.
  setUpdate: (update) =>
    set((s) => ({ update: s.update === 'required' && update === 'available' ? 'required' : update, dismissed: false })),
  dismissUpdate: () => set({ dismissed: true }),
}));
