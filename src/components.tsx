import { Point } from './engineering';
export function Chart({
  points,
  label,
  logX = false,
  onPoint,
  series = [],
}: {
  points: Point[];
  label: string;
  logX?: boolean;
  onPoint?: (i: number) => void;
  series?: { label: string; color: string; points: Point[] }[];
}) {
  if (!points?.length) return <p>No comparable observations.</p>;
  const xs = points.map((p) => (logX ? Math.log10(p.x) : p.x)),
    ys = [...points, ...series.flatMap((s) => s.points)].map((p) => p.y),
    xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(0, ...ys),
    ymax = Math.max(...ys) * 1.08 || 1;
  const X = (i: number) => 50 + ((xs[i] - xmin) / (xmax - xmin || 1)) * 500,
    Y = (y: number) => 190 - ((y - ymin) / (ymax - ymin)) * 155;
  return (
    <div className="chart">
      <svg viewBox="0 0 590 235" role="img" aria-label={label}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1="50" x2="550" y1={190 - f * 155} y2={190 - f * 155} stroke="#e5e9eb" />
            <text x="42" y={195 - f * 155} textAnchor="end" fontSize="11" fill="#6b7c85">
              {(ymin + f * (ymax - ymin)).toFixed(1)}
            </text>
          </g>
        ))}
        <polyline
          points={points.map((p, i) => `${X(i)},${Y(p.y)}`).join(' ')}
          fill="none"
          stroke="#267f70"
          strokeWidth="2.5"
        />
        {series.map((s) => (
          <polyline
            key={s.label}
            points={s.points
              .map(
                (p) =>
                  `${50 + (((logX ? Math.log10(p.x) : p.x) - xmin) / (xmax - xmin || 1)) * 500},${Y(p.y)}`,
              )
              .join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth="1.5"
            strokeDasharray="5 4"
          >
            <title>{s.label}</title>
          </polyline>
        ))}
        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={X(i)}
              cy={Y(p.y)}
              r="4"
              fill="#267f70"
              onClick={() => onPoint?.(i)}
              style={{ cursor: onPoint ? 'pointer' : 'default' }}
            >
              <title>
                {p.x}: {p.y}
              </title>
            </circle>
            <text x={X(i)} y="211" textAnchor="middle" fontSize="10" fill="#6b7c85">
              {p.x.toFixed(logX ? 3 : 1)}
            </text>
          </g>
        ))}
      </svg>
      <p className="caption">{label}</p>
      {series.length > 0 && (
        <p className="caption">
          {series.map((s) => (
            <span key={s.label} style={{ color: s.color, marginRight: 12 }}>
              {s.label}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
export function Badge({ state }: { state: string }) {
  const color = /Meets|Ready|Closed/.test(state)
    ? 'green'
    : /Does not|NCR|Nonconforming/.test(state)
      ? 'red'
      : /Not constructed|Not tested|Not applicable|No applicable/.test(state)
        ? 'gray'
        : 'amber';
  return <span className={`badge ${color}`}>{state}</span>;
}
