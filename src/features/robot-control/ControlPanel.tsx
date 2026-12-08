import { Card } from '../../components/ui/Panel';
import { JointJogPanel } from './JointJogPanel';
import { GripperControl, PoseAndSpeed } from './PoseAndSpeed';

export function ControlPanel() {
  return (
    <aside className="panel" id="ctrl" aria-label="Robot control">
      <JointJogPanel />
      <PoseAndSpeed />
      <GripperControl />
      <Card title="Cartesian jog" hint="Milestone 2">
        <p className="note">
          X/Y/Z and A/B/C jogging arrives with inverse kinematics in Milestone 2.
        </p>
      </Card>
    </aside>
  );
}
