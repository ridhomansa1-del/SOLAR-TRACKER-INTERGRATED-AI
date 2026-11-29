import React from 'react';
import { Download, Pause, Play, Square, Trash2 } from 'lucide-react';
import { DailyStorageSummary, SessionLogRow } from '../lib/trackerLogic';

export type RecordingState = 'IDLE' | 'RECORDING' | 'PAUSED' | 'STOPPED';

interface SessionLoggerCardProps {
  recState: RecordingState;
  sessionLogs: SessionLogRow[];
  dbSummary: DailyStorageSummary[];
  autoCleanEnabled: boolean;
  retentionMessage: string;
  onStartRec: () => void;
  onPauseResumeRec: () => void;
  onStopRec: () => void;
  onClearRec: () => void;
  onDownloadSessionCSV: () => void;
  onToggleAutoClean: (enabled: boolean) => void;
  onExportAllDB: () => void;
  onExportDateDB: (dateKey: string) => void;
  onDeleteDateDB: (dateKey: string) => void;
  onDeleteTodayDB: () => void;
}

export const SessionLoggerCard: React.FC<SessionLoggerCardProps> = ({
  recState,
  sessionLogs,
  dbSummary,
  autoCleanEnabled,
  retentionMessage,
  onStartRec,
  onPauseResumeRec,
  onStopRec,
  onClearRec,
  onDownloadSessionCSV,
  onToggleAutoClean,
  onExportAllDB,
  onExportDateDB,
  onDeleteDateDB,
  onDeleteTodayDB,
}) => {
  const recentRows = [...sessionLogs].slice(-5).reverse();

  const recStatusColor =
    recState === 'RECORDING'
      ? 'text-emerald-400'
      : recState === 'PAUSED'
        ? 'text-amber-400'
        : 'text-slate-400';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Session Recording & Preview */}
      <section
        aria-labelledby="session-rec-heading"
        className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2
              id="session-rec-heading"
              className="text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Pencatatan Sesi &amp; CSV
            </h2>
            <div className="mt-0.5 flex items-center gap-2 text-xs font-mono tabular-nums">
              <span data-testid="rec-state" className={`font-semibold ${recStatusColor}`}>
                {recState}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span data-testid="rec-count" className="text-amber-400">
                {sessionLogs.length} baris
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onDownloadSessionCSV}
            disabled={sessionLogs.length === 0}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh CSV</span>
          </button>
        </div>

        {/* Recording controls */}
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onStartRec}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Mulai Rekam</span>
          </button>
          <button
            type="button"
            onClick={onPauseResumeRec}
            disabled={recState === 'IDLE' || recState === 'STOPPED'}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Pause className="h-3.5 w-3.5" />
            <span>{recState === 'PAUSED' ? 'Lanjut' : 'Jeda'}</span>
          </button>
          <button
            type="button"
            onClick={onStopRec}
            disabled={recState === 'IDLE' || recState === 'STOPPED'}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Stop</span>
          </button>
          <button
            type="button"
            onClick={onClearRec}
            disabled={sessionLogs.length === 0}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Bersihkan</span>
          </button>
        </div>

        {/* Live preview table */}
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#090d16]">
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="px-3 py-2 font-medium">Waktu</th>
                <th className="px-3 py-2 font-medium">V</th>
                <th className="px-3 py-2 font-medium">mA</th>
                <th className="px-3 py-2 font-medium">mW</th>
                <th className="px-3 py-2 font-medium">Az/Rot</th>
              </tr>
            </thead>
            <tbody>
              {recentRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-slate-500 font-sans">
                    Tekan &ldquo;Mulai Rekam&rdquo; untuk mencatat data telemetri ke sesi &amp; IndexedDB.
                  </td>
                </tr>
              ) : (
                recentRows.map((r, i) => (
                  <tr key={`${r.timestamp}-${i}`} className="border-b border-slate-800/60 last:border-b-0">
                    <td className="px-3 py-2 text-slate-300">{r.timestamp.split(' ')[1]}</td>
                    <td className="px-3 py-2 text-blue-400">{r.voltage_v}</td>
                    <td className="px-3 py-2 text-emerald-400">{r.current_ma}</td>
                    <td className="px-3 py-2 text-amber-400">{r.power_mw}</td>
                    <td className="px-3 py-2 text-slate-200">
                      {r.az_deg}°/{r.rot_deg}°
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* IndexedDB Daily Retention Storage */}
      <section
        aria-labelledby="indexeddb-heading"
        className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="indexeddb-heading"
            className="text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            Penyimpanan Harian (IndexedDB)
          </h2>

          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={autoCleanEnabled}
              onChange={(e) => onToggleAutoClean(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-500"
            />
            <span>Auto-hapus &gt; 7 hari</span>
          </label>
        </div>

        <p
          className={`mb-3 text-xs ${
            autoCleanEnabled ? 'text-emerald-400' : 'text-amber-400'
          }`}
        >
          {retentionMessage}
        </p>

        <div className="mb-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExportAllDB}
            disabled={dbSummary.length === 0}
            className="min-h-[44px] rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            Ekspor Semua CSV
          </button>
          <button
            type="button"
            onClick={onDeleteTodayDB}
            disabled={dbSummary.length === 0}
            className="min-h-[44px] rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            Hapus Data Hari Ini
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#090d16]">
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="px-3 py-2 font-medium">Tanggal</th>
                <th className="px-3 py-2 font-medium">Sampel</th>
                <th className="px-3 py-2 font-medium">Ukuran</th>
                <th className="px-3 py-2 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {dbSummary.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-slate-500 font-sans">
                    Belum ada arsip harian tersimpan di IndexedDB.
                  </td>
                </tr>
              ) : (
                dbSummary.map((row) => (
                  <tr
                    key={row.dateKey}
                    className="border-b border-slate-800/60 last:border-b-0"
                  >
                    <td className="px-3 py-2 text-slate-200">{row.dateKey}</td>
                    <td className="px-3 py-2 text-slate-300">{row.count}</td>
                    <td className="px-3 py-2 text-slate-400">~{row.sizeKb} KB</td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onExportDateDB(row.dateKey)}
                          aria-label={`Ekspor CSV tanggal ${row.dateKey}`}
                          className="min-h-[32px] rounded bg-blue-600/20 px-2.5 py-1 text-[11px] font-medium text-blue-300 hover:bg-blue-600/35"
                        >
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDateDB(row.dateKey)}
                          aria-label={`Hapus data tanggal ${row.dateKey}`}
                          className="min-h-[32px] rounded bg-rose-600/20 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-600/35"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
