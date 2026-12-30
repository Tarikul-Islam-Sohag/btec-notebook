import { useEffect, useState } from 'react';
import { Icon } from './Icons';

interface VersionInfo {
  versionName: string;
  versionCode: number;
  desktopVersion?: string;
  apkUrl?: string;
  desktopUrl?: string;
  changelog?: string;
}

interface DownloadAppsModalProps {
  open: boolean;
  onClose: () => void;
}

const DEFAULT_VERSION: VersionInfo = {
  versionName: '2.17.1',
  versionCode: 25,
  desktopVersion: '2.13.0',
  apkUrl: '/download/btec-notebook.apk',
  desktopUrl: 'https://github.com/Tarikul-Islam-Sohag/btec-notebook/releases/latest',
};

export function DownloadAppsModal({ open, onClose }: DownloadAppsModalProps) {
  const [info, setInfo] = useState<VersionInfo>(DEFAULT_VERSION);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/download/version.json', { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: VersionInfo | null) => {
        if (active && data) {
          setInfo({
            versionName: data.versionName || DEFAULT_VERSION.versionName,
            versionCode: data.versionCode || DEFAULT_VERSION.versionCode,
            desktopVersion: data.desktopVersion || DEFAULT_VERSION.desktopVersion,
            apkUrl: '/download/btec-notebook.apk',
            desktopUrl: data.desktopUrl || DEFAULT_VERSION.desktopUrl,
          });
        }
      })
      .catch(() => {
        // Fallback to default version info
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-apps-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] dark:from-[#1E3A8A] dark:to-[#172554] text-white">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Icon name="install_mobile" className="text-[22px]" />
            </span>
            <div>
              <h2 id="download-apps-title" className="font-headline font-bold text-lg leading-tight">
                Download BTEC NOTEBOOK
              </h2>
              <p className="text-xs text-white/85">
                Native Android & Windows apps — free, no ads
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
          >
            <Icon name="close" className="text-[18px]" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-3.5">
          {/* Android Card */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Icon name="android" className="text-[26px]" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-headline font-bold text-sm sm:text-base text-[#0F172A] dark:text-white">
                    Android App (APK)
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] font-semibold">
                    v{info.versionName}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#9CA3AF] mt-0.5">
                  Android 7.0+ • ~15 MB • Built-in PDF reader & offline cache
                </p>
              </div>
            </div>
            <a
              href="/download/btec-notebook.apk"
              download="BTEC-NOTEBOOK.apk"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-label text-xs sm:text-sm font-semibold shrink-0 shadow-sm transition-colors"
            >
              <Icon name="download" className="text-[18px]" />
              <span>APK</span>
            </a>
          </div>

          {/* Windows Card */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#18181B] border border-[#E2E8F0] dark:border-[#27272A]">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                <Icon name="desktop_windows" className="text-[24px]" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-headline font-bold text-sm sm:text-base text-[#0F172A] dark:text-white">
                    Windows App (PC)
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 font-mono text-[10px] font-semibold">
                    v{info.desktopVersion || '2.13.0'}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#9CA3AF] mt-0.5">
                  Windows 10/11 (64-bit) • Installer or{' '}
                  <a
                    href="/download/BTEC-NOTEBOOK-Portable.exe"
                    download="BTEC-NOTEBOOK-Portable.exe"
                    className="font-semibold text-brand-blue dark:text-[#93C5FD] hover:underline"
                  >
                    Portable (.exe)
                  </a>
                </p>
              </div>
            </div>
            <a
              href="/download/BTEC-NOTEBOOK-Setup.exe"
              download="BTEC-NOTEBOOK-Setup.exe"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-blue hover:bg-brand-purple text-white font-label text-xs sm:text-sm font-semibold shrink-0 shadow-sm transition-colors"
            >
              <Icon name="download" className="text-[18px]" />
              <span>EXE</span>
            </a>
          </div>

          <p className="text-[11px] leading-relaxed text-[#64748B] dark:text-[#9CA3AF] px-1">
            Tip: On Android, allow &ldquo;Install unknown apps&rdquo; if prompted. On Windows, click{' '}
            <strong className="text-[#0F172A] dark:text-white">EXE</strong> to download the installer
            directly (if Windows SmartScreen warns for an unsigned app, click{' '}
            <strong className="text-[#0F172A] dark:text-white">More info → Run anyway</strong>).
          </p>
        </div>
      </div>
    </div>
  );
}
