import {GoalLaneTimeline} from "./GoalLaneTimeline";
import type { Game, Goal, Rivalry } from "../lib/types";
export { MomentumChart as Momentum } from "./MomentumChart";
export { RungStats } from "./GameRungStats";
export function Timeline({
  game,
  rivalry,
  onEdit,
  onRemove,
  compact = false,
  confirmedId,
}: {
  game: Game;
  rivalry: Rivalry;
  onEdit?: (g: Goal) => void;
  onRemove?: (g: Goal) => void;
  compact?: boolean;
  confirmedId?: string;
}) {
  return <GoalLaneTimeline game={game} rivalry={rivalry} onEdit={onEdit} onRemove={onRemove} latestFirst={compact} confirmedId={confirmedId}/>;
}
