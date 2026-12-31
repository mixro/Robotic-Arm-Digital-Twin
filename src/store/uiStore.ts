import { create } from 'zustand';
import type { PartId } from '../types/robot';

export type CameraPreset = 'iso' | 'front' | 'side' | 'top';
export type JobTab = 'script' | 'program' | 'pick-place' | 'graphs' | 'faults';
export type PanelId = 'left' | 'right' | 'bottom';
export type PanelVisibility = Record<PanelId, boolean>;
/** Phone layout: which section fills the screen under the 3D view (chosen from the bottom bar). */
export type MobilePage = 'view' | 'controls' | 'monitor' | 'jobs' | 'log';

const PANELS_KEY = 'rdt.panels';
const ALL_SHOWN: PanelVisibility = { left: true, right: true, bottom: true };

function loadPanels(): PanelVisibility {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(PANELS_KEY);
    return raw ? { ...ALL_SHOWN, ...(JSON.parse(raw) as Partial<PanelVisibility>) } : ALL_SHOWN;
  } catch {
    return ALL_SHOWN;
  }
}

function savePanels(panels: PanelVisibility): PanelVisibility {
  try {
    localStorage.setItem(PANELS_KEY, JSON.stringify(panels));
  } catch {
    // Storage unavailable (private mode): the layout just is not remembered.
  }
  return panels;
}

export interface Toast {
  id: number;
  message: string;
  kind: 'error' | 'ok';
}

interface UiStore {
  selectedPart: PartId | null;
  selectedJoint: number | null;
  showTrace: boolean;
  showFrames: boolean;
  showPath: boolean;
  showWorkspace: boolean;
  camera: { preset: CameraPreset; nonce: number };
  toast: Toast | null;
  jobTab: JobTab;
  setJobTab: (tab: JobTab) => void;
  /** Which side/bottom panels are shown; hiding them gives the 3D view more room. */
  panels: PanelVisibility;
  togglePanel: (panel: PanelId) => void;
  /** Hide every panel, or show them all again if any is hidden. */
  toggleFocus: () => void;
  /** Phone layout only: the section picked in the bottom navigation bar. */
  mobilePage: MobilePage;
  setMobilePage: (page: MobilePage) => void;
  /** Phone layout only: the slide-in side menu opened by the bottom bar's More button. */
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  selectPart: (part: PartId | null, joint?: number | null) => void;
  selectJoint: (joint: number) => void;
  toggleTrace: () => void;
  toggleFrames: () => void;
  togglePath: () => void;
  toggleWorkspace: () => void;
  setCamera: (preset: CameraPreset) => void;
  showToast: (message: string, kind?: Toast['kind']) => void;
}

let toastId = 0;

export const useUiStore = create<UiStore>()((set) => ({
  selectedPart: null,
  selectedJoint: null,
  showTrace: true,
  showFrames: false,
  showPath: true,
  showWorkspace: false,
  camera: { preset: 'iso', nonce: 0 },
  toast: null,
  jobTab: 'pick-place',
  setJobTab: (jobTab) => set({ jobTab }),
  panels: loadPanels(),
  togglePanel: (panel) =>
    set((s) => ({ panels: savePanels({ ...s.panels, [panel]: !s.panels[panel] }) })),
  toggleFocus: () =>
    set((s) => {
      const anyHidden = !s.panels.left || !s.panels.right || !s.panels.bottom;
      return {
        panels: savePanels(anyHidden ? ALL_SHOWN : { left: false, right: false, bottom: false }),
      };
    }),
  mobilePage: 'view',
  setMobilePage: (mobilePage) => set({ mobilePage }),
  menuOpen: false,
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  selectPart: (part, joint) =>
    set((s) => ({
      selectedPart: part,
      selectedJoint: joint === undefined ? s.selectedJoint : joint,
    })),
  selectJoint: (joint) => set({ selectedJoint: joint }),
  toggleTrace: () => set((s) => ({ showTrace: !s.showTrace })),
  toggleFrames: () => set((s) => ({ showFrames: !s.showFrames })),
  togglePath: () => set((s) => ({ showPath: !s.showPath })),
  toggleWorkspace: () => set((s) => ({ showWorkspace: !s.showWorkspace })),
  setCamera: (preset) => set((s) => ({ camera: { preset, nonce: s.camera.nonce + 1 } })),
  showToast: (message, kind = 'error') => set({ toast: { id: ++toastId, message, kind } }),
}));
