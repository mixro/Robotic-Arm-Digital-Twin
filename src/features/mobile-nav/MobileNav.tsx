import { useEffect, useRef, type ComponentType } from 'react';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore, type JobTab, type MobilePage } from '../../store/uiStore';
import { APP_VERSION } from '../../version';
import { CellMenu } from '../status-bar/CellMenu';
import { ModeSwitch, RobotSwitch, useReset } from '../status-bar/StatusBar';
import {
  CloseIcon,
  CollapseIcon,
  FaultsIcon,
  GraphsIcon,
  JogIcon,
  LogIcon,
  MonitorIcon,
  MoreIcon,
  ProgramIcon,
  ScenarioIcon,
  ScriptIcon,
  ViewIcon,
} from './icons';

interface NavItem {
  key: string;
  label: string;
  page: MobilePage;
  /** For the job pages: which tab of the jobs panel to show. */
  tab?: JobTab;
  Icon: ComponentType;
}

/** Every page of the phone layout, in bottom-bar order. */
export const NAV_ITEMS: NavItem[] = [
  { key: 'view', label: '3D view', page: 'view', Icon: ViewIcon },
  { key: 'controls', label: 'Jog', page: 'controls', Icon: JogIcon },
  { key: 'pick-place', label: 'Scenario', page: 'jobs', tab: 'pick-place', Icon: ScenarioIcon },
  { key: 'script', label: 'Instructions', page: 'jobs', tab: 'script', Icon: ScriptIcon },
  { key: 'program', label: 'Program', page: 'jobs', tab: 'program', Icon: ProgramIcon },
  { key: 'monitor', label: 'Monitor', page: 'monitor', Icon: MonitorIcon },
  { key: 'graphs', label: 'Graphs', page: 'jobs', tab: 'graphs', Icon: GraphsIcon },
  { key: 'faults', label: 'Faults', page: 'jobs', tab: 'faults', Icon: FaultsIcon },
  { key: 'log', label: 'Log', page: 'log', Icon: LogIcon },
];

function useNav() {
  const page = useUiStore((s) => s.mobilePage);
  const jobTab = useUiStore((s) => s.jobTab);
  const setPage = useUiStore((s) => s.setMobilePage);
  const setJobTab = useUiStore((s) => s.setJobTab);
  const faultCount = useRobotStore((s) => s.faults.length);
  const isActive = (it: NavItem) => it.page === page && (!it.tab || it.tab === jobTab);
  const go = (it: NavItem) => {
    if (it.tab) setJobTab(it.tab);
    setPage(it.page);
  };
  /** Bottom bar: tapping the open page again collapses it back to the full 3D view. */
  const toggle = (it: NavItem) => (isActive(it) && it.page !== 'view' ? setPage('view') : go(it));
  return { isActive, go, toggle, faultCount };
}

/**
 * Phone-only bottom navigation: page icons scroll sideways (no visible scrollbar) while the
 * More button stays pinned on the right and opens the side menu.
 */
export function BottomNav() {
  const { isActive, toggle, faultCount } = useNav();
  const menuOpen = useUiStore((s) => s.menuOpen);
  const setMenuOpen = useUiStore((s) => s.setMenuOpen);
  const scroller = useRef<HTMLDivElement>(null);
  const activeKey = NAV_ITEMS.find(isActive)?.key;

  // Keep the selected icon in sight when the page changes (e.g. from the side menu).
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [activeKey]);

  return (
    <nav className="bottomnav" aria-label="Pages">
      <div className="bn-scroll" ref={scroller}>
        {NAV_ITEMS.map((it) => (
          <button
            key={it.key}
            className={`bn-item${isActive(it) ? ' on' : ''}`}
            aria-current={isActive(it) ? 'page' : undefined}
            onClick={() => toggle(it)}
          >
            <span className="bn-icon">
              <it.Icon />
              {it.key === 'faults' && faultCount > 0 && <span className="badge">{faultCount}</span>}
            </span>
            <span className="bn-label">{it.label}</span>
          </button>
        ))}
      </div>
      <button
        className={`bn-item bn-more${menuOpen ? ' on' : ''}`}
        aria-expanded={menuOpen}
        aria-controls="sidemenu"
        onClick={() => setMenuOpen(!menuOpen)}
      >
        <span className="bn-icon">
          <MoreIcon />
        </span>
        <span className="bn-label">More</span>
      </button>
    </nav>
  );
}

/**
 * Phone-only side menu (opened by More): cell, operating mode, robot, every page by name,
 * and reset. The desktop top bar shows the same controls inline.
 */
export function SideMenu() {
  const open = useUiStore((s) => s.menuOpen);
  const setOpen = useUiStore((s) => s.setMenuOpen);
  const def = useRobotStore((s) => s.definition);
  const reset = useReset();
  const { isActive, go, faultCount } = useNav();
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  return (
    <>
      <div
        className={`sm-backdrop${open ? ' open' : ''}`}
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />
      <aside
        id="sidemenu"
        className={`sidemenu${open ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        aria-hidden={!open}
        inert={!open}
      >
        <header className="sm-head">
          <div>
            <b>Menu</b>
            <small>
              {def.name} · illustrative · v{APP_VERSION}
            </small>
          </div>
          <button
            ref={closeBtn}
            className="sm-close"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          >
            <CloseIcon />
          </button>
        </header>
        <div className="sm-body">
          <section>
            <h3>Cell</h3>
            <CellMenu />
          </section>
          <section>
            <h3>Operating mode</h3>
            <ModeSwitch />
          </section>
          <RobotSection />
          <section>
            <h3>Pages</h3>
            <ul className="sm-pages">
              {NAV_ITEMS.map((it) => (
                <li key={it.key}>
                  <button
                    className={isActive(it) ? 'on' : ''}
                    aria-current={isActive(it) ? 'page' : undefined}
                    onClick={() => {
                      go(it);
                      setOpen(false);
                    }}
                  >
                    <it.Icon />
                    {it.label}
                    {it.key === 'faults' && faultCount > 0 && (
                      <span className="badge">{faultCount}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <button className="btn sm-reset" onClick={reset}>
              Reset controller
            </button>
          </section>
        </div>
      </aside>
    </>
  );
}

function RobotSection() {
  const multi = useRobotStore((s) => s.robots.length > 1);
  if (!multi) return null;
  return (
    <section>
      <h3>Robot</h3>
      <RobotSwitch />
    </section>
  );
}

/**
 * Phone-only collapse button at the top right of the open page: closes the page so the
 * 3D view fills the screen again.
 */
export function CollapsePage() {
  const page = useUiStore((s) => s.mobilePage);
  const setPage = useUiStore((s) => s.setMobilePage);
  if (page === 'view') return null;
  const label = NAV_ITEMS.find(
    (it) => it.page === page && (!it.tab || it.tab === useUiStore.getState().jobTab),
  )?.label;
  return (
    <button
      className="m-collapse"
      aria-label={`Collapse ${label ?? 'page'}`}
      title="Collapse"
      onClick={() => setPage('view')}
    >
      <CollapseIcon />
    </button>
  );
}
