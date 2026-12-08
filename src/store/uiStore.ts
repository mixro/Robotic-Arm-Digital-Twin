import { create } from 'zustand';
import type { PartId } from '../types/robot';

export type CameraPreset = 'iso' | 'front' | 'side' | 'top';
export type JobTab = 'program' | 'pick-place';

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
  camera: { preset: CameraPreset; nonce: number };
  toast: Toast | null;
  jobTab: JobTab;
  setJobTab: (tab: JobTab) => void;
  selectPart: (part: PartId | null, joint?: number | null) => void;
  selectJoint: (joint: number) => void;
  toggleTrace: () => void;
  toggleFrames: () => void;
  togglePath: () => void;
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
  camera: { preset: 'iso', nonce: 0 },
  toast: null,
  jobTab: 'pick-place',
  setJobTab: (jobTab) => set({ jobTab }),
  selectPart: (part, joint) =>
    set((s) => ({
      selectedPart: part,
      selectedJoint: joint === undefined ? s.selectedJoint : joint,
    })),
  selectJoint: (joint) => set({ selectedJoint: joint }),
  toggleTrace: () => set((s) => ({ showTrace: !s.showTrace })),
  toggleFrames: () => set((s) => ({ showFrames: !s.showFrames })),
  togglePath: () => set((s) => ({ showPath: !s.showPath })),
  setCamera: (preset) => set((s) => ({ camera: { preset, nonce: s.camera.nonce + 1 } })),
  showToast: (message, kind = 'error') => set({ toast: { id: ++toastId, message, kind } }),
}));
