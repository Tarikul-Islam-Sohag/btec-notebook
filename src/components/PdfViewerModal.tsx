import { Icon } from './Icons';

interface PdfViewerModalProps {
  title: string;
  embedUrl: string;
  externalUrl: string;
  onClose: () => void;
}

export function PdfViewerModal({ title, embedUrl, externalUrl, onClose }: PdfViewerModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-black/80 backdrop-blur-sm p-2 sm:p-5"
    >
      <div className="flex-1 flex flex-col bg-white dark:bg-[#0A0A0A] border border-[#CBD5E1] dark:border-[#262626] rounded-card overflow-hidden">
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#CBD5E1] dark:border-[#262626]">
          <div className="flex items-center gap-2 min-w-0">
            <Icon name="picture_as_pdf" className="text-[22px] text-primary shrink-0" />
            <h2 className="font-headline font-bold text-sm sm:text-base text-[#0F172A] dark:text-[#FFFFFF] truncate">
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary dark:text-blue-400 font-label text-xs font-semibold hover:bg-primary/20 transition-colors"
            >
              <Icon name="open_in_new" className="text-[16px]" />
              <span className="hidden sm:inline">Open in Drive</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF reader"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F1F5F9] dark:bg-[#1F1F1F] text-[#0F172A] dark:text-[#FFFFFF] hover:bg-[#E2E8F0] dark:hover:bg-[#262626] transition-colors"
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        </header>

        <iframe
          src={embedUrl}
          title={title}
          className="w-full flex-1 bg-white"
        />
      </div>
    </div>
  );
}
