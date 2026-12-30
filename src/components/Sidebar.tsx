import type { AppTab } from '../types';
import { isRunningAsApp } from '../lib/appEnv';
import { Icon } from './Icons';

interface SidebarProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  onQuickAdd: () => void;
  onOpenDownloads: () => void;
  isAdmin: boolean;
  pendingCount: number;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'notes', label: 'Notes', icon: 'description' },
  { id: 'saved', label: 'Pinned', icon: 'bookmark' },
  { id: 'questionbank', label: 'Questionbank', icon: 'quiz' },
  { id: 'syllabus', label: 'Syllabus', icon: 'menu_book' },
  { id: 'community', label: 'Blood', icon: 'bloodtype' },
];

export function Sidebar({
  activeTab,
  onNavigate,
  onQuickAdd,
  onOpenDownloads,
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
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] dark:from-[#1E3A8A] dark:to-[#172554] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Icon name="menu_book" className="text-[20px]" filled />
          </span>
          <span className="flex flex-col min-w-0">
            <span className="font-headline font-extrabold text-[15px] text-[#0F172A] dark:text-[#FFFFFF] tracking-tight leading-tight">
              BTEC NOTEBOOK
            </span>
            <span className="font-mono text-[11px] font-medium text-[#64748B] dark:text-[#9CA3AF]">
              BUTEX Affiliated
            </span>
          </span>
        </button>

        {/* Quick Add File Button with 4 Dept Dots */}
        <button
          type="button"
          onClick={onQuickAdd}
          className="w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-card bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] text-[#0F172A] dark:text-[#FFFFFF] hover:border-brand-purple dark:hover:border-[#60A5FA] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="flex items-center gap-2">
            <Icon name="add_circle" className="text-[19px] text-brand-purple dark:text-[#60A5FA]" />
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
                    ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] dark:from-[#1E3A8A] dark:to-[#172554] text-white shadow-sm'
                    : 'text-[#475569] dark:text-[#A3A3A3] hover:bg-card-lavender/70 dark:hover:bg-[#0F172A]'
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
                <span>Admin Panel</span>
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

      {/* Download Apps & Footer Label */}
      <div className="flex flex-col gap-3">
        {!isRunningAsApp() && (
          <button
            type="button"
            onClick={onOpenDownloads}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-card-lavender/70 dark:bg-[#18181B] border border-brand-purple/20 dark:border-[#27272A] hover:border-brand-purple/50 transition-colors text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] dark:from-[#1E3A8A] dark:to-[#172554] text-white flex items-center justify-center shrink-0">
                <Icon name="download" className="text-[18px]" />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-label text-xs font-bold text-[#0F172A] dark:text-white leading-tight">
                  Download Apps
                </span>
                <span className="font-mono text-[10px] text-[#64748B] dark:text-[#9CA3AF] truncate">
                  Android & Windows
                </span>
              </span>
            </span>
            <Icon name="chevron_right" className="text-[18px] text-[#64748B] dark:text-[#9CA3AF] shrink-0" />
          </button>
        )}

        <div className="px-3 text-xs text-[#475569] dark:text-[#94A3B8]">
          Barishal Textile Engineering College
        </div>
      </div>
    </aside>
  );
}
