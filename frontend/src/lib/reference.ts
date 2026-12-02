'use client';

import { useEffect, useState } from 'react';
import { api } from './api';
import type { City, Dormitory, Faculty, Major, Province, Specialization } from './types';

/** Lists for the sign-up / profile forms. They rarely change, so each is fetched once per page load. */
const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = api<T>(path);
    cache.set(path, p);
    p.catch(() => cache.delete(path)); // a failed request may be retried
  }
  return p;
}

export const ref = {
  provinces: () => load<Province[]>('/reference/provinces'),
  cities: (provinceId: string) => load<City[]>(`/reference/provinces/${provinceId}/cities`),
  faculties: () => load<Faculty[]>('/reference/faculties'),
  facultyMajors: (facultyId: string) => load<Major[]>(`/reference/faculties/${facultyId}/majors`),
  majors: () => load<Major[]>('/reference/majors'),
  specializations: (majorId: string) => load<Specialization[]>(`/reference/majors/${majorId}/specializations`),
  dormitories: () => load<Dormitory[]>('/reference/dormitories'),
};

/** `useList(() => ref.cities(id), [id])` → the list, [] while loading or when the key is missing. */
export function useList<T>(get: (() => Promise<T[]>) | null, deps: unknown[]): { items: T[]; loading: boolean; failed: boolean } {
  const [state, setState] = useState<{ items: T[]; loading: boolean; failed: boolean }>({ items: [], loading: !!get, failed: false });
  useEffect(() => {
    if (!get) {
      setState({ items: [], loading: false, failed: false });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, failed: false }));
    get()
      .then((items) => live && setState({ items, loading: false, failed: false }))
      .catch(() => live && setState({ items: [], loading: false, failed: true }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
