interface ProgressRingProps {
  /** 0–100 */
  percent: number;
  label: string;
  caption: string;
  size?: number;
  stroke?: number;
  tone?: string;
}

export default function ProgressRing({
  percent,
  label,
  caption,
  size = 124,
  stroke = 10,
  tone = "#7e93a6",
}: ProgressRingProps) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const dash = (clamped / 100) * circumference;

  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${label} ${Math.round(clamped)}%`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(59,54,48,0.1)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dasharray .5s ease" }}
        />
      </svg>
      <div className="ring-label">
        <strong>{Math.round(clamped)}%</strong>
        <span>{label}</span>
        <em>{caption}</em>
      </div>
    </div>
  );
}
