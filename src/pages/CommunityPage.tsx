import { useMemo, useState, type CSSProperties } from 'react';
import type {
  BloodDonor,
  BloodGroup,
  CommunityTab,
  LabReportItem,
  Subject,
} from '../types';
import { BLOOD_GROUPS, sanitizeTelHref } from '../types';
import { Icon } from '../components/Icons';

interface CommunityPageProps {
  initialTab?: CommunityTab;
  bloodDonors: BloodDonor[];
  labReports?: LabReportItem[];
  subjects?: Subject[];
  searchQuery: string;
  loading: boolean;
}

export function CommunityPage({
  bloodDonors,
  searchQuery,
  loading,
}: CommunityPageProps) {
  const [bloodGroupFilter, setBloodGroupFilter] = useState<BloodGroup | 'ALL'>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');

  const q = searchQuery.trim().toLowerCase();

  const locations = useMemo(() => {
    return Array.from(
      new Set(bloodDonors.map((d) => (d.location ?? '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [bloodDonors]);

  const effectiveLocation =
    locationFilter !== 'ALL' && !locations.includes(locationFilter) ? 'ALL' : locationFilter;

  const filteredDonors = useMemo(() => {
    return bloodDonors.filter((d) => {
      if (bloodGroupFilter !== 'ALL' && d.bloodGroup !== bloodGroupFilter) return false;
      if (effectiveLocation !== 'ALL' && (d.location ?? '').trim() !== effectiveLocation) {
        return false;
      }
      if (q) {
        const hay = `${d.name ?? ''} ${d.location ?? ''} ${d.department ?? ''} ${d.bloodGroup ?? ''} batch ${d.batch ?? ''} ${d.contactNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bloodDonors, bloodGroupFilter, effectiveLocation, q]);

  const hasActiveFilters = bloodGroupFilter !== 'ALL' || effectiveLocation !== 'ALL';

  return (
    <div className="flex flex-col gap-5 btec-fade-in">
      <div className="btec-fade-up">
        <h2 className="font-headline font-bold text-xl text-[#0F172A] dark:text-white">
          Blood Donors
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] mt-0.5">
          Read-only donor directory — tap Call to contact directly.
        </p>
      </div>

      {bloodDonors.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 btec-fade-up">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Blood group">
            {(['ALL', ...BLOOD_GROUPS] as const).map((bg) => {
              const active = bloodGroupFilter === bg;
              return (
                <button
                  key={bg}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBloodGroupFilter(bg)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-full font-label text-xs font-semibold transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-primary text-white'
                      : 'bg-[#F8FAFC] dark:bg-[#141414] border border-[#CBD5E1] dark:border-[#262626] text-[#0F172A] dark:text-white hover:border-primary'
                  }`}
                >
                  {bg === 'ALL' ? 'All Groups' : bg}
                </button>
              );
            })}
          </div>

          {locations.length > 0 && (
            <select
              aria-label="Filter by location"
              value={effectiveLocation}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="min-h-[36px] rounded-full border border-[#CBD5E1] dark:border-[#262626] bg-[#F8FAFC] dark:bg-[#141414] px-4 py-1.5 font-label text-xs font-semibold text-[#0F172A] dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="ALL">All Locations</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-card btec-skeleton border border-[#E2E8F0]/60 dark:border-[#262626]"
            />
          ))}
        </div>
      ) : filteredDonors.length === 0 ? (
        <div className="rounded-card bg-[#F8FAFC] dark:bg-[#111111] border border-[#CBD5E1] dark:border-[#262626] p-10 text-center flex flex-col items-center gap-2.5 btec-fade-up">
          <Icon name="bloodtype" className="text-[32px] text-[#64748B] dark:text-[#A3A3A3]" />
          <p className="font-headline font-semibold text-sm text-[#0F172A] dark:text-white">
            {bloodDonors.length === 0 ? 'No donors added yet' : 'No matching donors'}
          </p>
          <p className="text-xs text-[#64748B] dark:text-[#A3A3A3]">
            {bloodDonors.length === 0
              ? 'Verified donor entries will appear here once added.'
              : 'Try another blood group or location filter.'}
          </p>
          {bloodDonors.length > 0 && hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setBloodGroupFilter('ALL');
                setLocationFilter('ALL');
              }}
              className="mt-1 min-h-[36px] px-4 py-1.5 rounded-full bg-primary text-white font-label text-xs font-semibold hover:bg-primary-hover transition-colors btec-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDonors.map((donor, idx) => {
            const telHref = sanitizeTelHref(donor.contactNumber ?? '');
            const validTel = telHref.length > 4;
            return (
              <div
                key={donor.id}
                style={{ '--i': Math.min(idx, 8) } as CSSProperties}
                className="rounded-card bg-white dark:bg-[#111111] border border-[#E2E8F0] dark:border-[#262626] p-4 flex items-center gap-3.5 btec-stagger"
              >
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center font-headline font-extrabold text-base shrink-0">
                  {donor.bloodGroup}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-headline font-bold text-sm text-[#0F172A] dark:text-white truncate">
                    {donor.name}
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-[#A3A3A3] truncate">
                    {donor.department} • Batch {donor.batch}
                    {donor.location ? ` • ${donor.location}` : ''}
                  </p>
                  <p className="font-mono text-xs mt-1 flex flex-wrap items-center gap-1.5 text-[#0F172A] dark:text-white">
                    <span
                      aria-label={donor.available ? 'Available' : 'Unavailable'}
                      title={donor.available ? 'Available' : 'Unavailable'}
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        donor.available ? 'bg-green-500' : 'bg-neutral-400'
                      }`}
                    />
                    <span className="truncate">{donor.contactNumber || 'No number'}</span>
                    <span
                      className={`text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${
                        donor.available
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
                      }`}
                    >
                      {donor.available ? 'Available' : 'Unavailable'}
                    </span>
                  </p>
                </div>
                {validTel ? (
                  <a
                    href={telHref}
                    aria-label={`Call ${donor.name || 'donor'}`}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-primary/10 dark:bg-[#2563EB]/20 text-primary dark:text-[#60A5FA] font-label text-xs font-bold hover:bg-primary/20 dark:hover:bg-[#2563EB]/30 transition-colors btec-press shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Icon name="call" className="text-[16px]" />
                    <span>Call</span>
                  </a>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-full bg-neutral-200/70 dark:bg-neutral-800 text-neutral-500 font-label text-xs font-bold shrink-0 cursor-not-allowed"
                  >
                    <Icon name="call" className="text-[16px]" />
                    <span>N/A</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
