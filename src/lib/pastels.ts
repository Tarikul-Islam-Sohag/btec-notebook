import type { DepartmentCode } from '../types';

export const DEPT_PASTEL: Record<DepartmentCode, string> = {
  AE: 'bg-pastel-blue text-on-pastel-blue dark:bg-[#111111] dark:text-blue-300 dark:border dark:border-[#2563EB]/40',
  WPE: 'bg-pastel-coral text-on-pastel-coral dark:bg-[#111111] dark:text-rose-300 dark:border dark:border-[#4C1D2A]',
  YE: 'bg-pastel-yellow text-on-pastel-yellow dark:bg-[#111111] dark:text-amber-300 dark:border dark:border-[#4A3410]',
  FE: 'bg-pastel-mint text-on-pastel-mint dark:bg-[#111111] dark:text-teal-300 dark:border dark:border-[#13403B]',
};

export const RESOURCE_PASTELS = [
  'bg-pastel-lime text-on-pastel-lime dark:bg-[#111111] dark:text-lime-300 dark:border dark:border-[#262626]',
  'bg-pastel-coral text-on-pastel-coral dark:bg-[#111111] dark:text-rose-300 dark:border dark:border-[#262626]',
  'bg-pastel-blue text-on-pastel-blue dark:bg-[#111111] dark:text-blue-300 dark:border dark:border-[#262626]',
  'bg-pastel-mint text-on-pastel-mint dark:bg-[#111111] dark:text-teal-300 dark:border dark:border-[#262626]',
  'bg-pastel-yellow text-on-pastel-yellow dark:bg-[#111111] dark:text-amber-300 dark:border dark:border-[#262626]',
];

export function getResourcePastel(index: number): string {
  return RESOURCE_PASTELS[Math.abs(index) % RESOURCE_PASTELS.length];
}
