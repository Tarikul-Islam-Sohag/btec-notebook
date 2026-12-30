import type { FormEvent } from 'react';
import type { User } from 'firebase/auth';
import type { AppTab } from '../types';
import { isRunningAsApp } from '../lib/appEnv';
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
  onOpenDownloads: () => void;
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
  onOpenDownloads,
  signingIn,
}: CanvasHeaderProps) {
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = e.currentTarget.querySelector('input');
    if (input instanceof HTMLInputElement) input.blur();
  }

  return (
    <header className="flex flex-col gap-2.5 sm:gap-3 px-3 py-3 sm:px-5 sm:py-4 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-sm">
      {/* Row 1: Title + Right Controls */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="btec-press lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            aria-label="Go to Home"
          >
            <Icon name="menu_book" className="text-[17px] sm:text-[19px]" filled />
          </button>
          <div className="min-w-0 flex-1 overflow-hidden">
            <h1 className="font-headline font-extrabold text-[13px] sm:text-xl uppercase tracking-tight text-white truncate leading-tight">
              {title}
            </h1>
            <p className="text-[11px] font-semibold text-white/95 truncate">
              Hello, {user?.displayName || 'Student'}
            </p>
            <p className="font-mono text-[9.5px] sm:text-[10px] font-medium text-white/80 tracking-wide truncate">
              AE • WPE • YE • FE
            </p>
          </div>
        </div>

        {/* Desktop Search Pill */}
        <form
          role="search"
          onSubmit={handleSubmit}
          className="hidden md:flex flex-1 max-w-md items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#0A0A0A] dark:border dark:border-[#262626] text-[#0F172A] dark:text-white shadow-sm focus-within:ring-2 focus-within:ring-white/60 transition-shadow"
        >
          <Icon name="search" className="text-[18px] text-[#64748B] dark:text-[#A3A3A3] shrink-0" />
          <input
            type="search"
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchValue) {
                e.preventDefault();
                onSearchChange('');
              }
            }}
            className="w-full bg-transparent border-0 p-0 text-sm text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:ring-0"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="btec-press p-0.5 rounded-full text-[#64748B] dark:text-[#A3A3A3] hover:text-[#0F172A] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          )}
        </form>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              aria-label="Admin Panel"
              className="btec-press lg:hidden relative inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Icon name="verified_user" className="text-[17px] sm:text-[18px]" filled />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-[#0F172A] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          )}

          {!isRunningAsApp() && (
            <button
              type="button"
              onClick={onOpenDownloads}
              aria-label="Download Android & Windows apps"
              title="Download BTEC NOTEBOOK App (Android & Windows)"
              className="btec-press btec-cta-shine inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-9 sm:px-3.5 rounded-full bg-white hover:bg-[#EFF6FF] text-[#1D4ED8] shadow-md ring-2 ring-white/35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
            >
              <Icon name="download" className="text-[18px]" filled />
              <span className="hidden sm:inline font-label text-xs font-extrabold tracking-tight whitespace-nowrap">
                Get App
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="btec-press inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <Icon name={darkMode ? 'light_mode' : 'dark_mode'} className="text-[18px] sm:text-[19px]" />
          </button>

          {user ? (
            <div className="inline-flex items-center gap-1 sm:gap-1.5 pl-1 pr-1 py-1 rounded-full bg-white/20 backdrop-blur-sm border border-white/25 text-white">
              {isAdmin ? (
                <span className="inline-flex items-center gap-1 pl-1 text-xs font-semibold text-white">
                  <Icon name="verified_user" className="text-[15px]" filled />
                  <span className="hidden sm:inline">Admin</span>
                </span>
              ) : user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-white text-brand-purple text-[11px] font-bold flex items-center justify-center">
                  {(user.displayName || 'U').charAt(0).toUpperCase()}
                </span>
              )}
              {!isAdmin && (
                <span className="hidden sm:inline text-xs font-semibold text-white max-w-[90px] truncate pr-0.5">
                  {user.displayName?.split(' ')[0] || 'Signed in'}
                </span>
              )}
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="btec-press inline-flex items-center justify-center w-6 h-6 rounded-full text-white/90 hover:bg-white/25 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <Icon name="logout" className="text-[15px]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              aria-label="Sign in with Google"
              className="btec-press inline-flex items-center gap-1.5 px-2.5 sm:px-4 h-8 sm:h-9 rounded-full bg-white text-[#0F172A] font-label text-[11px] sm:text-xs font-semibold shadow-sm hover:bg-white/95 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <GoogleLogo className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline">
                {signingIn ? 'Signing in...' : 'Sign in with Google'}
              </span>
              <span className="sm:hidden">{signingIn ? '...' : 'Login'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Mobile Search Pill */}
      <form
        role="search"
        onSubmit={handleSubmit}
        className="flex md:hidden items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-[#0A0A0A] dark:border dark:border-[#262626] text-[#0F172A] dark:text-white shadow-sm focus-within:ring-2 focus-within:ring-white/60 transition-shadow"
      >
        <Icon name="search" className="text-[18px] text-[#64748B] dark:text-[#A3A3A3] shrink-0" />
        <input
          type="search"
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && searchValue) {
              e.preventDefault();
              onSearchChange('');
            }
          }}
          className="w-full bg-transparent border-0 p-0 text-sm text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-[#A3A3A3] focus:outline-none focus:ring-0"
        />
        {searchValue && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="btec-press p-0.5 rounded-full text-[#64748B] dark:text-[#A3A3A3] hover:text-[#0F172A] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        )}
      </form>
    </header>
  );
}
