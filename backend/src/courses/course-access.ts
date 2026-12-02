import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { forbidden, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

/**
 * courses.manage → every course. courses.manage_own → courses where my speaker profile is an instructor with can_edit.
 * Videos also need courses.upload_video, exams exams.manage_own, the student list courses.view_students
 * (all implied by courses.manage). Publishing a course needs courses.publish.
 */
@Injectable()
export class CourseAccess {
  constructor(private prisma: PrismaService) {}

  has(u: AuthUser, p: string) {
    return u.isSuperAdmin || u.permissions.includes(p);
  }
  isAdmin(u: AuthUser) {
    return this.has(u, 'courses.manage');
  }

  async mySpeakerId(u: AuthUser) {
    return (await this.prisma.speaker.findFirst({ where: { userId: u.id }, select: { id: true } }))?.id ?? null;
  }

  async canEdit(u: AuthUser, courseId: bigint) {
    if (this.isAdmin(u)) return true;
    if (!this.has(u, 'courses.manage_own')) return false;
    const sp = await this.mySpeakerId(u);
    if (!sp) return false;
    return !!(await this.prisma.courseInstructor.findFirst({ where: { courseId, speakerId: sp, canEdit: true } }));
  }

  async isInstructor(u: AuthUser, courseId: bigint) {
    const sp = await this.mySpeakerId(u);
    return !!sp && !!(await this.prisma.courseInstructor.findFirst({ where: { courseId, speakerId: sp } }));
  }

  /** Throws 404 / 403. `extra` = a permission an instructor also needs (admins pass anyway). */
  async assertEdit(u: AuthUser, courseId: bigint, extra?: string) {
    if (!(await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }))) throw notFound('course_not_found', 'دوره پیدا نشد');
    if (!(await this.canEdit(u, courseId))) throw forbidden();
    if (extra && !this.isAdmin(u) && !this.has(u, extra)) throw forbidden();
  }

  async assertViewStudents(u: AuthUser, courseId: bigint) {
    if (this.isAdmin(u)) return;
    if (!this.has(u, 'courses.view_students') || !(await this.isInstructor(u, courseId))) throw forbidden();
  }

  async manageableWhere(u: AuthUser) {
    if (this.isAdmin(u)) return {};
    const sp = await this.mySpeakerId(u);
    return sp ? { courseInstructors: { some: { speakerId: sp } } } : { id: -1n };
  }

  async courseOfLesson(lessonId: bigint) {
    const l = await this.prisma.courseLesson.findUnique({ where: { id: lessonId }, select: { section: { select: { courseId: true } } } });
    if (!l) throw notFound('lesson_not_found', 'درس پیدا نشد');
    return l.section.courseId;
  }
}
