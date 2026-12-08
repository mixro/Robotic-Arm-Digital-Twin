import { CartesianJogPanel } from './CartesianJogPanel';
import { JointJogPanel } from './JointJogPanel';
import { MoveToPose } from './MoveToPose';
import { GripperControl, PoseAndSpeed } from './PoseAndSpeed';

export function ControlPanel() {
  return (
    <aside className="panel" id="ctrl" aria-label="Robot control">
      <JointJogPanel />
      <CartesianJogPanel />
      <MoveToPose />
      <PoseAndSpeed />
      <GripperControl />
    </aside>
  );
}
