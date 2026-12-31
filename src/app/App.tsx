import { BottomPanel } from '../features/event-log/BottomPanel';
import { BottomNav, CollapsePage, SideMenu } from '../features/mobile-nav/MobileNav';
import { EngineeringMonitor } from '../features/engineering-monitor/EngineeringMonitor';
import { ControlPanel } from '../features/robot-control/ControlPanel';
import { StatusBar } from '../features/status-bar/StatusBar';
import { Viewport } from '../features/viewport/Viewport';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';

/**
 * Engineering workstation: status bar, controls, 3D viewport, monitor and scenario/log panel.
 * On phones a bottom navigation bar picks the page and its More button opens the side menu.
 */
export function App() {
  const panels = useUiStore((s) => s.panels);
  // Phone layout (CSS, max-width 700px) shows one page at a time under the 3D view.
  const mobilePage = useUiStore((s) => s.mobilePage);
  const multi = useRobotStore((s) => s.layout.job !== 'pick-place');
  // Graphs, the two-robot step lists and the line panel need more height.
  const tallBottom = useUiStore(
    (s) => s.jobTab === 'graphs' || s.jobTab === 'script' || (multi && s.jobTab === 'pick-place'),
  );
  const scriptTab = useUiStore((s) => s.jobTab === 'script');
  const hidden = [
    !panels.left && 'hide-left',
    !panels.right && 'hide-right',
    !panels.bottom && 'hide-bottom',
    panels.bottom && tallBottom && 'tall-bottom',
    scriptTab && 'script-tab',
    `m-${mobilePage}`,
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
        <CollapsePage />
      </main>
      <BottomNav />
      <SideMenu />
    </div>
  );
}
