import { useCallback } from 'react';
import type { RobotCommand } from '../simulation/motion/types';
import { useRobotStore } from './robotStore';
import { useUiStore } from './uiStore';

/** Dispatch a command and surface a refusal to the operator. */
export function useCommand() {
  const dispatch = useRobotStore((s) => s.dispatch);
  const showToast = useUiStore((s) => s.showToast);
  return useCallback(
    (cmd: RobotCommand) => {
      const result = dispatch(cmd);
      if (!result.ok) showToast(result.reason);
      return result;
    },
    [dispatch, showToast],
  );
}
