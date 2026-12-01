import type { ResourceProfile } from '@cardoso/shared';

export function ResourceBadge({ profile }: { profile: ResourceProfile }) {
  const styles: Record<ResourceProfile, { label: string; className: string }> = {
    light: {
      label: 'Light RAM',
      className: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300',
    },
    medium: {
      label: 'Moderate RAM',
      className: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-300',
    },
    'heavy-optional': {
      label: 'Independent Worker',
      className: 'border-violet-400/30 bg-violet-500/10 text-violet-300',
    },
  };

  const info = styles[profile];

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${info.className}`}
    >
      {info.label}
    </span>
  );
}

export function PhaseBadge({ phase }: { phase: number }) {
  return (
    <span className="inline-flex items-center rounded-full border border-slate-700/80 bg-obsidian-800/90 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-300">
      Phase {phase} Runtime
    </span>
  );
}
