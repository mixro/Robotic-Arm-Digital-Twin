import { useEffect, useRef } from 'react';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';
import { APP_VERSION } from '../../version';
import { CellMenu } from '../status-bar/CellMenu';
import { ModeSwitch, RobotSwitch, useReset } from '../status-bar/StatusBar';
import { CloseIcon, CollapseIcon, MoreIcon } from '../navigation/icons';
import { NAV_GROUPS, NAV_ITEMS, openNavItem, useNav } from '../navigation/items';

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
 * Side menu of phones and tablets (opened by More or the top-left button): every page in the
 * same groups as the desktop side menu, then the cell, operating mode, robot and reset.
 */
export function SideMenu() {
  const open = useUiStore((s) => s.menuOpen);
  const setOpen = useUiStore((s) => s.setMenuOpen);
  const def = useRobotStore((s) => s.definition);
  const reset = useReset();
  const { isActive, faultCount } = useNav();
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
          {NAV_GROUPS.map((g) => (
            <section key={g.id}>
              <h3>{g.label}</h3>
              <ul className="sm-pages">
                {g.items.map((it) => (
                  <li key={it.key}>
                    <button
                      className={isActive(it) ? 'on' : ''}
                      aria-current={isActive(it) ? 'page' : undefined}
                      onClick={() => openNavItem(it)}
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
          ))}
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
