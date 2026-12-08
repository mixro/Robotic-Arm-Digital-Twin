import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';

/** Choose the cell: the single-robot pick-and-place cell or the two-robot handover cell. */
export function CellPicker({ disabled }: { disabled?: boolean }) {
  const layout = useRobotStore((s) => s.layout);
  const layouts = useRobotStore((s) => s.layouts);
  const loadLayout = useRobotStore((s) => s.loadLayout);
  const showToast = useUiStore((s) => s.showToast);
  return (
    <select
      aria-label="Cell"
      value={layout.id}
      disabled={disabled}
      title={layout.description}
      onChange={(e) => {
        const r = loadLayout(e.target.value);
        if (!r.ok) showToast(r.reason);
      }}
    >
      {layouts.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  );
}
