import { type AdminCourse } from '@/lib/teaching';

export const VIDEO_MAX = 4 * 1024 ** 3;
export const ATTACH_MAX = 100 * 1024 ** 2;
export let seq = 0;
export const key = () => `n${++seq}`;

export interface LessonDraft {
  key: string;
  id?: string;
  titleFa: string;
  titleEn: string | null;
  descriptionFa: string;
  descriptionEn: string | null;
  isFreePreview: boolean;
}
export interface SectionDraft {
  key: string;
  id?: string;
  titleFa: string;
  titleEn: string | null;
  lessons: LessonDraft[];
}

export const toTree = (c: AdminCourse): SectionDraft[] =>
  c.courseSections.map((s) => ({
    key: `s${s.id}`,
    id: s.id,
    titleFa: s.titleFa,
    titleEn: s.titleEn,
    lessons: s.courseLessons.map((l) => ({
      key: `l${l.id}`,
      id: l.id,
      titleFa: l.titleFa,
      titleEn: l.titleEn,
      descriptionFa: l.descriptionFa ?? '',
      descriptionEn: l.descriptionEn,
      isFreePreview: l.isFreePreview,
    })),
  }));
