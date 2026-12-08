import { BottomPanel } from '../features/event-log/BottomPanel';
import { EngineeringMonitor } from '../features/engineering-monitor/EngineeringMonitor';
import { ControlPanel } from '../features/robot-control/ControlPanel';
import { StatusBar } from '../features/status-bar/StatusBar';
import { Viewport } from '../features/viewport/Viewport';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';

/** Engineering workstation: status bar, controls, 3D viewport, monitor and scenario/log panel. */
export function App() {
  const panels = useUiStore((s) => s.panels);
  const multi = useRobotStore((s) => s.layout.job !== 'pick-place');
  // Graphs, the two-robot step lists and the line panel need more height.
  const tallBottom = useUiStore(
    (s) => s.jobTab === 'graphs' || (multi && s.jobTab === 'pick-place'),
  );
  const hidden = [
    !panels.left && 'hide-left',
    !panels.right && 'hide-right',
    !panels.bottom && 'hide-bottom',
    panels.bottom && tallBottom && 'tall-bottom',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className="app">
      <StatusBar />
      <main className={hidden}>
        <ControlPanel />
        <Viewport />
        <EngineeringMonitor />
        <BottomPanel />
      </main>
    </div>
  );
}
