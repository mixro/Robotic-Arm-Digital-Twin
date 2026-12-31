import type { CellLayout } from '../../types/workcell';
import { oneToThree } from './arms-1-3';
import { fourToSix } from './arms-4-6';

/** Every activity cell, in menu order. */
export const ACTIVITIES: CellLayout[] = [...oneToThree, ...fourToSix];
