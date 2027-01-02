import { create } from 'zustand';
import type { PartId } from '../types/robot';

export type CameraPreset = 'iso' | 'front' | 'side' | 'top';
export type JobTab = 'script' | 'program' | 'pick-place' | 'graphs' | 'faults';
export type PanelId = 'left' | 'right' | 'bottom';
export type PanelVisibility = Record<PanelId, boolean>;
/** Phone layout: which section fills the screen under the 3D view (chosen from the bottom bar). */
export type MobilePage = 'view' | 'controls' | 'monitor' | 'jobs' | 'log';

/** Top-level page. The station is the workstation with the 3D cell and its panels. */
export type AppView = 'station' | 'learn' | 'explorer' | 'lab';
const VIEWS: AppView[] = ['station', 'learn', 'explorer', 'lab'];

/** "#learn" or "#learn/safety": a page and an optional place on it. */
function parseHash(): { view: AppView; section: string | null } {
  const raw = typeof location === 'undefined' ? '' : location.hash.slice(1);
  const [view, section] = raw.split('/');
  return VIEWS.includes(view as AppView)
    ? { view: view as AppView, section: section || null }
    : { view: 'station', section: null };
}

const NAV_KEY = 'rdt.nav';
function loadNavOpen(): boolean {
  try {
    const raw = localStorage.getItem(NAV_KEY);
    return raw ? raw === 'open' : window.innerWidth >= 1400;
  } catch {
    return true;
  }
}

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
  view: AppView;
  /** Chapter, department or experiment open on that page (the part after "/" in the address). */
  section: string | null;
  setView: (view: AppView, section?: string | null) => void;
  /** Follow the address bar (back button, shared link). */
  readHash: () => void;
  /** Desktop side menu: wide with names, or a strip of icons. */
  navOpen: boolean;
  toggleNav: () => void;
  selectedPart: PartId | null;
  selectedJoint: number | null;
  showTrace: boolean;
  showFrames: boolean;
  showPath: boolean;
  showWorkspace: boolean;
  /** See-through housings, so the motors and gears inside the arm show. */
  xray: boolean;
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
  toggleXray: () => void;
  setCamera: (preset: CameraPreset) => void;
  showToast: (message: string, kind?: Toast['kind']) => void;
}

let toastId = 0;

export const useUiStore = create<UiStore>()((set, get) => ({
  ...parseHash(),
  setView: (view, section = null) => {
    if (view === get().view && section === get().section) return;
    set({ view, section });
    const hash = view === 'station' ? '' : `#${view}${section ? `/${section}` : ''}`;
    if (location.hash !== hash)
      history.pushState(null, '', hash || location.pathname + location.search);
  },
  readHash: () => set(parseHash()),
  navOpen: loadNavOpen(),
  toggleNav: () =>
    set((s) => {
      try {
        localStorage.setItem(NAV_KEY, s.navOpen ? 'mini' : 'open');
      } catch {
        // Not remembered without storage.
      }
      return { navOpen: !s.navOpen };
    }),
  selectedPart: null,
  selectedJoint: null,
  showTrace: true,
  showFrames: false,
  showPath: true,
  showWorkspace: false,
  xray: false,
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
  toggleXray: () => set((s) => ({ xray: !s.xray })),
  setCamera: (preset) => set((s) => ({ camera: { preset, nonce: s.camera.nonce + 1 } })),
  showToast: (message, kind = 'error') => set({ toast: { id: ++toastId, message, kind } }),
}));
