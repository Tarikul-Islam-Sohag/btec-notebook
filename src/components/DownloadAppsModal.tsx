import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { DownloadIconAnim, type DownloadAnimState } from './DownloadIconAnim';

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
  versionName: '2.28.0',
  versionCode: 36,
  desktopVersion: '2.30.0',
  apkUrl: '/download/btec-notebook.apk',
  desktopUrl: '/download/BTEC-NOTEBOOK-Setup.exe',
};

export function DownloadAppsModal({ open, onClose }: DownloadAppsModalProps) {
  const [info, setInfo] = useState<VersionInfo>(DEFAULT_VERSION);
  const [dlStates, setDlStates] = useState<Record<'apk' | 'setup' | 'portable', DownloadAnimState>>({
    apk: 'idle',
    setup: 'idle',
    portable: 'idle',
  });
  const timersRef = useRef<Record<'apk' | 'setup' | 'portable', number[]>>({
    apk: [],
    setup: [],
    portable: [],
  });

  const triggerDownloadAnim = (key: 'apk' | 'setup' | 'portable') => {
    timersRef.current[key].forEach((id) => window.clearTimeout(id));
    setDlStates((prev) => ({ ...prev, [key]: 'downloading' }));
    const t1 = window.setTimeout(() => {
      setDlStates((prev) => ({ ...prev, [key]: 'done' }));
    }, 1100);
    const t2 = window.setTimeout(() => {
      setDlStates((prev) => ({ ...prev, [key]: 'idle' }));
    }, 3400);
    timersRef.current[key] = [t1, t2];
  };

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((ids) =>
        ids.forEach((id) => window.clearTimeout(id))
      );
      timersRef.current = { apk: [], setup: [], portable: [] };
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch(`/download/version.json?t=${Date.now()}`, { cache: 'no-cache' })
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
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4 btec-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-apps-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0A0A0A] border border-[#E2E8F0] dark:border-[#262626] shadow-2xl overflow-hidden btec-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white">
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
            className="btec-press w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Icon name="close" className="text-[18px]" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-3.5">
          {/* Android Card */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#141414] border border-[#E2E8F0] dark:border-[#262626]">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Icon name="android" className="text-[26px]" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-headline font-bold text-sm sm:text-base text-[#0F172A] dark:text-white">
                    Android App (APK)
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] font-semibold">
                    v{info.versionName}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] mt-0.5">
                  Android 7.0+ • ~23 MB • Built-in PDF reader & offline cache
                </p>
              </div>
            </div>
            <a
              href="/download/btec-notebook.apk"
              download="BTEC-NOTEBOOK.apk"
              onClick={() => triggerDownloadAnim('apk')}
              className={`btec-press group inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white font-label text-xs sm:text-sm font-semibold shrink-0 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                dlStates.apk === 'done'
                  ? 'bg-teal-600'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <DownloadIconAnim state={dlStates.apk} size={18} />
              <span>{dlStates.apk === 'done' ? 'Started' : dlStates.apk === 'downloading' ? 'Saving' : 'APK'}</span>
            </a>
          </div>

          {/* Windows Card */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#141414] border border-[#E2E8F0] dark:border-[#262626]">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                <Icon name="desktop_windows" className="text-[24px]" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-headline font-bold text-sm sm:text-base text-[#0F172A] dark:text-white">
                    Windows App (PC)
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 font-mono text-[10px] font-semibold">
                    v{info.desktopVersion || DEFAULT_VERSION.desktopVersion}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] mt-0.5">
                  Windows 10/11 (64-bit) • Installer or{' '}
                  <a
                    href="/download/BTEC-NOTEBOOK-Portable.exe"
                    download="BTEC-NOTEBOOK-Portable.exe"
                    onClick={() => triggerDownloadAnim('portable')}
                    className="inline-flex items-center gap-1 font-semibold text-primary dark:text-[#60A5FA] hover:underline"
                  >
                    <span>Portable (.exe)</span>
                    {dlStates.portable !== 'idle' && (
                      <DownloadIconAnim state={dlStates.portable} size={13} />
                    )}
                  </a>
                </p>
              </div>
            </div>
            <a
              href="/download/BTEC-NOTEBOOK-Setup.exe"
              download="BTEC-NOTEBOOK-Setup.exe"
              onClick={() => triggerDownloadAnim('setup')}
              className={`btec-press group inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-white font-label text-xs sm:text-sm font-semibold shrink-0 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                dlStates.setup === 'done'
                  ? 'bg-teal-600'
                  : 'bg-primary hover:bg-primary-hover'
              }`}
            >
              <DownloadIconAnim state={dlStates.setup} size={18} />
              <span>{dlStates.setup === 'done' ? 'Started' : dlStates.setup === 'downloading' ? 'Saving' : 'EXE'}</span>
            </a>
          </div>

          <p className="text-[11px] leading-relaxed text-[#64748B] dark:text-[#A3A3A3] px-1">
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
