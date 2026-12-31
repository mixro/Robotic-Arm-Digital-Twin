import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';

const arms = (n: number) => `${n} arm${n === 1 ? '' : 's'}`;

/**
 * Top-bar cell picker: first how many arms (1 to 10), then what they do. Switching needs the
 * robots stopped.
 */
export function CellMenu() {
  const layout = useRobotStore((s) => s.layout);
  const layouts = useRobotStore((s) => s.layouts);
  const loadLayout = useRobotStore((s) => s.loadLayout);
  const showToast = useUiStore((s) => s.showToast);
  const setJobTab = useUiStore((s) => s.setJobTab);
  const counts = [...new Set(layouts.map((l) => l.robots.length))].sort((a, b) => a - b);
  const count = layout.robots.length;
  const withArms = (n: number) => layouts.filter((l) => l.robots.length === n);

  const load = (id: string) => {
    const r = loadLayout(id);
    if (!r.ok) return showToast(r.reason);
    const l = layouts.find((k) => k.id === id)!;
    setJobTab('pick-place');
    showToast(`${arms(l.robots.length)}: ${l.name}. ${l.description}`, 'ok');
  };

  return (
    <div className="cellmenu" role="group" aria-label="Cell">
      <select
        className="cell-arms"
        aria-label="Number of arms"
        title="Number of arms"
        value={count}
        onChange={(e) => {
          const list = withArms(Number(e.target.value));
          // Keep the same kind of activity if the new count has it.
          load((list.find((l) => l.name === layout.name) ?? list[0]).id);
        }}
      >
        {counts.map((n) => (
          <option key={n} value={n}>
            {arms(n)}
          </option>
        ))}
      </select>
      <select
        className="cell-activity"
        aria-label="Activity"
        title={layout.description}
        value={layout.id}
        onChange={(e) => load(e.target.value)}
      >
        {withArms(count).map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
    </div>
  );
}
