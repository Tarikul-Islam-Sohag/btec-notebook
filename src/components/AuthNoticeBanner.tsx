import { getStandaloneUrl } from '../firebase';
import { Icon } from './Icons';

interface AuthNoticeBannerProps {
  message: string;
  showOpenInBrowser: boolean;
  onDismiss: () => void;
}

export function AuthNoticeBanner({
  message,
  showOpenInBrowser,
  onDismiss,
}: AuthNoticeBannerProps) {
  return (
    <div
      role="alert"
      className="max-w-6xl mx-auto px-4 md:px-6 pt-3 btec-fade-up"
    >
      <div className="rounded-card bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-100">
          <Icon name="info" className="text-[18px] text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>{message}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {showOpenInBrowser && (
            <a
              href={getStandaloneUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="btec-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary text-white text-xs font-semibold hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>Open in Browser to Sign In</span>
              <Icon name="open_in_new" className="text-[14px]" />
            </a>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notice"
            className="btec-press w-8 h-8 rounded-full flex items-center justify-center text-amber-700 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        </div>
      </div>
    </div>
  );
}
