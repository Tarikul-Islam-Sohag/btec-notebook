import { useEffect, useState } from 'react';
import type { Platform, ResourceCategory } from '../types';
import { detectFileKind, formatCategoryLabel, formatDisplayDate, type DepartmentCode } from '../types';
import { getResourcePastel } from '../lib/pastels';
import { recordRecentViewed } from '../lib/recentViewed';
import { openInAppPdf } from '../lib/openViewer';
import { openReportPdf } from '../lib/openReport';
import {
  formatPageLabel,
  resolvePageCount,
  saveCachedPageCount,
  subscribePageCountDetected,
} from '../lib/pdfPageCount';
import { Icon } from './Icons';

interface ResourceCardProps {
  resourceId?: string;
  department?: DepartmentCode;
  level?: number;
  term?: number;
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

// Lightweight global queue so desktop auto-probes page counts without flooding Google Drive
const probeQueue: Array<() => Promise<void>> = [];
const queuedUrls = new Set<string>();
let activeProbes = 0;
const MAX_CONCURRENT_PROBES = 3;

function enqueuePageCountProbe(url: string) {
  if (
    queuedUrls.has(url) ||
    typeof window === 'undefined' ||
    typeof window.btecDesktop?.getPdfPageCount !== 'function'
  ) {
    return;
  }
  queuedUrls.add(url);
  probeQueue.push(async () => {
    try {
      const res = await window.btecDesktop!.getPdfPageCount!({ url });
      if (res?.ok && typeof res.pageCount === 'number' && res.pageCount > 0) {
        saveCachedPageCount(url, res.pageCount);
      }
    } catch {
      // silent background probe failure
    }
  });
  drainProbeQueue();
}

function drainProbeQueue() {
  while (activeProbes < MAX_CONCURRENT_PROBES && probeQueue.length > 0) {
    const job = probeQueue.shift()!;
    activeProbes++;
    void job().finally(() => {
      activeProbes--;
      drainProbeQueue();
    });
  }
}

export function ResourceCard({
  resourceId,
  department,
  level,
  term,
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
  const [liveCount, setLiveCount] = useState<number | undefined>(() =>
    resolvePageCount(url, pageCount)
  );

  useEffect(() => {
    const resolved = resolvePageCount(url, pageCount);
    setLiveCount(resolved);
    const kind = detectFileKind(description, title);
    if (!resolved && kind === 'PDF' && /^https:\/\/drive\.google\.com\//i.test(url)) {
      enqueuePageCountProbe(url);
    }
  }, [url, pageCount, description, title]);

  useEffect(() => {
    return subscribePageCountDetected((detail) => {
      const myDrive = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/)?.[1] || url.match(/[?&]id=([a-zA-Z0-9_-]{10,})/)?.[1];
      if (detail.pageCount > 0 && (detail.url === url || (myDrive && detail.driveId === myDrive))) {
        setLiveCount(detail.pageCount);
      }
    });
  }, [url]);

  const pageLabel = formatPageLabel(liveCount);
  const fileKind = detectFileKind(description, title);

  return (
    <article
      className={`relative pastel-card-lift btec-press h-full p-5 flex flex-col justify-between gap-4 ${tone}`}
    >
      <header className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-medium tabular-nums opacity-85">
          {formatDisplayDate(uploadDate)}
        </span>
        <div className="relative z-10 flex items-center gap-0.5 shrink-0 -my-2 -mr-1.5">
          <button
            type="button"
            title="Report PDF (remove / move / rename)"
            aria-label={`Report ${title}`}
            onClick={() => {
              openReportPdf({
                resourceId,
                department,
                level,
                term,
                title,
                url,
                subjectCode,
                category: (category as ResourceCategory) || 'Class Notes',
              });
            }}
            className="btec-press w-10 h-10 inline-flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/15 transition-colors opacity-75 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Icon name="flag" className="text-[17px]" />
          </button>
          <span
            aria-hidden="true"
            className="w-7 h-7 inline-flex items-center justify-center pointer-events-none"
          >
            <Icon name="open_in_new" className="text-[17px] opacity-80 shrink-0" />
          </span>
        </div>
      </header>

      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-xs font-semibold tracking-tight opacity-90">
          {subjectCode}
        </span>
        <h3 className="font-headline font-semibold text-base leading-snug break-words">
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
                pageCount: liveCount,
              });
              if (openInAppPdf(title, url)) {
                e.preventDefault();
              }
            }}
            className="after:content-[''] after:absolute after:inset-0 after:z-0 after:rounded-card focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary"
          >
            {title}
          </a>
        </h3>
        {description && (
          <p className="font-body text-xs leading-relaxed opacity-85 line-clamp-2">
            {description}
          </p>
        )}
      </div>

      <footer className="flex items-center justify-between gap-2 pt-1">
        <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#000000]/80 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 tabular-nums">
          {pageLabel ?? fileKind}
        </span>
        {category && (
          <span className="font-label text-[11px] font-semibold truncate opacity-90">
            {formatCategoryLabel(category)}
          </span>
        )}
      </footer>
    </article>
  );
}
