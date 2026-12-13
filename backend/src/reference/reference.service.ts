import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { toBigInt } from '../common/dto/common.dto';
import { badRequest } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { ActiveSortedDto, CityDto, FacultyMajorsDto, MajorDto, PatchNamedDto, SortedDto, SpecializationDto } from './reference.dto';
export const nameOrder = [{ sortOrder: 'asc' as const }, { nameFa: 'asc' as const }];

@Injectable()
export class ReferenceService {
  constructor(private prisma: PrismaService) {}

  provinces() {
    return this.prisma.province.findMany({ orderBy: nameOrder });
  }

  cities(id: bigint) {
    return this.prisma.city.findMany({ where: { provinceId: id }, orderBy: { nameFa: 'asc' } });
  }

  faculties() {
    return this.prisma.faculty.findMany({ where: { isActive: true }, orderBy: nameOrder });
  }

  /** Majors offered by a Tabriz faculty. */
  async facultyMajors(id: bigint) {
    const rows = await this.prisma.facultyMajor.findMany({ where: { facultyId: id, major: { isActive: true } }, select: { major: true } });
    return rows.map((r) => r.major).sort((a, b) => a.nameFa.localeCompare(b.nameFa, 'fa'));
  }

  /** Full list, for students of other universities. */
  majors() {
    return this.prisma.major.findMany({ where: { isActive: true }, orderBy: { nameFa: 'asc' } });
  }

  specs(id: bigint) {
    return this.prisma.specialization.findMany({ where: { majorId: id }, orderBy: nameOrder });
  }

  dorms() {
    return this.prisma.dormitory.findMany({ where: { isActive: true }, orderBy: nameOrder });
  }
}

@Injectable()
export class AdminReferenceService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async addProvince(me: AuthUser, d: SortedDto) {
    const r = await this.prisma.province.create({ data: d });
    await this.log(me, 'create', 'provinces', r.id, { ...d });
    return r;
  }

  editProvince(id: bigint, d: PatchNamedDto) {
    const { isActive, ...data } = d;
    return this.prisma.province.update({ where: { id }, data });
  }

  async delProvince(me: AuthUser, id: bigint) {
    const [cities, people] = await Promise.all([this.prisma.city.count({ where: { provinceId: id } }), this.prisma.userResidence.count({ where: { provinceId: id } })]);
    if (cities || people)
      throw badRequest(
        'in_use',
        cities ? `این استان ${cities.toLocaleString('fa-IR')} شهر دارد؛ اول شهرهایش را حذف کنید` : `${people.toLocaleString('fa-IR')} کاربر این استان را در پروفایل دارند`,
      );
    await this.prisma.province.delete({ where: { id } });
    await this.log(me, 'delete', 'provinces', id);
    return { ok: true };
  }

  addCity(d: CityDto) {
    return this.prisma.city.create({ data: d });
  }

  editCity(id: bigint, d: PatchNamedDto) {
    return this.prisma.city.update({ where: { id }, data: { nameFa: d.nameFa, nameEn: d.nameEn } });
  }

  async delCity(me: AuthUser, id: bigint) {
    const people = await this.prisma.userResidence.count({ where: { cityId: id } });
    if (people) throw badRequest('in_use', `${people.toLocaleString('fa-IR')} کاربر این شهر را در پروفایل دارند`);
    await this.prisma.city.delete({ where: { id } });
    await this.log(me, 'delete', 'cities', id);
    return { ok: true };
  }

  allFaculties() {
    return this.prisma.faculty.findMany({ orderBy: nameOrder, include: { facultyMajors: { select: { majorId: true } } } });
  }

  addFaculty(d: ActiveSortedDto) {
    return this.prisma.faculty.create({ data: d });
  }

  editFaculty(id: bigint, d: PatchNamedDto) {
    return this.prisma.faculty.update({ where: { id }, data: d });
  }

  async setFacultyMajors(me: AuthUser, id: bigint, d: FacultyMajorsDto) {
    const ids = d.majorIds.map((x) => toBigInt(x, 'majorIds'));
    const found = await this.prisma.major.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw badRequest('unknown_major', 'یکی از رشته‌ها وجود ندارد');
    await this.prisma.$transaction([
      this.prisma.facultyMajor.deleteMany({ where: { facultyId: id, majorId: { notIn: ids } } }),
      this.prisma.facultyMajor.createMany({ data: ids.map((majorId) => ({ facultyId: id, majorId })), skipDuplicates: true }),
    ]);
    await this.log(me, 'faculty_majors', 'faculty_majors', id, { majorIds: d.majorIds });
    return { ok: true };
  }

  allMajors() {
    return this.prisma.major.findMany({ orderBy: { nameFa: 'asc' } });
  }

  addMajor(d: MajorDto) {
    return this.prisma.major.create({ data: d });
  }

  editMajor(id: bigint, d: PatchNamedDto) {
    const { sortOrder, ...data } = d;
    return this.prisma.major.update({ where: { id }, data });
  }

  addSpec(d: SpecializationDto) {
    return this.prisma.specialization.create({ data: d });
  }

  editSpec(id: bigint, d: PatchNamedDto) {
    const { isActive, ...data } = d;
    return this.prisma.specialization.update({ where: { id }, data });
  }

  async delSpec(me: AuthUser, id: bigint) {
    const people = await this.prisma.userEducation.count({ where: { specializationId: id } });
    if (people) throw badRequest('in_use', `${people.toLocaleString('fa-IR')} کاربر این گرایش را در پروفایل دارند`);
    await this.prisma.specialization.delete({ where: { id } });
    await this.log(me, 'delete', 'specializations', id);
    return { ok: true };
  }

  allDorms() {
    return this.prisma.dormitory.findMany({ orderBy: nameOrder });
  }

  addDorm(d: ActiveSortedDto) {
    return this.prisma.dormitory.create({ data: d });
  }

  editDorm(id: bigint, d: PatchNamedDto) {
    return this.prisma.dormitory.update({ where: { id }, data: d });
  }

  public log(me: AuthUser, action: string, entityType: string, entityId?: bigint, details?: Record<string, unknown>) {
    return this.audit.log({ actorId: me.id, action: `reference.${action}`, entityType, entityId, details });
  }
}
