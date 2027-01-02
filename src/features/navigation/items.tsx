import { useEffect, type ComponentType } from 'react';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore, type AppView, type JobTab, type MobilePage } from '../../store/uiStore';
import {
  ExplorerIcon,
  FaultsIcon,
  GraphsIcon,
  JogIcon,
  LabIcon,
  LearnIcon,
  LogIcon,
  MonitorIcon,
  ProgramIcon,
  ScenarioIcon,
  ScriptIcon,
  ViewIcon,
} from './icons';

export interface NavItem {
  key: string;
  label: string;
  /** One line for the tooltip. */
  hint: string;
  view: AppView;
  /** Workstation items: the section to show (a page on phones, a panel on larger screens). */
  page?: MobilePage;
  /** For the job pages: which tab of the jobs panel to show. */
  tab?: JobTab;
  Icon: ComponentType;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** The side menu: every page of the platform, grouped by what the user wants to do. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'learn',
    label: 'Learn',
    items: [
      {
        key: 'learn',
        label: 'Learn',
        hint: 'How the system works and how to use this platform',
        view: 'learn',
        Icon: LearnIcon,
      },
      {
        key: 'explorer',
        label: 'System explorer',
        hint: 'Every department of the system, taken apart in 3D',
        view: 'explorer',
        Icon: ExplorerIcon,
      },
      {
        key: 'lab',
        label: 'Simulation lab',
        hint: 'Guided experiments on the live simulation',
        view: 'lab',
        Icon: LabIcon,
      },
    ],
  },
  {
    id: 'operate',
    label: 'Operate',
    items: [
      {
        key: 'view',
        label: '3D view',
        hint: 'The work cell in 3D',
        view: 'station',
        page: 'view',
        Icon: ViewIcon,
      },
      {
        key: 'controls',
        label: 'Jog',
        hint: 'Move the joints and the tool by hand',
        view: 'station',
        page: 'controls',
        Icon: JogIcon,
      },
      {
        key: 'pick-place',
        label: 'Scenario',
        hint: 'Run the job of this cell',
        view: 'station',
        page: 'jobs',
        tab: 'pick-place',
        Icon: ScenarioIcon,
      },
    ],
  },
  {
    id: 'program',
    label: 'Programming',
    items: [
      {
        key: 'script',
        label: 'Instructions',
        hint: 'Write what each robot should do',
        view: 'station',
        page: 'jobs',
        tab: 'script',
        Icon: ScriptIcon,
      },
      {
        key: 'program',
        label: 'Program',
        hint: 'Teach points and run them as a program',
        view: 'station',
        page: 'jobs',
        tab: 'program',
        Icon: ProgramIcon,
      },
    ],
  },
  {
    id: 'analyse',
    label: 'Analyse',
    items: [
      {
        key: 'monitor',
        label: 'Monitor',
        hint: 'Live joint and tool values',
        view: 'station',
        page: 'monitor',
        Icon: MonitorIcon,
      },
      {
        key: 'graphs',
        label: 'Graphs',
        hint: 'Position, velocity and acceleration over time',
        view: 'station',
        page: 'jobs',
        tab: 'graphs',
        Icon: GraphsIcon,
      },
      {
        key: 'faults',
        label: 'Faults',
        hint: 'Active faults, and faults to inject for practice',
        view: 'station',
        page: 'jobs',
        tab: 'faults',
        Icon: FaultsIcon,
      },
      {
        key: 'log',
        label: 'Event log',
        hint: 'Everything the controllers did',
        view: 'station',
        page: 'log',
        Icon: LogIcon,
      },
    ],
  },
];

const ALL = NAV_GROUPS.flatMap((g) => g.items);

/** Bottom bar on phones: the 3D view first, then the Learn group, then the rest. */
export const NAV_ITEMS: NavItem[] = [
  ...ALL.filter((it) => it.key === 'view'),
  ...ALL.filter((it) => it.key !== 'view'),
];

export const navItem = (key: string): NavItem => ALL.find((it) => it.key === key)!;

const SECTION: Partial<Record<MobilePage, string>> = {
  view: 'view',
  controls: 'ctrl',
  monitor: 'mon',
  jobs: 'scen',
  log: 'scen',
};

/** Open an item: its page, and for the workstation also the panel and tab it lives in. */
export function openNavItem(it: NavItem): void {
  const ui = useUiStore.getState();
  ui.setView(it.view);
  ui.setMenuOpen(false);
  if (it.tab) ui.setJobTab(it.tab);
  if (!it.page) return;
  ui.setMobilePage(it.page);
  const panel = { controls: 'left', monitor: 'right', jobs: 'bottom', log: 'bottom', view: null }[
    it.page
  ] as 'left' | 'right' | 'bottom' | null;
  if (panel && !ui.panels[panel]) ui.togglePanel(panel);
  // On tablets the panels are stacked down one long page: bring the chosen one into sight.
  const width = window.innerWidth;
  if (width > 700 && width <= 1180)
    requestAnimationFrame(() =>
      document
        .getElementById(SECTION[it.page!]!)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
}

/** Which items are open, and the fault count for the badge. */
export function useNav() {
  const view = useUiStore((s) => s.view);
  const page = useUiStore((s) => s.mobilePage);
  const jobTab = useUiStore((s) => s.jobTab);
  const setPage = useUiStore((s) => s.setMobilePage);
  const faultCount = useRobotStore((s) => s.faults.length);
  const isActive = (it: NavItem) =>
    it.view === view &&
    (view !== 'station' || (it.page === page && (!it.tab || it.tab === jobTab)));
  /** Bottom bar: tapping the open page again collapses it back to the full 3D view. */
  const toggle = (it: NavItem) =>
    isActive(it) && it.page && it.page !== 'view' ? setPage('view') : openNavItem(it);
  return { isActive, toggle, faultCount };
}

/** Keeps the address bar in step with the open page, so a page can be linked (…/#learn). */
export function useHashRoute(): void {
  useEffect(() => {
    const onHash = () => useUiStore.getState().readHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
}
