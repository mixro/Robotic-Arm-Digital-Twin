import type { CellLayout } from '../../types/workcell';
import { oneToThree } from './arms-1-3';

/** Every activity cell, in menu order. */
export const ACTIVITIES: CellLayout[] = [...oneToThree];
