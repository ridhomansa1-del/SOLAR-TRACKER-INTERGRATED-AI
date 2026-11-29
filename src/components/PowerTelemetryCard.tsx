import React from 'react';
import { TelemetryPacket } from '../lib/trackerLogic';

interface PowerTelemetryCardProps {
  telemetry: TelemetryPacket;
  peakPowerMw: number;
}

export const PowerTelemetryCard: React.FC<PowerTelemetryCardProps> = ({
  telemetry,
  peakPowerMw,
}) => {
  return (
    <section
      aria-labelledby="ina219-heading"
      className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2
          id="ina219-heading"
          className="text-xs font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap"
        >
          Sensor Daya INA219
        </h2>
        <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
          <span className="hidden sm:inline">I2C SDA 21 / SCL 22</span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span>Puncak {peakPowerMw.toFixed(1)} mW</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-lg border border-slate-800/80 bg-[#090d16] p-2.5 sm:p-3">
          <div className="text-[11px] sm:text-xs text-slate-400 truncate">Tegangan</div>
          <div className="mt-1 sm:mt-1.5 flex items-baseline whitespace-nowrap">
            <span
              data-testid="metric-voltage"
              className="font-mono text-base sm:text-2xl font-semibold text-blue-400 tabular-nums"
            >
              {telemetry.voltage.toFixed(2)}
            </span>
            <span className="ml-1 font-mono text-[10px] sm:text-xs uppercase text-slate-400">
              V
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#090d16] p-2.5 sm:p-3">
          <div className="text-[11px] sm:text-xs text-slate-400 truncate">Arus</div>
          <div className="mt-1 sm:mt-1.5 flex items-baseline whitespace-nowrap">
            <span
              data-testid="metric-current"
              className="font-mono text-base sm:text-2xl font-semibold text-emerald-400 tabular-nums"
            >
              {telemetry.current.toFixed(1)}
            </span>
            <span className="ml-1 font-mono text-[10px] sm:text-xs uppercase text-slate-400">
              mA
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#090d16] p-2.5 sm:p-3">
          <div className="text-[11px] sm:text-xs text-slate-400 truncate">Daya</div>
          <div className="mt-1 sm:mt-1.5 flex items-baseline whitespace-nowrap">
            <span
              data-testid="metric-power"
              className="font-mono text-base sm:text-2xl font-semibold text-amber-400 tabular-nums"
            >
              {telemetry.power.toFixed(1)}
            </span>
            <span className="ml-1 font-mono text-[10px] sm:text-xs uppercase text-slate-400">
              mW
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
