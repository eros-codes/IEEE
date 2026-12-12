'use client';

import { useSearchParams } from 'next/navigation';
import type { TeachCourse } from '@/lib/teaching';
import { Select } from '@/components/ui/Form';
import t from './teach.module.css';
import { useSetQuery } from '@/lib/hooks';

/** The course a page is about, kept in `?course=` so a link or a reload lands on the same one. */
export function useCourseParam(courses: TeachCourse[] | undefined) {
  const params = useSearchParams();
  const wanted = params.get('course');
  const course = courses?.find((c) => c.id === wanted) ?? courses?.[0] ?? null;
  const setQuery = useSetQuery();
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
