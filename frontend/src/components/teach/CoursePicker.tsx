'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import type { TeachCourse } from '@/lib/teaching';
import { Select } from '@/components/ui/Form';
import t from './teach.module.css';

/** The course a page is about, kept in `?course=` so a link or a reload lands on the same one. */
export function useCourseParam(courses: TeachCourse[] | undefined) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const wanted = params.get('course');
  const course = courses?.find((c) => c.id === wanted) ?? courses?.[0] ?? null;
  /** Changes some query parameters (null removes one) without adding a history entry for each keystroke. */
  const setQuery = useCallback(
    (next: Record<string, string | null>, push = false) => {
      const q = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) v === null || v === '' ? q.delete(k) : q.set(k, v);
      const url = q.size ? `${path}?${q}` : path;
      if (push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [params, path, router],
  );
  return { course, params, setQuery };
}

export function CoursePicker({ courses, value, onChange, children }: { courses: TeachCourse[]; value: string; onChange: (id: string) => void; children?: React.ReactNode }) {
  return (
    <div className={t.picker}>
      <label className="sr-only" htmlFor="course-pick">
        دوره
      </label>
      <Select id="course-pick" value={value} onChange={(e) => onChange(e.target.value)}>
        {courses.map((c) => (
          <option key={c.id} value={c.id}>
            {c.titleFa}
          </option>
        ))}
      </Select>
      {children}
    </div>
  );
}
