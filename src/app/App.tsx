import { lazy, Suspense } from 'react';
import { BottomPanel } from '../features/event-log/BottomPanel';
import { BottomNav, CollapsePage, SideMenu } from '../features/mobile-nav/MobileNav';
import { EngineeringMonitor } from '../features/engineering-monitor/EngineeringMonitor';
import { ControlPanel } from '../features/robot-control/ControlPanel';
import { StatusBar } from '../features/status-bar/StatusBar';
import { Viewport } from '../features/viewport/Viewport';
import { SideNav } from '../features/navigation/SideNav';
import { useHashRoute } from '../features/navigation/items';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';

const LearnPage = lazy(() =>
  import('../features/learn/LearnPage').then((m) => ({ default: m.LearnPage })),
);

const ExplorerPage = lazy(() =>
  import('../features/explorer/ExplorerPage').then((m) => ({ default: m.ExplorerPage })),
);

const LabPage = lazy(() => import('../features/lab/LabPage').then((m) => ({ default: m.LabPage })));

/** The workstation, or one of the learning pages, with the menus around it. */
export function App() {
  useHashRoute();
  const view = useUiStore((s) => s.view);
  return (
    <div className="app">
      <StatusBar />
      <div className="shell">
        <SideNav />
        <Suspense fallback={<main className="page">Loading…</main>}>
          {view === 'station' && <Workstation />}
          {view === 'learn' && <LearnPage />}
          {view === 'explorer' && <ExplorerPage />}
          {view === 'lab' && <LabPage />}
        </Suspense>
      </div>
      <BottomNav />
      <SideMenu />
    </div>
  );
}

/**
 * Engineering workstation: status bar, controls, 3D viewport, monitor and scenario/log panel.
 * On phones a bottom navigation bar picks the page and its More button opens the side menu.
 */
function Workstation() {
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
    <main className={`station ${hidden}`}>
      <ControlPanel />
      <Viewport />
      <EngineeringMonitor />
      <BottomPanel />
      <CollapsePage />
    </main>
  );
}
