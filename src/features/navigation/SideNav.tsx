import { useUiStore } from '../../store/uiStore';
import { NAV_GROUPS, openNavItem, useNav, type NavItem } from './items';
import { SidebarIcon } from './icons';

/** Desktop side menu: every page, in groups. It can shrink to a strip of icons. */
export function SideNav() {
  const open = useUiStore((s) => s.navOpen);
  const toggleNav = useUiStore((s) => s.toggleNav);
  const view = useUiStore((s) => s.view);
  const jobTab = useUiStore((s) => s.jobTab);
  const panels = useUiStore((s) => s.panels);
  const togglePanel = useUiStore((s) => s.togglePanel);
  const { faultCount } = useNav();

  // On this layout several panels are open at once, so more than one item can be lit.
  const shown = (it: NavItem) => {
    if (it.view !== view) return false;
    switch (it.page) {
      case 'controls':
        return panels.left;
      case 'monitor':
        return panels.right;
      case 'log':
        return panels.bottom;
      case 'jobs':
        return panels.bottom && it.tab === jobTab;
      default:
        return true;
    }
  };
  const press = (it: NavItem) => {
    if (shown(it) && it.page === 'controls') togglePanel('left');
    else if (shown(it) && it.page === 'monitor') togglePanel('right');
    else openNavItem(it);
  };

  return (
    <nav className={`sidenav${open ? '' : ' mini-nav'}`} aria-label="Pages">
      {NAV_GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={`nav-${g.id}`}>
          <h2 id={`nav-${g.id}`}>{g.label}</h2>
          <ul>
            {g.items.map((it) => (
              <li key={it.key}>
                <button
                  className={shown(it) ? 'on' : ''}
                  aria-current={shown(it) ? 'true' : undefined}
                  aria-label={it.label}
                  title={open ? it.hint : `${it.label}: ${it.hint}`}
                  onClick={() => press(it)}
                >
                  <it.Icon />
                  <span>{it.label}</span>
                  {it.key === 'faults' && faultCount > 0 && (
                    <span className="badge">{faultCount}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button
        className="nav-size"
        aria-expanded={open}
        aria-label={open ? 'Shrink the menu' : 'Widen the menu'}
        title={open ? 'Shrink the menu' : 'Widen the menu'}
        onClick={toggleNav}
      >
        <SidebarIcon />
        <span>Shrink menu</span>
      </button>
    </nav>
  );
}
