import { BottomPanel } from '../features/event-log/BottomPanel';
import { EngineeringMonitor } from '../features/engineering-monitor/EngineeringMonitor';
import { ControlPanel } from '../features/robot-control/ControlPanel';
import { StatusBar } from '../features/status-bar/StatusBar';
import { Viewport } from '../features/viewport/Viewport';

/** Engineering workstation: status bar, controls, 3D viewport, monitor and scenario/log panel. */
export function App() {
  return (
    <div className="app">
      <StatusBar />
      <main>
        <ControlPanel />
        <Viewport />
        <EngineeringMonitor />
        <BottomPanel />
      </main>
    </div>
  );
}
