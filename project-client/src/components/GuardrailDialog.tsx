import React from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface GuardrailDialogProps {
  open: boolean;
  title: string;
  /** Which methodology enforces this (shown as a tag) */
  rule?: string;
  explanation: string;
  suggestion: string;
  onClose: () => void;
  /** Optional confirmation action instead of a plain dismiss */
  confirmLabel?: string;
  onConfirm?: () => void;
}

export const GuardrailDialog: React.FC<GuardrailDialogProps> = ({
  open,
  title,
  rule,
  explanation,
  suggestion,
  onClose,
  confirmLabel,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900">{title}</h3>
              {rule && (
                <span className={`mt-1 inline-block text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wide border ${'bg-amber-50 text-amber-700 border-amber-200'}`}>
                  {rule}
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 px-1" title="Close">
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm">
          <div className="bg-gray-50 border border-gray-100 rounded-md px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-0.5">Why this rule exists</p>
            <p className="text-gray-700 leading-snug">{explanation}</p>
          </div>
          <div className="bg-blue-50 border border-blue-100 rounded-md px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-400 mb-0.5">What to do next</p>
            <p className="text-blue-800 leading-snug">{suggestion}</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-md text-xs font-semibold text-gray-600 hover:bg-gray-100"
          >
            {confirmLabel ? 'Cancel move' : 'Got it'}
          </button>
          {confirmLabel && onConfirm && (
            <button
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className="px-4 py-2 bg-amber-500 text-white rounded-md text-xs font-semibold hover:bg-amber-600"
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default GuardrailDialog;
