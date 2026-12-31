import { create } from 'zustand';
import { examplesFor } from '../data/scripts/examples';
import type { CellLayout } from '../types/workcell';

/** The user's instructions: the text being edited per cell, and the ones saved by name. */
export interface SavedScript {
  id: string;
  name: string;
  layoutId: string;
  text: string;
}

interface Stored {
  drafts: Record<string, { name: string; text: string }>;
  saved: SavedScript[];
}

const KEY = 'rdt.scripts';

function read(): Stored {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<Stored>) : {};
    return { drafts: v.drafts ?? {}, saved: Array.isArray(v.saved) ? v.saved : [] };
  } catch {
    return { drafts: {}, saved: [] };
  }
}

/** False when the browser refuses to store (private mode, storage full). */
function write(v: Stored): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}

interface ScriptStore extends Stored {
  edit: (
    layoutId: string,
    patch: Partial<{ name: string; text: string }>,
    layout: CellLayout,
  ) => void;
  /** Save under the draft's name, replacing one of the same name for this cell. */
  save: (layoutId: string, name: string, text: string) => boolean;
  remove: (id: string) => void;
}

export const useScriptStore = create<ScriptStore>()((set, get) => ({
  ...read(),
  edit: (layoutId, patch, layout) => {
    const drafts = {
      ...get().drafts,
      [layoutId]: { ...draftOf(get().drafts, layout), ...patch },
    };
    set({ drafts });
    write({ drafts, saved: get().saved });
  },
  save: (layoutId, name, text) => {
    const others = get().saved.filter((s) => !(s.layoutId === layoutId && s.name === name));
    const saved = [...others, { id: `${layoutId}:${name}`, name, layoutId, text }];
    set({ saved });
    return write({ drafts: get().drafts, saved });
  },
  remove: (id) => {
    const saved = get().saved.filter((s) => s.id !== id);
    set({ saved });
    write({ drafts: get().drafts, saved });
  },
}));

/** What the editor shows for a cell: the user's draft, or the first example. */
export function draftOf(drafts: Stored['drafts'], layout: CellLayout) {
  const d = drafts[layout.id];
  if (d) return d;
  const first = examplesFor(layout)[0];
  return { name: 'My instructions', text: first.text };
}
