'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { apiKey } from './query';

/** Lists for the sign-up / profile forms (paths of GET /reference/…). */
export const REF = {
  provinces: '/reference/provinces',
  cities: (provinceId: string) => `/reference/provinces/${provinceId}/cities`,
  faculties: '/reference/faculties',
  facultyMajors: (facultyId: string) => `/reference/faculties/${facultyId}/majors`,
  majors: '/reference/majors',
  specializations: (majorId: string) => `/reference/majors/${majorId}/specializations`,
  dormitories: '/reference/dormitories',
} as const;

/**
 * `useList<City>(provinceId ? REF.cities(provinceId) : null)` → the list, [] while loading or when there is no path.
 * They rarely change, so each is fetched once per page load and shared by every form that asks.
 */
export function useList<T>(path: string | null): { items: T[]; loading: boolean; failed: boolean } {
  const q = useQuery({ queryKey: apiKey(path ?? ''), queryFn: ({ signal }) => api<T[]>(path!, { signal }), enabled: path !== null, staleTime: Infinity });
  return { items: q.data ?? [], loading: path !== null && q.isPending, failed: q.isError };
}
