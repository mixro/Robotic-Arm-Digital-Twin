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
  const handover = useRobotStore((s) => s.layout.job === 'handover');
  // Graphs and the two-robot step lists need more height than the single job tables.
  const tallBottom = useUiStore(
    (s) => s.jobTab === 'graphs' || (handover && s.jobTab === 'pick-place'),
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
