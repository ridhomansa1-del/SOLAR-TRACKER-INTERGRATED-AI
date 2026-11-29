import React, { useMemo, useState } from 'react';

export interface ChartPoint {
  timeLabel: string;
  voltage: number;
  current: number;
  power: number;
}

interface LiveTelemetryChartProps {
  points: ChartPoint[];
}

export const LiveTelemetryChart: React.FC<LiveTelemetryChartProps> = ({ points }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [visibleChannels, setVisibleChannels] = useState({
    power: true,
    voltage: true,
    current: true,
  });

  const width = 640;
  const height = 210;
  const padL = 46;
  const padR = 16;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const {
    powerPath,
    powerAreaPath,
    voltagePath,
    currentPath,
    minPower,
    maxPower,
    maxCurrent,
    maxVoltage,
  } = useMemo(() => {
    if (points.length === 0) {
      return {
        powerPath: '',
        powerAreaPath: '',
        voltagePath: '',
        currentPath: '',
        minPower: 0,
        maxPower: 4000,
        maxCurrent: 600,
        maxVoltage: 12,
      };
    }

    const pVals = points.map((p) => p.power);
    const iVals = points.map((p) => p.current);
    const vVals = points.map((p) => p.voltage);

    const minP = Math.max(0, Math.min(...pVals) * 0.85);
    const maxP = Math.max(minP + 200, Math.max(...pVals) * 1.12);

    const minI = Math.max(0, Math.min(...iVals) * 0.8);
    const maxI = Math.max(minI + 50, Math.max(...iVals) * 1.25);

    const minV = Math.max(0, Math.min(...vVals) * 0.75);
    const maxV = Math.max(minV + 1, Math.max(...vVals) * 1.35);

    const buildPath = (
      accessor: (p: ChartPoint) => number,
      minVal: number,
      maxVal: number,
      bandBottom = 0,
      bandTop = 1,
    ) => {
      const span = Math.max(0.001, maxVal - minVal);
      if (points.length === 1) {
        const norm = Math.min(1, Math.max(0, (accessor(points[0]) - minVal) / span));
        const frac = bandBottom + norm * (bandTop - bandBottom);
        const y = padT + plotH * (1 - frac);
        return `M ${padL} ${y.toFixed(1)} L ${padL + plotW} ${y.toFixed(1)}`;
      }
      return points
        .map((pt, idx) => {
          const x = padL + (idx / (points.length - 1)) * plotW;
          const norm = Math.min(1, Math.max(0, (accessor(pt) - minVal) / span));
          const frac = bandBottom + norm * (bandTop - bandBottom);
          const y = padT + plotH * (1 - frac);
          return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' ');
    };

    const pLine = buildPath((p) => p.power, minP, maxP, 0.1, 0.96);
    const pArea =
      points.length > 1
        ? `${pLine} L ${(padL + plotW).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`
        : '';

    return {
      powerPath: pLine,
      powerAreaPath: pArea,
      currentPath: buildPath((p) => p.current, minI, maxI, 0.08, 0.78),
      voltagePath: buildPath((p) => p.voltage, minV, maxV, 0.05, 0.58),
      minPower: minP,
      maxPower: maxP,
      maxCurrent: maxI,
      maxVoltage: maxV,
    };
  }, [points, plotH, plotW]);

  const activePoint =
    hoverIdx !== null && points[hoverIdx]
      ? points[hoverIdx]
      : points[points.length - 1] ?? null;

  const activeX =
    hoverIdx !== null && points.length > 1
      ? padL + (hoverIdx / (points.length - 1)) * plotW
      : null;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padL, Math.min(padL + plotW, relX));
    const idx =
      points.length === 1
        ? 0
        : Math.round(((clamped - padL) / plotW) * (points.length - 1));
    setHoverIdx(idx);
  };

  return (
    <section
      aria-labelledby="chart-heading"
      className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="chart-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-400"
        >
          Grafik Real-Time (V, mA, mW)
        </h2>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setVisibleChannels((c) => ({ ...c, power: !c.power }))
            }
            className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              visibleChannels.power
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                : 'bg-slate-900 text-slate-500 border border-slate-800'
            }`}
          >
            Daya (mW)
          </button>
          <button
            type="button"
            onClick={() =>
              setVisibleChannels((c) => ({ ...c, voltage: !c.voltage }))
            }
            className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              visibleChannels.voltage
                ? 'bg-blue-500/15 text-blue-300 border border-blue-500/40'
                : 'bg-slate-900 text-slate-500 border border-slate-800'
            }`}
          >
            Tegangan (V)
          </button>
          <button
            type="button"
            onClick={() =>
              setVisibleChannels((c) => ({ ...c, current: !c.current }))
            }
            className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              visibleChannels.current
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                : 'bg-slate-900 text-slate-500 border border-slate-800'
            }`}
          >
            Arus (mA)
          </button>
        </div>
      </div>

      {/* Live readout strip */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-300">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-400">{activePoint.timeLabel}</span>
            <span className="text-amber-400">{activePoint.power.toFixed(1)} mW</span>
            <span className="text-blue-400">{activePoint.voltage.toFixed(2)} V</span>
            <span className="text-emerald-400">{activePoint.current.toFixed(1)} mA</span>
          </div>
        ) : (
          <span className="text-slate-500">Menunggu paket telemetri pertama...</span>
        )}
        <span className="text-slate-500">{points.length}/30 sampel</span>
      </div>

      <div className="relative w-full overflow-hidden rounded-lg border border-slate-800/80 bg-[#090d16]">
        <svg
          data-testid="live-telemetry-chart"
          viewBox={`0 0 ${width} ${height}`}
          className="h-48 sm:h-52 w-full cursor-crosshair select-none touch-none"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="powerFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + plotH * (1 - frac);
            const labelVal = Math.round(minPower + (maxPower - minPower) * frac);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth="1"
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[9px]"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {/* Baseline axis labels */}
          <text
            x={padL}
            y={height - 6}
            className="fill-slate-500 font-mono text-[9px]"
          >
            Skala Y: Daya mW (V maks {maxVoltage.toFixed(1)}V · I maks {maxCurrent.toFixed(0)}mA)
          </text>

          {/* Power area + line */}
          {visibleChannels.power && powerAreaPath && (
            <path d={powerAreaPath} fill="url(#powerFill)" />
          )}
          {visibleChannels.power && powerPath && (
            <path
              d={powerPath}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          )}
          {visibleChannels.current && currentPath && (
            <path
              d={currentPath}
              fill="none"
              stroke="#10b981"
              strokeWidth="1.8"
              strokeDasharray="4 2"
              strokeLinejoin="round"
            />
          )}
          {visibleChannels.voltage && voltagePath && (
            <path
              d={voltagePath}
              fill="none"
              stroke="#3b82f6"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          )}

          {/* Crosshair */}
          {activeX !== null && (
            <line
              x1={activeX}
              y1={padT}
              x2={activeX}
              y2={padT + plotH}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}
        </svg>
      </div>
    </section>
  );
};
