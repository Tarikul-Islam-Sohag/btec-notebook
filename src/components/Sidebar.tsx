import type { AppTab } from '../types';
import { Icon } from './Icons';

interface SidebarProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  onQuickAdd: () => void;
  isAdmin: boolean;
  pendingCount: number;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'notes', label: 'Notes', icon: 'folder_open' },
  { id: 'community', label: 'Blood', icon: 'bloodtype' },
  { id: 'syllabus', label: 'Syllabus', icon: 'assignment' },
];

export function Sidebar({
  activeTab,
  onNavigate,
  onQuickAdd,
  isAdmin,
  pendingCount,
}: SidebarProps) {
  return (
    <aside className="hidden lg:flex w-60 shrink-0 flex-col justify-between py-2 px-1 gap-6">
      <div className="flex flex-col gap-6">
        {/* Brand Header */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 px-2 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
            <Icon name="menu_book" className="text-[20px]" filled />
          </span>
          <span className="flex flex-col min-w-0">
            <span className="font-headline font-bold text-[15px] text-[#0F172A] dark:text-[#FFFFFF] tracking-tight leading-tight">
              BTEC NOTEBOOK
            </span>
            <span className="font-mono text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              BUTEX Affiliated
            </span>
          </span>
        </button>

        {/* Quick Add File Button with 4 Dept Dots */}
        <button
          type="button"
          onClick={onQuickAdd}
          className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-card bg-white dark:bg-[#0A0A0A] border border-[#CBD5E1] dark:border-[#262626] text-[#0F172A] dark:text-[#FFFFFF] hover:border-primary dark:hover:border-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="flex items-center gap-2">
            <Icon name="add_circle" className="text-[19px] text-primary dark:text-[#B4C5FF]" />
            <span className="font-label text-sm font-semibold">Add File</span>
          </span>
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-dept-ae" />
            <span className="w-2 h-2 rounded-full bg-dept-wpe" />
            <span className="w-2 h-2 rounded-full bg-dept-ye" />
            <span className="w-2 h-2 rounded-full bg-dept-fe" />
          </span>
        </button>

        {/* Primary Navigation Links */}
        <nav aria-label="Primary Navigation" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl font-label text-sm font-semibold transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? 'bg-primary-container text-primary-on-container dark:bg-primary dark:text-[#EEEFFF]'
                    : 'text-[#475569] dark:text-[#A3A3A3] hover:bg-[#E2E8F0] dark:hover:bg-[#273549]'
                }`}
              >
                <Icon name={item.icon} className="text-[20px]" filled={active} />
                <span>{item.label}</span>
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl font-label text-sm font-semibold transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                activeTab === 'admin'
                  ? 'bg-primary-container text-primary-on-container dark:bg-primary dark:text-[#EEEFFF]'
                  : 'text-[#475569] dark:text-[#A3A3A3] hover:bg-[#E2E8F0] dark:hover:bg-[#273549]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon name="verified_user" className="text-[20px]" filled={activeTab === 'admin'} />
                <span>Admin Approval</span>
              </span>
              {pendingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-pastel-yellow text-on-pastel-yellow font-mono text-[11px] font-semibold tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          )}
        </nav>
      </div>

      {/* Minimal Footer Label */}
      <div className="px-4 text-xs text-[#475569] dark:text-[#94A3B8]">
        Barishal Textile Engineering College
      </div>
    </aside>
  );
}
