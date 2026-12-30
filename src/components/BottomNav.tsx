import type { AppTab } from '../types';
import { Icon } from './Icons';

interface BottomNavProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
}

const ITEMS: { id: AppTab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'notes', label: 'Notes', icon: 'description' },
  { id: 'saved', label: 'Pinned', icon: 'bookmark' },
  { id: 'community', label: 'Blood', icon: 'bloodtype' },
];

export function BottomNav({ activeTab, onNavigate }: BottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#000000]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#262626]/80 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
        {ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={`btec-press flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active
                  ? 'text-brand-purple dark:text-[#60A5FA]'
                  : 'text-[#474556] dark:text-[#A3A3A3] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              <span
                className={`px-4 py-1 rounded-full flex items-center justify-center transition-colors ${
                  active ? 'bg-card-lavender dark:bg-[#2563EB]/30' : ''
                }`}
              >
                <Icon name={item.icon} className="text-[21px]" filled={active} />
              </span>
              <span className={`text-[11px] leading-tight font-label ${active ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
