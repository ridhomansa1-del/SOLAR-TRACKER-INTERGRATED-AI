/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Code2 } from 'lucide-react';
import { AiAssistantPanel } from './components/AiAssistantPanel';
import { ConnectionPanel } from './components/ConnectionPanel';
import { Esp32CodeModal } from './components/Esp32CodeModal';
import { LdrMatrixCard } from './components/LdrMatrixCard';
import { ChartPoint, LiveTelemetryChart } from './components/LiveTelemetryChart';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PowerTelemetryCard } from './components/PowerTelemetryCard';
import { RecordingState, SessionLoggerCard } from './components/SessionLoggerCard';
import { ServoControlPanel } from './components/ServoControlPanel';
import { ActiveTab, TopBar } from './components/TopBar';
import {
  deleteDateRowsDB,
  getAllRowsDB,
  getDBSummary,
  getRowsByDateDB,
  runAutoCleanupDB,
  saveRecordToDB,
} from './lib/indexedDbStorage';
import {
  ConnectionSource,
  DailyStorageSummary,
  SessionLogRow,
  TelemetryPacket,
  TrackerMode,
  clampAngle,
  getDateKey,
  recordsToCSV,
  telemetryToSessionRow,
} from './lib/trackerLogic';

const INITIAL_TELEMETRY: TelemetryPacket = {
  voltage: 5.84,
  current: 425.2,
  power: 2483.17,
  ldr: [2640, 2510, 2490, 2380],
  az: 90,
  rot: 90,
  mode: 'auto',
  source: 'virtual-sim',
};

function triggerCsvDownload(csvText: string, filename: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveTab>('all');
  const [telemetry, setTelemetry] = useState<TelemetryPacket>(INITIAL_TELEMETRY);
  const [peakPowerMw, setPeakPowerMw] = useState<number>(INITIAL_TELEMETRY.power);
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);

  // Connection states
  const [connMode, setConnMode] = useState<'server-relay' | 'direct-lan'>('server-relay');
  const [connState, setConnState] = useState<'Connected' | 'Reconnecting' | 'Disconnected'>('Reconnecting');
  const [esp32HardwareOnline, setEsp32HardwareOnline] = useState(false);
  const [virtualSimEnabled, setVirtualSimEnabled] = useState(true);
  const [directWsUrl, setDirectWsUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return 'ws://192.168.4.1:81/';
    return localStorage.getItem('solar_ws_url') || 'ws://192.168.4.1:81/';
  });
  const [directManualConnect, setDirectManualConnect] = useState(false);

  // Modals
  const [connModalOpen, setConnModalOpen] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);

  // Servo control local refs for 100ms throttle & drag guard
  const wsRef = useRef<WebSocket | null>(null);
  const lastSendTimeRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const lastDayKeyRef = useRef<string>(getDateKey(new Date()));

  // Recording & IndexedDB state
  const [recState, setRecState] = useState<RecordingState>('IDLE');
  const recStateRef = useRef<RecordingState>('IDLE');
  const [sessionLogs, setSessionLogs] = useState<SessionLogRow[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('solar_session_backup') || '[]');
    } catch {
      return [];
    }
  });
  const [dbSummary, setDbSummary] = useState<DailyStorageSummary[]>([]);
  const [autoCleanEnabled, setAutoCleanEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('solar_autoclean') !== 'false';
  });
  const [retentionMessage, setRetentionMessage] = useState<string>(
    'Retensi 7 hari aktif: data lama otomatis dibersihkan.',
  );

  useEffect(() => {
    recStateRef.current = recState;
  }, [recState]);

  const refreshSummary = useCallback(async () => {
    try {
      const summary = await getDBSummary();
      setDbSummary(summary);
    } catch {
      // IndexedDB unavailable
    }
  }, []);

  const executeAutoCleanup = useCallback(
    async (enabled: boolean) => {
      if (!enabled) {
        setRetentionMessage('Auto-hapus NONAKTIF: data lama disimpan permanen.');
        await refreshSummary();
        return;
      }
      try {
        const deleted = await runAutoCleanupDB(7);
        setRetentionMessage(
          `Retensi 7 hari aktif (${deleted} data lama dibersihkan).`,
        );
        await refreshSummary();
      } catch {
        setRetentionMessage('Penyimpanan IndexedDB siap digunakan.');
      }
    },
    [refreshSummary],
  );

  useEffect(() => {
    executeAutoCleanup(autoCleanEnabled);
  }, [autoCleanEnabled, executeAutoCleanup]);

  const handleIncomingTelemetry = useCallback(
    (pkt: TelemetryPacket) => {
      setTelemetry((prev) => ({
        ...pkt,
        az: isDraggingRef.current ? prev.az : pkt.az,
        rot: isDraggingRef.current ? prev.rot : pkt.rot,
        mode: isDraggingRef.current ? prev.mode : pkt.mode,
      }));
      setPeakPowerMw((prevPeak) => Math.max(prevPeak, pkt.power));

      const now = new Date();
      setChartPoints((prev) => {
        const next = [
          ...prev,
          {
            timeLabel: now.toLocaleTimeString('id-ID'),
            voltage: pkt.voltage,
            current: pkt.current,
            power: pkt.power,
          },
        ];
        return next.length > 30 ? next.slice(-30) : next;
      });

      const todayKey = getDateKey(now);
      if (todayKey !== lastDayKeyRef.current) {
        lastDayKeyRef.current = todayKey;
        executeAutoCleanup(autoCleanEnabled);
      }

      if (recStateRef.current === 'RECORDING') {
        const row = telemetryToSessionRow(pkt, now);
        setSessionLogs((prev) => {
          const updated = [...prev, row];
          if (updated.length <= 2000) {
            try {
              localStorage.setItem('solar_session_backup', JSON.stringify(updated));
            } catch {
              // Storage quota guard
            }
          }
          return updated;
        });
        saveRecordToDB(row)
          .then(() => refreshSummary())
          .catch(() => {});
      }
    },
    [autoCleanEnabled, executeAutoCleanup, refreshSummary],
  );

  // WebSocket lifecycle for Server Relay or Direct LAN
  useEffect(() => {
    if (connMode === 'direct-lan' && !directManualConnect) {
      setConnState('Disconnected');
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (cancelled) return;
      setConnState('Reconnecting');

      let targetUrl = '';
      if (connMode === 'server-relay') {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        targetUrl = `${proto}//${window.location.host}/ws?role=client`;
      } else {
        targetUrl = directWsUrl.trim();
        if (!targetUrl) {
          setConnState('Disconnected');
          return;
        }
      }

      const socket = new WebSocket(targetUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        if (!cancelled) setConnState('Connected');
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'server_status') {
            setEsp32HardwareOnline(Boolean(data.esp32Connected));
            setVirtualSimEnabled(Boolean(data.virtualSimEnabled));
            return;
          }
          if (typeof data.voltage === 'number' && typeof data.power === 'number') {
            handleIncomingTelemetry({
              voltage: Number(data.voltage),
              current: Number(data.current ?? 0),
              power: Number(data.power),
              ldr: Array.isArray(data.ldr)
                ? [
                    Number(data.ldr[0] ?? 0),
                    Number(data.ldr[1] ?? 0),
                    Number(data.ldr[2] ?? 0),
                    Number(data.ldr[3] ?? 0),
                  ]
                : [0, 0, 0, 0],
              az: clampAngle(Number(data.az ?? 90)),
              rot: clampAngle(Number(data.rot ?? 90)),
              mode: data.mode === 'manual' ? 'manual' : 'auto',
              source:
                connMode === 'direct-lan'
                  ? 'direct-lan'
                  : (data.source as ConnectionSource) || 'server-relay',
            });
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        const shouldReconnect =
          connMode === 'server-relay' || directManualConnect;
        setConnState(shouldReconnect ? 'Reconnecting' : 'Disconnected');
        if (shouldReconnect) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connMode, directManualConnect, directWsUrl, handleIncomingTelemetry]);

  const sendSocketCommand = (payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    } else if (connMode === 'server-relay') {
      fetch('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {});
    }
  };

  const handleControlAngles = (nextAz: number, nextRot: number) => {
    const az = clampAngle(nextAz);
    const rot = clampAngle(nextRot);
    setTelemetry((prev) => ({
      ...prev,
      mode: 'manual',
      az,
      rot,
    }));

    const now = Date.now();
    if (now - lastSendTimeRef.current < 100) return;
    lastSendTimeRef.current = now;
    sendSocketCommand({ cmd: 'control', mode: 'manual', az, rot });
  };

  const handleToggleMode = (nextMode: TrackerMode) => {
    setTelemetry((prev) => ({ ...prev, mode: nextMode }));
    sendSocketCommand({ cmd: 'mode', mode: nextMode });
  };

  const handleHome = () => {
    setTelemetry((prev) => ({ ...prev, mode: 'manual', az: 90, rot: 90 }));
    sendSocketCommand({ cmd: 'home' });
  };

  const handleToggleVirtualSim = async (enabled: boolean) => {
    setVirtualSimEnabled(enabled);
    try {
      await fetch('/api/simulator/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
    } catch {
      // Ignore network hiccup
    }
  };

  const activeSource: ConnectionSource =
    connMode === 'direct-lan'
      ? 'direct-lan'
      : esp32HardwareOnline
        ? 'server-relay'
        : 'virtual-sim';

  const sourceLabel =
    activeSource === 'direct-lan'
      ? 'Direct LAN'
      : activeSource === 'server-relay'
        ? 'ESP32 Live'
        : 'Virtual ESP32';

  // Responsive mobile view defaults to 'monitor' when desktop is 'all'
  const showMonitor =
    activeView === 'all' || activeView === 'monitor';
  const showControl =
    activeView === 'all' || activeView === 'control';
  const showLogs =
    activeView === 'all' || activeView === 'logs';
  const showAi =
    activeView === 'all' || activeView === 'ai';

  return (
    <div id="top" className="min-h-screen bg-[#090d16] text-slate-100 pb-20 md:pb-10">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        connState={connState}
        sourceLabel={sourceLabel}
        onOpenConnection={() => setConnModalOpen(true)}
        onOpenCodeModal={() => setCodeModalOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 lg:px-6 pt-5 space-y-5">
        {/* Compact System Strip (Mobile access to ESP32 Firmware + Telemetry Context) */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-slate-800/80 pb-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-slate-200 whitespace-nowrap">
              Dual-Axis Solar Tracker
            </span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span className="font-mono whitespace-nowrap">
              ESP32 + INA219 + 4×LDR + 2×Servo
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-400 whitespace-nowrap">
              {sourceLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCodeModalOpen(true)}
            className="md:hidden inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Program ESP32 (.ino)</span>
          </button>
        </div>

        {/* Asymmetric Telemetry & Control Grid */}
        {(showMonitor || showControl) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left / Primary Monitor Column */}
            {showMonitor && (
              <div
                className={`${
                  activeView === 'monitor' ? 'lg:col-span-12' : 'lg:col-span-7'
                } space-y-5`}
              >
                <PowerTelemetryCard
                  telemetry={telemetry}
                  peakPowerMw={peakPowerMw}
                />
                <LiveTelemetryChart points={chartPoints} />
                <LdrMatrixCard ldr={telemetry.ldr} />
              </div>
            )}

            {/* Right / Control + AI Column */}
            {showControl && (
              <div
                className={`${
                  activeView === 'control' ? 'lg:col-span-12' : 'lg:col-span-5'
                } space-y-5`}
              >
                <ServoControlPanel
                  mode={telemetry.mode}
                  az={telemetry.az}
                  rot={telemetry.rot}
                  onControlAngles={handleControlAngles}
                  onToggleMode={handleToggleMode}
                  onHome={handleHome}
                  isDraggingRef={isDraggingRef}
                />
                {activeView === 'all' && (
                  <AiAssistantPanel telemetry={telemetry} />
                )}
              </div>
            )}
          </div>
        )}

        {/* Dedicated AI View when selected directly */}
        {activeView === 'ai' && <AiAssistantPanel telemetry={telemetry} />}

        {/* Session Logging & IndexedDB Daily Retention */}
        {showLogs && (
          <SessionLoggerCard
            recState={recState}
            sessionLogs={sessionLogs}
            dbSummary={dbSummary}
            autoCleanEnabled={autoCleanEnabled}
            retentionMessage={retentionMessage}
            onStartRec={() => setRecState('RECORDING')}
            onPauseResumeRec={() =>
              setRecState((s) => (s === 'RECORDING' ? 'PAUSED' : 'RECORDING'))
            }
            onStopRec={() => {
              setRecState('STOPPED');
              refreshSummary();
            }}
            onClearRec={() => {
              setSessionLogs([]);
              localStorage.removeItem('solar_session_backup');
            }}
            onDownloadSessionCSV={() =>
              triggerCsvDownload(
                recordsToCSV(sessionLogs),
                `solar_session_${Date.now()}.csv`,
              )
            }
            onToggleAutoClean={(enabled) => {
              setAutoCleanEnabled(enabled);
              localStorage.setItem('solar_autoclean', String(enabled));
            }}
            onExportAllDB={async () => {
              const rows = await getAllRowsDB();
              triggerCsvDownload(
                recordsToCSV(rows),
                `solar_all_${getDateKey(new Date())}.csv`,
              );
            }}
            onExportDateDB={async (dateKey) => {
              const rows = await getRowsByDateDB(dateKey);
              triggerCsvDownload(recordsToCSV(rows), `solar_${dateKey}.csv`);
            }}
            onDeleteDateDB={async (dateKey) => {
              await deleteDateRowsDB(dateKey);
              await refreshSummary();
            }}
            onDeleteTodayDB={async () => {
              await deleteDateRowsDB(getDateKey(new Date()));
              await refreshSummary();
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation */}
      <MobileBottomNav activeTab={activeView} onSelectTab={setActiveView} />

      {/* Modals */}
      <ConnectionPanel
        isOpen={connModalOpen}
        onClose={() => setConnModalOpen(false)}
        connMode={connMode}
        onChangeConnMode={(m) => setConnMode(m)}
        connState={connState}
        esp32HardwareOnline={esp32HardwareOnline}
        virtualSimEnabled={virtualSimEnabled}
        onToggleVirtualSim={handleToggleVirtualSim}
        directWsUrl={directWsUrl}
        onChangeDirectWsUrl={(url) => {
          setDirectWsUrl(url);
          localStorage.setItem('solar_ws_url', url);
        }}
        onToggleDirectConnect={() => setDirectManualConnect((v) => !v)}
        activeSource={activeSource}
        onOpenCodeModal={() => setCodeModalOpen(true)}
      />

      <Esp32CodeModal
        isOpen={codeModalOpen}
        onClose={() => setCodeModalOpen(false)}
      />
    </div>
  );
}
