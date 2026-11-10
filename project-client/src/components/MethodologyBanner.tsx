import React, { useState } from 'react';
import { Compass, ChevronDown, User, Users } from 'lucide-react';
import { METHODOLOGIES } from '../lib/methodologies';
import type { Methodology } from '../types';

interface MethodologyBannerProps {
  methodology: Methodology;
  projectName: string;
  projectId: number;
  /** viewer's role in the org/workspace */
  userRole: 'owner' | 'admin' | 'member';
  /** does the viewer currently hold assigned tasks in this project */
  hasAssignments?: boolean;
  onSwitchMethodology?: (m: Methodology) => void;
}

export const MethodologyBanner: React.FC<MethodologyBannerProps> = ({
  methodology,
  projectName,
  projectId,
  userRole,
  hasAssignments = false,
  onSwitchMethodology,
}) => {
  const meta = METHODOLOGIES[methodology];
  const storageKey = `mg_banner_dismissed_${projectId}`;
  const [dismissed, setDismissed] = useState<boolean>(() => localStorage.getItem(storageKey) === '1');
  const [picking, setPicking] = useState(false);

  if (dismissed) {
    // keep a tiny unobtrusive way to reopen guidance
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-2 flex items-center justify-between">
        <p className="text-[11px] text-gray-400 flex items-center gap-1.5">
          <Compass size={12} />
          <span className={meta.accent + ' font-semibold'}>{meta.label}</span> guidance hidden for {projectName}
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDismissed(false)}
            className="text-[11px] font-medium text-blue-600 hover:underline"
          >
            Show guidance
          </button>
          {onSwitchMethodology && (
            <button
              onClick={() => setPicking(true)}
              className="text-[11px] font-medium text-gray-500 hover:underline flex items-center gap-0.5"
            >
              Switch <ChevronDown size={12} />
            </button>
          )}
        </div>
        {picking && onSwitchMethodology && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setPicking(false)}>
            <div className="flex gap-4" onClick={(e) => e.stopPropagation()}>
              {Object.values(METHODOLOGIES).map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onSwitchMethodology(m.id);
                    setPicking(false);
                  }}
                  className={`bg-white rounded-lg shadow p-4 w-44 text-left hover:ring-2 ring-blue-400 transition-all ${m.accent}`}
                >
                  <p className="font-bold text-sm">{m.label}</p>
                  <p className="text-[11px] text-gray-500 mt-1">{m.rhythm}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`rounded-xl border shadow-sm p-4 ${meta.badge}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 opacity-80">
            <Compass size={13} />
            {meta.label} · {meta.tagline}
          </p>
          <p className="text-sm font-semibold mt-1 leading-snug">
            “{meta.philosophy}”
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onSwitchMethodology && (
            <button
              onClick={() => setPicking(true)}
              title="Switch methodology"
              className="text-[11px] font-semibold underline underline-offset-2 opacity-80 hover:opacity-100"
            >
              Switch
            </button>
          )}
          <button
            onClick={() => {
              localStorage.setItem(storageKey, '1');
              setDismissed(true);
            }}
            title="Dismiss guidance"
            className="text-lg leading-none opacity-50 hover:opacity-100 px-1"
          >
            ✕
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
        <div className="bg-white/70 rounded-md px-3 py-2 border border-white">
          <p className="text-[10px] font-bold uppercase tracking-wide flex items-center gap-1 opacity-70">
            <Users size={11} /> {userRole === 'member' ? 'Team owner should focus on' : userRole === 'admin' ? 'What admins should focus on' : 'What you should focus on'}
          </p>
          <p className="text-[11px] mt-0.5 leading-snug">{meta.ownerFocus}</p>
        </div>
        <div className="bg-white/70 rounded-md px-3 py-2 border border-white">
          <p className="text-[10px] font-bold uppercase tracking-wide flex items-center gap-1 opacity-70">
            <User size={11} /> What you should do today
          </p>
          <p className="text-[11px] mt-0.5 leading-snug">
            {hasAssignments
              ? meta.assigneeFocus
              : 'No work assigned to you in this project right now — check back after the next planning round.'}
          </p>
        </div>
      </div>

      {picking && onSwitchMethodology && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setPicking(false)}>
          <div className="flex gap-4" onClick={(e) => e.stopPropagation()}>
            {Object.values(METHODOLOGIES).map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  onSwitchMethodology(m.id);
                  setPicking(false);
                }}
                className={`bg-white rounded-lg shadow p-4 w-44 text-left hover:ring-2 ring-blue-400 transition-all ${m.accent}`}
              >
                <p className="font-bold text-sm">{m.label}</p>
                <p className="text-[11px] text-gray-500 mt-1">{m.rhythm}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default MethodologyBanner;
