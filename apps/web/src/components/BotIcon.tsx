import {
  BarChart3,
  BookOpen,
  Languages,
  Mic,
  Music,
  ShieldAlert,
  Sparkles,
  Ticket,
  Trophy,
  UserCheck,
  Workflow,
  type LucideProps,
} from 'lucide-react';
import type { BotIconName } from '@cardoso/shared';

const ICON_MAP: Record<BotIconName, React.ComponentType<LucideProps>> = {
  Sparkles,
  Mic,
  ShieldAlert,
  Ticket,
  UserCheck,
  Languages,
  Trophy,
  Music,
  BookOpen,
  Workflow,
  BarChart3,
};

export function BotIcon({ name, ...props }: { name: BotIconName } & LucideProps) {
  const IconComponent = ICON_MAP[name] ?? Sparkles;
  return <IconComponent {...props} />;
}
