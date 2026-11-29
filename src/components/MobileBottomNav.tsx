import React from 'react';
import { Activity, Bot, Database, Sliders } from 'lucide-react';
import { ActiveTab } from './TopBar';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const effectiveTab = activeTab === 'all' ? 'monitor' : activeTab;

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'monitor', label: 'Monitor', Icon: Activity },
    { id: 'control', label: 'Kontrol', Icon: Sliders },
    { id: 'logs', label: 'Log Data', Icon: Database },
    { id: 'ai', label: 'AI Asisten', Icon: Bot },
  ];

  return (
    <nav
      aria-label="Navigasi seluler"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-slate-800 bg-[#090d16]/95 backdrop-blur-md"
    >
      <div className="grid h-full grid-cols-4 items-center">
        {tabs.map(({ id, label, Icon }) => {
          const isActive = effectiveTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                isActive ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
