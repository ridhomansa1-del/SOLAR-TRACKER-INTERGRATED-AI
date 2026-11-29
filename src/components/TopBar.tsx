import React from 'react';

export type ActiveTab = 'all' | 'monitor' | 'control' | 'logs' | 'ai';

interface TopBarProps {
  activeView: ActiveTab;
  onSelectView: (view: ActiveTab) => void;
  connState: 'Connected' | 'Reconnecting' | 'Disconnected';
  sourceLabel: string;
  onOpenConnection: () => void;
  onOpenCodeModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onSelectView,
  connState,
  sourceLabel,
  onOpenConnection,
  onOpenCodeModal,
}) => {
  const statusGlyph =
    connState === 'Connected'
      ? '● Terhubung'
      : connState === 'Reconnecting'
        ? '▲ Menyambung'
        : '■ Terputus';

  const statusTone =
    connState === 'Connected'
      ? 'text-emerald-400'
      : connState === 'Reconnecting'
        ? 'text-amber-400'
        : 'text-rose-400';

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'all', label: 'Semua Panel' },
    { id: 'monitor', label: 'Telemetri' },
    { id: 'control', label: 'Kontrol Servo' },
    { id: 'logs', label: 'Log & CSV' },
    { id: 'ai', label: 'AI Asisten' },
  ];

  return (
    <header className="sticky top-0 z-30 h-12 md:h-14 border-b border-slate-800 bg-[#090d16]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 md:gap-8 px-4 lg:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectView('all');
          }}
          className="text-base md:text-lg font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          HelioTrack ESP32
        </a>

        {/* Zone 2: Concise single-line desktop navigation */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'border-amber-500 text-slate-100'
                    : 'border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenCodeModal}
            className="py-1 border-b-2 border-transparent hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            Kode ESP32
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenConnection}
            aria-label={`Pengaturan koneksi (${statusGlyph}, ${sourceLabel})`}
            className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[36px] md:min-h-[40px]"
          >
            <span className={statusTone}>{statusGlyph}</span>
            <span className="hidden sm:inline text-slate-400">·</span>
            <span className="hidden sm:inline text-slate-300">{sourceLabel}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
