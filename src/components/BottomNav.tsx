import type { AppTab } from '../types';
import { Icon } from './Icons';

interface BottomNavProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
}

const ITEMS: { id: AppTab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'notes', label: 'Notes', icon: 'folder_open' },
  { id: 'community', label: 'Blood', icon: 'bloodtype' },
  { id: 'syllabus', label: 'Syllabus', icon: 'assignment' },
];

export function BottomNav({ activeTab, onNavigate }: BottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#0A0A0A]/95 backdrop-blur-md border-t border-[#CBD5E1] dark:border-[#262626]/70 px-2 pt-1.5 pb-safe"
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
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active
                  ? 'text-primary-on-container dark:text-[#B4C5FF]'
                  : 'text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              <span
                className={`px-4 py-1 rounded-full flex items-center justify-center transition-colors ${
                  active ? 'bg-primary-container dark:bg-primary/30' : ''
                }`}
              >
                <Icon name={item.icon} className="text-[20px]" filled={active} />
              </span>
              <span className={`text-[11px] leading-tight font-label ${active ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
