import React from 'react';
import { Check } from 'lucide-react';
import { METHODOLOGIES } from '../lib/methodologies';
import type { Methodology } from '../types';

interface MethodologyPickerProps {
  value: Methodology | null;
  onChange: (m: Methodology) => void;
  /** Tighter layout for use inside modals/registration */
  compact?: boolean;
}

interface PickerCardProps {
  id: Methodology;
  selected: boolean;
  onSelect: () => void;
  compact?: boolean;
}

const MethodologyCard: React.FC<PickerCardProps> = ({ id, selected, onSelect, compact }) => {
  const meta = METHODOLOGIES[id];

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`relative text-left rounded-lg border transition-all ring-offset-2 ${
        compact ? 'p-2.5' : 'p-4'
      } w-full ${
        selected
          ? 'border-transparent bg-white ring-2 shadow-md'
          : 'border-gray-200 bg-white hover:border-gray-400'
      }`}
    >
      {selected && (
        <span
          className={`absolute ${compact ? 'top-1.5 right-1.5 h-4 w-4' : 'top-3 right-3 h-5 w-5'} rounded-full flex items-center justify-center bg-slate-900 border`}
        >
          <Check size={compact ? 10 : 12} strokeWidth={3} className="text-white" />
        </span>
      )}

      <h4 className={`${compact ? 'text-sm' : 'text-base'} font-bold ${meta.accent} ${compact ? 'pr-5' : 'pr-6'}`}>
        {meta.label}
      </h4>
      {!compact && (
        <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{meta.tagline}</p>
      )}

      <div className={compact ? 'mt-1.5 space-y-0.5 text-[10px] leading-snug' : 'mt-3 space-y-2.5 text-[11px] leading-snug'}>
        <p className="text-gray-600">
          <span className="font-bold text-gray-400 uppercase text-[9px] mr-1">Best for</span>
          {meta.bestFor}
        </p>
        {!compact && (
          <div>
            <p className="font-bold text-gray-500 uppercase tracking-wide text-[9px] mb-0.5">Key ceremonies / rules</p>
            <ul className="list-disc list-inside text-gray-700 space-y-0.5">
              {meta.ceremonies.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-gray-600">
          <span className="font-bold text-gray-400 uppercase text-[9px] mr-1">Rhythm</span>
          {meta.rhythm}
        </p>
      </div>
    </button>
  );
};

/** Comparison-card wizard used at project creation (instead of a plain dropdown) */
export const MethodologyPicker: React.FC<MethodologyPickerProps> = ({ value, onChange, compact = false }) => {
  return (
    <div className={`grid grid-cols-2 gap-2 ${compact ? '' : 'sm:gap-3'}`}>
      {(Object.keys(METHODOLOGIES) as Methodology[]).map((id) => (
        <MethodologyCard
          key={id}
          id={id}
          selected={value === id}
          onSelect={() => onChange(id)}
          compact={compact}
        />
      ))}
    </div>
  );
};

export default MethodologyPicker;
