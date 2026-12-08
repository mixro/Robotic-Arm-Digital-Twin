import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';

const arms = (n: number) => `${n} arm${n === 1 ? '' : 's'}`;

/**
 * Top-bar cell menu: choose how many arms and what they do. Cells are grouped by the number of
 * arms; switching needs the robots stopped.
 */
export function CellMenu() {
  const layout = useRobotStore((s) => s.layout);
  const layouts = useRobotStore((s) => s.layouts);
  const loadLayout = useRobotStore((s) => s.loadLayout);
  const showToast = useUiStore((s) => s.showToast);
  const counts = [...new Set(layouts.map((l) => l.robots.length))].sort((a, b) => a - b);
  return (
    <label className="cellmenu" title={layout.description}>
      <span>Cell</span>
      <select
        aria-label="Cell: number of arms and scenario"
        value={layout.id}
        onChange={(e) => {
          const r = loadLayout(e.target.value);
          if (!r.ok) showToast(r.reason);
          else {
            const l = layouts.find((k) => k.id === e.target.value)!;
            showToast(`${arms(l.robots.length)}: ${l.name}. ${l.description}`, 'ok');
          }
        }}
      >
        {counts.map((n) => (
          <optgroup key={n} label={arms(n)}>
            {layouts
              .filter((l) => l.robots.length === n)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {arms(n)} · {l.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
