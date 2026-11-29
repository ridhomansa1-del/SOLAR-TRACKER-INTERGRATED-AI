import React from 'react';
import { Code2, Radio, Wifi, X } from 'lucide-react';
import { ConnectionSource } from '../lib/trackerLogic';

interface ConnectionPanelProps {
  isOpen: boolean;
  onClose: () => void;
  connMode: 'server-relay' | 'direct-lan';
  onChangeConnMode: (mode: 'server-relay' | 'direct-lan') => void;
  connState: 'Connected' | 'Reconnecting' | 'Disconnected';
  esp32HardwareOnline: boolean;
  virtualSimEnabled: boolean;
  onToggleVirtualSim: (enabled: boolean) => void;
  directWsUrl: string;
  onChangeDirectWsUrl: (url: string) => void;
  onToggleDirectConnect: () => void;
  activeSource: ConnectionSource;
  onOpenCodeModal: () => void;
}

export const ConnectionPanel: React.FC<ConnectionPanelProps> = ({
  isOpen,
  onClose,
  connMode,
  onChangeConnMode,
  connState,
  esp32HardwareOnline,
  virtualSimEnabled,
  onToggleVirtualSim,
  directWsUrl,
  onChangeDirectWsUrl,
  onToggleDirectConnect,
  activeSource,
  onOpenCodeModal,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="conn-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-800 bg-[#111827] p-5 text-slate-100">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 id="conn-modal-title" className="text-base font-semibold">
              Koneksi &amp; Bridge ESP32
            </h2>
            <p className="text-xs text-slate-400">
              Pilih jalur WebSocket ke ESP32 atau aktifkan simulator virtual
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan koneksi"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode selector tabs */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-lg bg-[#090d16] p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => onChangeConnMode('server-relay')}
            className={`min-h-[40px] rounded-md px-3 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              connMode === 'server-relay'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Server Relay (HP/Cloud)</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeConnMode('direct-lan')}
            className={`min-h-[40px] rounded-md px-3 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              connMode === 'direct-lan'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            <span>Direct LAN (ws://IP:81)</span>
          </button>
        </div>

        {connMode === 'server-relay' ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-slate-800 bg-[#090d16] p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Status WebSocket Server</span>
                <span
                  className={
                    connState === 'Connected'
                      ? 'font-semibold text-emerald-400'
                      : 'font-semibold text-amber-400'
                  }
                >
                  {connState}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Perangkat ESP32 Fisik</span>
                <span
                  className={
                    esp32HardwareOnline
                      ? 'font-semibold text-emerald-400'
                      : 'text-slate-400'
                  }
                >
                  {esp32HardwareOnline
                    ? 'Terhubung ke /ws?role=esp32'
                    : 'Belum terhubung (menunggu ESP32)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Sumber Telemetri Aktif</span>
                <span className="font-mono text-amber-400">{activeSource}</span>
              </div>
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#090d16] px-3.5 py-2.5 text-xs">
              <div>
                <div className="font-semibold text-slate-200">
                  Mode Simulator Virtual ESP32
                </div>
                <div className="text-slate-400">
                  Jalankan fisika 4-LDR &amp; INA219 otomatis saat hardware belum dicolok
                </div>
              </div>
              <input
                type="checkbox"
                checked={virtualSimEnabled}
                onChange={(e) => onToggleVirtualSim(e.target.checked)}
                className="h-5 w-5 accent-amber-500"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="direct-ws-input"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Alamat WebSocket ESP32 Lokal (Port 81)
              </label>
              <div className="flex gap-2">
                <input
                  id="direct-ws-input"
                  type="text"
                  value={directWsUrl}
                  onChange={(e) => onChangeDirectWsUrl(e.target.value)}
                  placeholder="ws://192.168.4.1:81/"
                  className="min-h-[44px] flex-1 rounded-lg border border-slate-700 bg-[#090d16] px-3 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onToggleDirectConnect}
                  className="min-h-[44px] rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
                >
                  {connState === 'Connected' ? 'Putuskan' : 'Hubungkan'}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                Catatan: Koneksi langsung ke <code className="text-slate-300">ws://192.168.x.x:81/</code> hanya berjalan bila web dibuka lewat HTTP lokal (Wi-Fi yang sama dengan ESP32). Untuk akses dari HP via internet/HTTPS, gunakan mode <strong>Server Relay</strong>.
              </p>
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCodeModal();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Code2 className="h-4 w-4 text-amber-400" />
            <span>Lihat Program ESP32 (.ino)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-slate-800 px-4 text-xs font-semibold text-slate-100 hover:bg-slate-700"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
