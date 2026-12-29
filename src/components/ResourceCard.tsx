import type { Platform } from '../types';
import { formatDisplayDate } from '../types';
import { getResourcePastel } from '../lib/pastels';
import { recordRecentViewed } from '../lib/recentViewed';
import { openInAppPdf } from '../lib/openViewer';
import { Icon } from './Icons';

interface ResourceCardProps {
  title: string;
  description?: string;
  subjectCode: string;
  platform: Platform;
  url: string;
  uploadDate: string;
  category?: string;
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
  pastelClass,
  colorIndex = 0,
}: ResourceCardProps) {
  const tone = pastelClass ?? getResourcePastel(colorIndex);

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        recordRecentViewed({ title, subjectCode, platform, url, category });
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
        <Icon name="open_in_new" className="text-[18px] opacity-80 shrink-0" />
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
