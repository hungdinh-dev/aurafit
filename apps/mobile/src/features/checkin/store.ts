import { create } from 'zustand';

type CheckinSheetStore = { open: boolean; show: () => void; hide: () => void };

/** The morning check-in sheet is mounted once, over the tabs; Today and the Plan tab open it from here. */
export const useCheckinSheet = create<CheckinSheetStore>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));

export const openCheckin = () => useCheckinSheet.getState().show();
