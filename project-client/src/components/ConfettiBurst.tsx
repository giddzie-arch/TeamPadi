import React, { useEffect, useState } from 'react';

interface ConfettiBurstProps {
  /** changes every time a celebration should start */
  id: number;
  /** message shown inside the bubble */
  message: string;
  /** self-removes after this duration */
  onDone: () => void;
}

const COLORS = ['#2563eb', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#f97316', '#10b981'];
const COUNT = 90;

const rand = (min: number, max: number) => Math.random() * (max - min) + min;

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({ id, message, onDone }) => {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(true);
    const t = window.setTimeout(() => {
      setVisible(false);
      onDone();
    }, 5000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!visible) return null;

  return (
    <div
      key={id}
      className="fixed inset-0 z-[60] pointer-events-none overflow-hidden flex items-start justify-center pt-24"
      aria-live="polite"
    >
      {/* center pop ring */}
      <span className="confetti-ring" />

      {/* congratulation bubble */}
      <div className="bubble-in bg-white rounded-3xl shadow-2xl px-9 py-6 text-center border border-transparent bg-clip-padding relative">
        {/* gradient border effect */}
        <span
          className="absolute inset-0 rounded-3xl p-[2px] pointer-events-none"
          style={{
            background: 'linear-gradient(120deg, #fbbf24, #ec4899, #3b82f6, #22c55e)',
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
        <p className="text-4xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-500 via-pink-500 to-blue-600">
          Hooray!
        </p>
        <p className="text-sm font-semibold text-gray-800 mt-1.5">{message}</p>
        <p className="text-lg mt-1.5" aria-hidden="true">
          {'★ ✦ ✧'.split(' ').join('  ')}
        </p>
      </div>

      {/* confetti pieces: ribbons, discs and squares with sway + spin */}
      {Array.from({ length: COUNT }).map((_, i) => {
        const left = rand(-2, 100);
        const delay = rand(0, 0.9);
        const duration = rand(2.6, 4.2);
        const size = rand(7, 14);
        const color = COLORS[i % COLORS.length];
        const shape = Math.random();
        const sway = Math.round(rand(30, 90));
        return (
          <span
            key={i}
            className="confetti-piece"
            style={{
              left: `${left}%`,
              width: `${size}px`,
              height: shape > 0.66 ? `${size * 2.4}px` : shape > 0.33 ? `${size}px` : `${size * 0.55}px`,
              background:
                shape > 0.66
                  ? `linear-gradient(${rand(0, 180)}deg, ${color}, #ffffff88)`
                  : color,
              borderRadius: shape > 0.33 ? '50%' : '2px',
              boxShadow: `0 0 6px ${color}55`,
              animationDelay: `${delay}s`,
              animationDuration: `${duration}s`,
              /* per-piece randomized wobble depth + spin */
              ['--sway' as string]: `${sway}px`,
              animationName: 'confetti-sway-fall',
            }}
          >
            <span
              style={{
                display: 'block',
                width: '100%',
                height: '100%',
                borderRadius: 'inherit',
                background: 'inherit',
                animation: `confetti-flip ${duration}s linear ${delay}s infinite`,
              }}
            />
          </span>
        );
      })}
    </div>
  );
};

export default ConfettiBurst;
