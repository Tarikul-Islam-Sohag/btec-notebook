import type { FormEvent } from 'react';
import type { User } from 'firebase/auth';
import type { AppTab } from '../types';
import { GoogleLogo, Icon } from './Icons';

interface CanvasHeaderProps {
  title: string;
  searchPlaceholder: string;
  searchValue: string;
  onSearchChange: (val: string) => void;
  user: User | null;
  isAdmin: boolean;
  pendingCount: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onNavigate: (tab: AppTab) => void;
  signingIn: boolean;
}

export function CanvasHeader({
  title,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  user,
  isAdmin,
  pendingCount,
  darkMode,
  onToggleDarkMode,
  onSignIn,
  onSignOut,
  onNavigate,
  signingIn,
}: CanvasHeaderProps) {
  function handleSubmit(e: FormEvent) {
    e.preventDefault();
  }

  return (
    <header className="flex flex-col gap-3 pb-4 border-b border-[#CBD5E1] dark:border-[#262626]/70">
      {/* Row 1: Title + Right Controls */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="lg:hidden w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0"
            aria-label="Go to Home"
          >
            <Icon name="menu_book" className="text-[18px]" filled />
          </button>
          <h1 className="font-headline font-bold text-xl sm:text-2xl uppercase tracking-tight text-[#0F172A] dark:text-[#FFFFFF] truncate">
            {title}
          </h1>
        </div>

        {/* Desktop Search Pill */}
        <form
          role="search"
          onSubmit={handleSubmit}
          className="hidden md:flex flex-1 max-w-md items-center gap-2 px-4 py-2 rounded-full bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] focus-within:border-primary dark:focus-within:border-blue-400 transition-colors"
        >
          <Icon name="search" className="text-[18px] text-[#64748B] dark:text-[#94A3B8] shrink-0" />
          <input
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full bg-transparent border-0 p-0 text-sm text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-0"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          )}
        </form>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              aria-label="Admin Approval"
              className="lg:hidden relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-pastel-yellow text-on-pastel-yellow dark:bg-amber-950/70 dark:text-amber-200 transition-colors"
            >
              <Icon name="verified_user" className="text-[18px]" filled />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#F8FAFC] dark:bg-[#141414] text-[#475569] dark:text-[#A3A3A3] hover:bg-[#E2E8F0] dark:hover:bg-[#262626] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Icon name={darkMode ? 'light_mode' : 'dark_mode'} className="text-[19px]" />
          </button>

          {user ? (
            <div className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-full bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626]">
              {isAdmin ? (
                <span className="inline-flex items-center gap-1 pl-1 text-xs font-semibold text-primary dark:text-[#B4C5FF]">
                  <Icon name="verified_user" className="text-[16px]" filled />
                  <span className="hidden sm:inline">Admin (Google)</span>
                </span>
              ) : user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center">
                  {(user.displayName || 'U').charAt(0).toUpperCase()}
                </span>
              )}
              {!isAdmin && (
                <span className="hidden sm:inline text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF] max-w-[100px] truncate pr-1">
                  {user.displayName?.split(' ')[0] || 'Signed in'}
                </span>
              )}
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[#475569] dark:text-[#A3A3A3] hover:bg-[#E2E8F0] dark:hover:bg-[#262626] hover:text-error transition-colors"
              >
                <Icon name="logout" className="text-[15px]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] text-[#0F172A] dark:text-[#FFFFFF] font-label text-xs font-semibold hover:border-primary dark:hover:border-blue-400 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <GoogleLogo className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">
                {signingIn ? 'Signing in...' : 'Sign in with Google'}
              </span>
              <span className="sm:hidden">{signingIn ? '...' : 'Sign in'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Mobile Search Pill */}
      <form
        role="search"
        onSubmit={handleSubmit}
        className="flex md:hidden items-center gap-2 px-4 py-2 rounded-full bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] focus-within:border-primary transition-colors"
      >
        <Icon name="search" className="text-[18px] text-[#64748B] dark:text-[#94A3B8] shrink-0" />
        <input
          type="search"
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full bg-transparent border-0 p-0 text-sm text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-0"
        />
        {searchValue && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="text-[#64748B]"
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        )}
      </form>
    </header>
  );
}
