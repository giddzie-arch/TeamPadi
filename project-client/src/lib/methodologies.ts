import type { Methodology } from '../types';

export interface MethodologyMeta {
  id: Methodology;
  label: string;
  tagline: string;
  philosophy: string;
  bestFor: string;
  ceremonies: string[];
  rhythm: string;
  ownerFocus: string;
  assigneeFocus: string;
  accent: string;
  badge: string;
}

export const METHODOLOGIES: Record<Methodology, MethodologyMeta> = {
  kanban: {
    id: 'kanban',
    label: 'Kanban',
    tagline: 'Continuous flow',
    philosophy:
      'Continuous Flow: limit multitasking and pull cards only when capacity opens up.',
    bestFor: 'Ongoing, steady workstreams — maintenance, support and evolving priorities.',
    ceremonies: [
      'Visualize all work in swim lanes',
      'Cap Work In Progress (WIP)',
      'Pull, don’t push — start only when there is capacity',
    ],
    rhythm: 'No sprints — improvement happens continuously, day by day.',
    ownerFocus: 'Keep the board honest. Watch the In Progress column and clear blockers fast.',
    assigneeFocus: 'Finish what you started before pulling the next card.',
    accent: 'text-blue-600',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  scrum: {
    id: 'scrum',
    label: 'Scrum',
    tagline: 'Iterative sprints',
    philosophy:
      'Commit, build, review, repeat: work happens in short, fixed-length sprints.',
    bestFor: 'Product teams shipping in releasable increments every 1–4 weeks.',
    ceremonies: [
      'Sprint planning pulls stories from the backlog',
      'Daily stand-up on progress & blockers',
      'Sprint review and retrospective',
    ],
    rhythm: 'Fixed-length sprints with clear start and end dates.',
    ownerFocus: 'Guard the sprint scope — don’t add work mid-sprint; groom the backlog.',
    assigneeFocus: 'Commit to sprint stories, update story points and flag blockers daily.',
    accent: 'text-violet-600',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  waterfall: {
    id: 'waterfall',
    label: 'Waterfall',
    tagline: 'Sequential phases',
    philosophy:
      'One phase at a time: a task cannot start until its prerequisite is completely finished.',
    bestFor: 'Predictable, well-specified work — contracts, migrations, regulated projects.',
    ceremonies: [
      'Define dependencies up front',
      'Phase gates — nothing progresses past an unfinished prerequisite',
      'Documented milestones as phases complete',
    ],
    rhythm: 'Step-by-step; the plan is the source of truth.',
    ownerFocus: 'Sequence the work correctly and unlock dependent tasks in order.',
    assigneeFocus: 'Complete your current phase; dependents are waiting on you.',
    accent: 'text-amber-600',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  simple: {
    id: 'simple',
    label: 'Simple',
    tagline: 'Back to basics',
    philosophy:
      'A distraction-free checklist: tick things off, whoever gets to them.',
    bestFor: 'Personal or small-team work where process is heavier than the work itself.',
    ceremonies: [
      'One prioritized checklist',
      'Quick toggles — done means done',
      'Keep it light, review whenever',
    ],
    rhythm: 'Whenever work needs doing — no fixed cadence.',
    ownerFocus: 'Keep the list focused and prune what stops being important.',
    assigneeFocus: 'Work top-down on your checklist items.',
    accent: 'text-emerald-600',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export const DEFAULT_WIP_LIMIT = 4;

export const methodologyOf = (m: Methodology | null | undefined): Methodology => m ?? 'kanban';
