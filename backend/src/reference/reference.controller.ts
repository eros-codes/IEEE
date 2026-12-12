import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { toBigInt } from '../common/dto/common.dto';
import { badRequest } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { PrismaService } from '../prisma/prisma.service';
import { ActiveSortedDto, CityDto, FacultyMajorsDto, MajorDto, PatchNamedDto, SortedDto, SpecializationDto } from './reference.dto';

const nameOrder = [{ sortOrder: 'asc' as const }, { nameFa: 'asc' as const }];

/** Lists used by the signup/profile forms. Cache-friendly: they rarely change. */
@ApiTags('reference data')
@Public()
@Controller('reference')
export class ReferenceController {
  constructor(private prisma: PrismaService) {}

  @Get('provinces') provinces() {
    return this.prisma.province.findMany({ orderBy: nameOrder });
  }
  @Get('provinces/:id/cities') cities(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.prisma.city.findMany({ where: { provinceId: id }, orderBy: { nameFa: 'asc' } });
  }
  @Get('faculties') faculties() {
    return this.prisma.faculty.findMany({ where: { isActive: true }, orderBy: nameOrder });
  }
  /** Majors offered by a Tabriz faculty. */
  @Get('faculties/:id/majors') async facultyMajors(@Param('id', ParseBigIntPipe) id: bigint) {
    const rows = await this.prisma.facultyMajor.findMany({ where: { facultyId: id, major: { isActive: true } }, select: { major: true } });
    return rows.map((r) => r.major).sort((a, b) => a.nameFa.localeCompare(b.nameFa, 'fa'));
  }
  /** Full list, for students of other universities. */
  @Get('majors') majors() {
    return this.prisma.major.findMany({ where: { isActive: true }, orderBy: { nameFa: 'asc' } });
  }
  @Get('majors/:id/specializations') specs(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.prisma.specialization.findMany({ where: { majorId: id }, orderBy: nameOrder });
  }
  @Get('dormitories') dorms() {
    return this.prisma.dormitory.findMany({ where: { isActive: true }, orderBy: nameOrder });
  }
}

@ApiTags('admin · reference data')
@RequirePermission('settings.manage')
@Controller('admin/reference')
export class AdminReferenceController {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private log(me: AuthUser, action: string, entityType: string, entityId?: bigint, details?: Record<string, unknown>) {
    return this.audit.log({ actorId: me.id, action: `reference.${action}`, entityType, entityId, details });
  }

  // provinces
  @Post('provinces') async addProvince(@CurrentUser() me: AuthUser, @Body() d: SortedDto) {
    const r = await this.prisma.province.create({ data: d });
    await this.log(me, 'create', 'provinces', r.id, { ...d });
    return r;
  }
  @Patch('provinces/:id') editProvince(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    const { isActive, ...data } = d;
    return this.prisma.province.update({ where: { id }, data });
  }
  @Delete('provinces/:id') async delProvince(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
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

  // cities
  @Post('cities') addCity(@Body() d: CityDto) {
    return this.prisma.city.create({ data: d });
  }
  @Patch('cities/:id') editCity(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.prisma.city.update({ where: { id }, data: { nameFa: d.nameFa, nameEn: d.nameEn } });
  }
  @Delete('cities/:id') async delCity(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const people = await this.prisma.userResidence.count({ where: { cityId: id } });
    if (people) throw badRequest('in_use', `${people.toLocaleString('fa-IR')} کاربر این شهر را در پروفایل دارند`);
    await this.prisma.city.delete({ where: { id } });
    await this.log(me, 'delete', 'cities', id);
    return { ok: true };
  }

  // faculties (inactive ones disappear from forms but stay on old profiles)
  @Get('faculties') allFaculties() {
    return this.prisma.faculty.findMany({ orderBy: nameOrder, include: { facultyMajors: { select: { majorId: true } } } });
  }
  @Post('faculties') addFaculty(@Body() d: ActiveSortedDto) {
    return this.prisma.faculty.create({ data: d });
  }
  @Patch('faculties/:id') editFaculty(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.prisma.faculty.update({ where: { id }, data: d });
  }
  @Put('faculties/:id/majors') async setFacultyMajors(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: FacultyMajorsDto) {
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

  // majors
  @Get('majors') allMajors() {
    return this.prisma.major.findMany({ orderBy: { nameFa: 'asc' } });
  }
  @Post('majors') addMajor(@Body() d: MajorDto) {
    return this.prisma.major.create({ data: d });
  }
  @Patch('majors/:id') editMajor(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    const { sortOrder, ...data } = d;
    return this.prisma.major.update({ where: { id }, data });
  }

  // specializations
  @Post('specializations') addSpec(@Body() d: SpecializationDto) {
    return this.prisma.specialization.create({ data: d });
  }
  @Patch('specializations/:id') editSpec(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    const { isActive, ...data } = d;
    return this.prisma.specialization.update({ where: { id }, data });
  }
  @Delete('specializations/:id') async delSpec(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const people = await this.prisma.userEducation.count({ where: { specializationId: id } });
    if (people) throw badRequest('in_use', `${people.toLocaleString('fa-IR')} کاربر این گرایش را در پروفایل دارند`);
    await this.prisma.specialization.delete({ where: { id } });
    await this.log(me, 'delete', 'specializations', id);
    return { ok: true };
  }

  // dormitories
  @Get('dormitories') allDorms() {
    return this.prisma.dormitory.findMany({ orderBy: nameOrder });
  }
  @Post('dormitories') addDorm(@Body() d: ActiveSortedDto) {
    return this.prisma.dormitory.create({ data: d });
  }
  @Patch('dormitories/:id') editDorm(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.prisma.dormitory.update({ where: { id }, data: d });
  }
}
