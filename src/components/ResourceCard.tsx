import type { Platform } from '../types';
import { formatDisplayDate } from '../types';
import { getResourcePastel } from '../lib/pastels';
import { recordRecentViewed } from '../lib/recentViewed';
import { openInAppPdf } from '../lib/openViewer';
import { formatPageLabel, resolvePageCount } from '../lib/pdfPageCount';
import { openReportPdf } from '../lib/openReport';
import { Icon } from './Icons';

interface ResourceCardProps {
  title: string;
  description?: string;
  subjectCode: string;
  platform: Platform;
  url: string;
  uploadDate: string;
  category?: string;
  pageCount?: number;
  pastelClass?: string;
  colorIndex?: number;
}

export function ResourceCard({
  title,
  description,
  subjectCode,
  platform,
  url,
  uploadDate,
  category,
  pageCount,
  pastelClass,
  colorIndex = 0,
}: ResourceCardProps) {
  const tone = pastelClass ?? getResourcePastel(colorIndex);
  const pageLabel = formatPageLabel(resolvePageCount(url, pageCount));

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        recordRecentViewed({
          title,
          subjectCode,
          platform,
          url,
          category,
          pageCount: resolvePageCount(url, pageCount),
        });
        if (openInAppPdf(title, url)) {
          e.preventDefault();
        }
      }}
      className={`pastel-card-lift h-full p-5 flex flex-col justify-between gap-4 ${tone}`}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-medium tabular-nums opacity-85">
          {formatDisplayDate(uploadDate)}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {pageLabel && (
            <span className="font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-white/90 dark:bg-[#000000]/70 text-[#0F172A] dark:text-[#E2E8F0]">
              {pageLabel}
            </span>
          )}
          <button
            type="button"
            title="Report PDF (remove / move / rename)"
            aria-label="Report PDF"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openReportPdf({
                title,
                url,
                subjectCode,
                category: (category as import('../types').ResourceCategory) || 'Class Notes',
              });
            }}
            className="w-7 h-7 inline-flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15 transition-colors opacity-75 hover:opacity-100"
          >
            <Icon name="flag" className="text-[16px]" />
          </button>
          <Icon name="open_in_new" className="text-[17px] opacity-80 shrink-0" />
        </div>
      </header>

      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-xs font-semibold tracking-tight opacity-90">
          {subjectCode}
        </span>
        <h3 className="font-headline font-semibold text-base leading-snug break-words">
          {title}
        </h3>
        {description && (
          <p className="font-body text-xs leading-relaxed opacity-85 line-clamp-2">
            {description}
          </p>
        )}
      </div>

      <footer className="flex items-center justify-between gap-2 pt-1">
        <span className="font-mono text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#000000]/80 text-[#0F172A] dark:text-[#FFFFFF] shrink-0">
          {platform === 'Drive' ? 'Google Drive' : 'Telegram'}
        </span>
        {category && (
          <span className="font-label text-[11px] font-semibold truncate opacity-90">
            {category}
          </span>
        )}
      </footer>
    </a>
  );
}
