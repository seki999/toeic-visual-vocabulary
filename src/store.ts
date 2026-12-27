import { create } from "zustand";
import { persist } from "zustand/middleware";
import { fields, type Field } from "./types";
export interface Settings {
  mode: "both" | "text" | "image";
  font: number;
  ratio: number;
  visible: Field[];
  overlay: Field[];
  imageIpa: boolean;
  imagePosition: boolean;
  overlayPosition: "top" | "center" | "bottom";
  overlayColor: string;
  overlaySize: number;
  overlayBackground: number;
  reveal: boolean;
  order: Field[];
  enRate: number;
  zhRate: number;
  pitch: number;
  volume: number;
  enVoice: string;
  zhVoice: string;
  accent: "en-US" | "en-GB";
  repeat: number;
  fieldRepeat: number;
  gap: number;
  itemGap: number;
  loop: boolean;
  allLists: boolean;
  currentOnly: boolean;
  continuousLists: boolean;
  startList: string;
  endList: string;
  autoScroll: boolean;
  scrollPosition: ScrollLogicalPosition;
  pauseFollow: boolean;
  wake: boolean;
  compress: boolean;
  quality: number;
}
export const defaults: Settings = {
  mode: "both",
  font: 18,
  ratio: 55,
  visible: [
    "word",
    "meaning",
    "collocation.en",
    "collocation.zh",
    "example.en",
    "example.zh",
  ],
  overlay: [...fields],
  imageIpa: true,
  imagePosition: true,
  overlayPosition: "bottom",
  overlayColor: "#ff4d4f",
  overlaySize: 24,
  overlayBackground: 0.65,
  reveal: false,
  order: [...fields],
  enRate: 0.8,
  zhRate: 1.2,
  pitch: 1,
  volume: 1,
  enVoice: "",
  zhVoice: "",
  accent: "en-US",
  repeat: 1,
  fieldRepeat: 1,
  gap: 300,
  itemGap: 500,
  loop: true,
  allLists: true,
  currentOnly: false,
  continuousLists: false,
  startList: "list01",
  endList: "list03",
  autoScroll: true,
  scrollPosition: "center",
  pauseFollow: true,
  wake: true,
  compress: true,
  quality: 0.82,
};
export const useStore = create<{
  listId: string;
  positions: Record<string, number>;
  settings: Settings;
  setList: (id: string) => void;
  setPosition: (id: string, n: number) => void;
  set: (s: Partial<Settings>) => void;
}>()(
  persist(
    (set) => ({
      listId: "list01",
      positions: {},
      settings: defaults,
      setList: (listId) => set({ listId }),
      setPosition: (id, n) =>
        set((s) => ({ positions: { ...s.positions, [id]: n } })),
      set: (settings) =>
        set((s) => ({ settings: { ...s.settings, ...settings } })),
    }),
    {
      name: "toeic-settings-v1",
      version: 7,
      // Upgrade the former default without replacing a custom reading order.
      migrate: (persisted, version) => {
        const state = persisted as { settings?: Partial<Settings> };
        const previous = state.settings ?? {};
        const oldDefault = previous.order?.join(",") === "word,example.en";
        return {
          ...state,
          settings: {
            ...defaults,
            ...previous,
            ...(previous.continuousLists ? { allLists: false } : {}),
            ...(version < 3 ? { enRate: 0.8, zhRate: 1.2, wake: true } : {}),
            ...(!previous.order || oldDefault ? { order: [...fields] } : {}),
            ...(!previous.overlay || previous.overlay.join(",") === "word"
              ? { overlay: [...fields], imageIpa: true }
              : {}),
            ...(!previous.overlayColor ||
            previous.overlayColor.toLowerCase() === "#ffffff"
              ? { overlayColor: defaults.overlayColor }
              : {}),
          },
        };
      },
    },
  ),
);
