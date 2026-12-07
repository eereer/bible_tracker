import React from 'react';

interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
  detail?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'sage' | 'gold' | 'ink';
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max,
  label,
  detail,
  size = 'md',
  tone = 'sage',
}) => {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, value));
  const percent = Math.min(100, Math.max(0, (clamped / safeMax) * 100));

  return (
    <div className="progress-wrap">
      {(label || detail) && (
        <div className="progress-meta">
          <span className="progress-label">{label ?? ''}</span>
          {detail && <span className="progress-detail">{detail}</span>}
        </div>
      )}
      <div
        className={`progress-track ${size}`}
        role="progressbar"
        aria-label={label ?? 'Progress'}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
      >
        <div className={`progress-fill ${tone}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
};
