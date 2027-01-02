import type { ThreeEvent } from '@react-three/fiber';
import { useUiStore } from '../store/uiStore';
import type { LinkDefinition } from '../types/robot';
import { linkSolid } from './model/arm';
import { PickablePart } from './model/PartView';
import { cached } from './model/solid';

/** Renders one link of the arm and makes it selectable. */
export function LinkVisual({
  link,
  active = true,
  onActivate,
}: {
  link: LinkDefinition;
  active?: boolean;
  onActivate?: () => void;
}) {
  const selected = useUiStore((s) => active && s.selectedPart === link.id);
  const xray = useUiStore((s) => s.xray);
  const selectPart = useUiStore((s) => s.selectPart);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!active) onActivate?.();
    selectPart(link.id, link.attachedTo >= 0 && link.id !== 'gripper' ? link.attachedTo : null);
  };

  return (
    <group onClick={onClick}>
      <PickablePart
        model={cached(`link:${link.id}`, () => linkSolid(link.id))}
        selected={selected}
        xray={xray}
      />
    </group>
  );
}
