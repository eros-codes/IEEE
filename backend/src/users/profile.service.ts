import { Injectable, Logger } from '@nestjs/common';
import { badRequest, conflict } from '../common/errors';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PiiService } from '../common/pii.service';
import { PUBLIC_USER } from '../auth/auth.service';
import { ImagesService } from '../storage/images.service';
import { StorageService, checkUpload } from '../storage/storage.service';
import { EducationDto, ResidenceDto, UpdateProfileDto } from './users.dto';

const named = { select: { id: true, nameFa: true, nameEn: true } };

/** A specialization (گرایش) is chosen only from a master's on; associate and bachelor students have none. */
export const withSpecialization = (degreeLevel: string | null | undefined) => degreeLevel === 'master' || degreeLevel === 'phd';

@Injectable()
export class ProfileService {
  private log = new Logger('Profile');
  constructor(
    private prisma: PrismaService,
    private pii: PiiService,
    private storage: StorageService,
    private images: ImagesService,
  ) {}

  /** New profile picture: checked (size, real type), re-encoded by ImagesService; the old file is removed. */
  async setAvatar(userId: bigint, file: Express.Multer.File | undefined) {
    await checkUpload('avatar', file);
    const stored = await this.images.avatar(file!.buffer);
    return this.replaceAvatar(userId, stored.url);
  }

  removeAvatar(userId: bigint) {
    return this.replaceAvatar(userId, null);
  }

  private async replaceAvatar(userId: bigint, avatarUrl: string | null) {
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarUrl: true } });
    await this.prisma.user.update({ where: { id: userId }, data: { avatarUrl, updatedAt: new Date() } });
    const old = this.storage.keyFromUrl(before.avatarUrl);
    if (old) await this.storage.remove(old).catch(() => undefined);
    return { avatarUrl };
  }

  /**
   * A value that no longer decrypts (PII_KEY changed, or the row was edited by hand) shows as empty instead of
   * failing the whole profile; the user can enter it again. The failure is logged so the key problem gets noticed.
   */
  private open(field: 'national_code' | 'foreign_id', stored: string | null, userId: bigint) {
    try {
      return this.pii.decrypt(field, stored);
    } catch (e) {
      this.log.error(`could not decrypt ${field} of user ${userId}: ${(e as Error).message} — check PII_KEY`);
      return null;
    }
  }

  async get(userId: bigint) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        ...PUBLIC_USER,
        nationalCodeEnc: true,
        foreignIdEnc: true,
        birthDate: true,
        userEducation: { include: { faculty: named, major: named, specialization: named } },
        userResidence: { include: { province: named, city: named, dormitory: named } },
      },
    });
    const { userEducation, userResidence, nationalCodeEnc, foreignIdEnc, ...rest } = u;
    const user = { ...rest, nationalCode: this.open('national_code', nationalCodeEnc, userId), foreignId: this.open('foreign_id', foreignIdEnc, userId) };
    return { user, education: userEducation, residence: userResidence };
  }

  async update(userId: bigint, dto: UpdateProfileDto) {
    if (dto.nationalCode && dto.foreignId) throw badRequest('one_id_only', 'یا کد ملی وارد کنید یا شمارهٔ اتباع، نه هر دو');
    const { nationalCode, foreignId, ...plain } = dto;
    const data: Prisma.UserUpdateInput = { ...plain, updatedAt: new Date() };
    // setting one identity number clears the other (DB check users_one_identity)
    if (nationalCode !== undefined) {
      const n = this.pii.seal('national_code', nationalCode);
      Object.assign(data, { nationalCodeEnc: n.enc, nationalCodeHash: n.hash });
      if (nationalCode) Object.assign(data, { foreignIdEnc: null, foreignIdHash: null });
    }
    if (foreignId !== undefined) {
      const f = this.pii.seal('foreign_id', foreignId === null ? null : foreignId.toUpperCase());
      Object.assign(data, { foreignIdEnc: f.enc, foreignIdHash: f.hash });
      if (foreignId) Object.assign(data, { nationalCodeEnc: null, nationalCodeHash: null });
    }
    if (dto.birthDate && (dto.birthDate > new Date() || dto.birthDate < new Date('1930-01-01'))) throw badRequest('bad_birth_date', 'تاریخ تولد معتبر نیست');
    try {
      await this.prisma.user.update({ where: { id: userId }, data });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw conflict('id_taken', 'این کد ملی / شماره قبلاً برای حساب دیگری ثبت شده است');
      throw e;
    }
    return this.get(userId);
  }

  /** Field rules depend on studentStatus; fields that don't apply are cleared (a specialization below a master's too). */
  async setEducation(userId: bigint, d: EducationDto, byAdmin = false) {
    // fixed at the membership's approval: elections decide who votes by it
    const cur = await this.prisma.userEducation.findUnique({ where: { userId } });
    if (cur?.verifiedAt && !byAdmin) {
      const same = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '');
      if (
        !same(cur.studentStatus, d.studentStatus) ||
        !same(cur.facultyId, d.facultyId) ||
        !same(cur.majorId, d.majorId) ||
        !same(cur.entryYear, d.entryYear) ||
        !same(cur.studentId, d.studentId)
      )
        throw badRequest('education_locked', 'اطلاعات تحصیلی بعد از تأیید عضویت فقط با درخواست از مدیر سایت تغییر می‌کند', { field: 'studentStatus' });
    }
    const need = (ok: unknown, field: string, msg: string) => {
      if (ok === undefined || ok === null || ok === '') throw badRequest('education_invalid', msg, { field });
    };
    let data: Omit<Prisma.UserEducationUncheckedCreateInput, 'userId'>;
    if (d.studentStatus === 'tabriz') {
      need(d.facultyId, 'facultyId', 'دانشکده را انتخاب کنید');
      need(d.majorId, 'majorId', 'رشته را انتخاب کنید');
      need(d.degreeLevel, 'degreeLevel', 'مقطع را انتخاب کنید');
      need(d.studentId, 'studentId', 'کد دانشجویی را وارد کنید');
      const fm = await this.prisma.facultyMajor.findUnique({ where: { facultyId_majorId: { facultyId: d.facultyId!, majorId: d.majorId! } } });
      if (!fm) throw badRequest('education_invalid', 'این رشته در این دانشکده نیست', { field: 'majorId' });
      data = {
        studentStatus: d.studentStatus,
        facultyId: d.facultyId!,
        majorId: d.majorId!,
        specializationId: withSpecialization(d.degreeLevel) ? (d.specializationId ?? null) : null,
        degreeLevel: d.degreeLevel!,
        studentId: d.studentId!,
        entryYear: d.entryYear ?? null,
        universityName: null,
        facultyName: null,
        lastDegree: null,
      };
    } else if (d.studentStatus === 'other_university') {
      need(d.universityName, 'universityName', 'نام دانشگاه را وارد کنید');
      need(d.facultyName, 'facultyName', 'نام دانشکده را وارد کنید');
      need(d.majorId, 'majorId', 'رشته را انتخاب کنید');
      need(d.degreeLevel, 'degreeLevel', 'مقطع را انتخاب کنید');
      need(d.studentId, 'studentId', 'کد دانشجویی را وارد کنید');
      data = {
        studentStatus: d.studentStatus,
        universityName: d.universityName!,
        facultyName: d.facultyName!,
        majorId: d.majorId!,
        specializationId: withSpecialization(d.degreeLevel) ? (d.specializationId ?? null) : null,
        degreeLevel: d.degreeLevel!,
        studentId: d.studentId!,
        entryYear: d.entryYear ?? null,
        facultyId: null,
        lastDegree: null,
      };
    } else {
      need(d.lastDegree, 'lastDegree', 'آخرین مدرک تحصیلی را انتخاب کنید');
      data = {
        studentStatus: d.studentStatus,
        lastDegree: d.lastDegree!,
        majorId: null,
        specializationId: null,
        universityName: null,
        facultyId: null,
        facultyName: null,
        degreeLevel: null,
        studentId: null,
        entryYear: null,
      };
    }
    if (data.majorId) {
      const m = await this.prisma.major.findUnique({ where: { id: data.majorId as bigint }, select: { isActive: true } });
      if (!m?.isActive) throw badRequest('education_invalid', 'رشته معتبر نیست', { field: 'majorId' });
    }
    if (data.specializationId) {
      const s = await this.prisma.specialization.findUnique({ where: { id: data.specializationId as bigint }, select: { majorId: true } });
      if (!s || s.majorId !== data.majorId) throw badRequest('education_invalid', 'این گرایش متعلق به این رشته نیست', { field: 'specializationId' });
    }
    await this.prisma.userEducation.upsert({ where: { userId }, create: { userId, ...data }, update: { ...data, updatedAt: new Date() } });
    // an admin's correction counts as reviewed
    if (byAdmin) await this.prisma.userEducation.update({ where: { userId }, data: { verifiedAt: new Date() } });
    // student ↔ non-student changes which residence fields are valid
    const res = await this.prisma.userResidence.findUnique({ where: { userId } });
    if (res && (d.studentStatus === 'not_student') !== (res.residency === null)) {
      await this.prisma.userResidence.delete({ where: { userId } });
    }
    await this.refreshCompleted(userId);
    return this.get(userId);
  }

  async setResidence(userId: bigint, d: ResidenceDto) {
    const edu = await this.prisma.userEducation.findUnique({ where: { userId }, select: { studentStatus: true } });
    if (!edu) throw badRequest('education_first', 'ابتدا اطلاعات تحصیلی را تکمیل کنید');
    const city = await this.prisma.city.findUnique({ where: { id: d.cityId }, select: { provinceId: true } });
    if (!city || city.provinceId !== d.provinceId) throw badRequest('residence_invalid', 'این شهر متعلق به این استان نیست', { field: 'cityId' });
    const bad = (field: string, msg: string) => badRequest('residence_invalid', msg, { field });

    const base = { provinceId: d.provinceId, cityId: d.cityId };
    let data: Omit<Prisma.UserResidenceUncheckedCreateInput, 'userId'>;
    const withAddress = () => {
      if (!d.address) throw bad('address', 'نشانی را وارد کنید');
      if (!d.postalCode) throw bad('postalCode', 'کد پستی را وارد کنید');
      return { address: d.address, postalCode: d.postalCode, dormitoryId: null, dormitoryOther: null, poBox: null };
    };
    if (edu.studentStatus === 'not_student') {
      data = { ...base, residency: null, ...withAddress() };
    } else {
      if (!d.residency) throw bad('residency', 'بومی یا غیربومی بودن را مشخص کنید');
      if (d.residency === 'native') data = { ...base, residency: 'native', ...withAddress() };
      else {
        if (!d.dormitoryId && !d.dormitoryOther) throw bad('dormitoryId', 'خوابگاه را انتخاب کنید');
        if (d.dormitoryId) {
          const dorm = await this.prisma.dormitory.findUnique({ where: { id: d.dormitoryId }, select: { isActive: true } });
          if (!dorm?.isActive) throw bad('dormitoryId', 'خوابگاه معتبر نیست');
        }
        // DB check: a dormitory, plus a postal code or a PO box
        if (!d.postalCode && !d.poBox) throw bad('poBox', 'کد صندوق پستی یا کد پستی را وارد کنید');
        data = {
          ...base,
          residency: 'non_native',
          dormitoryId: d.dormitoryId ?? null,
          dormitoryOther: d.dormitoryId ? null : d.dormitoryOther!,
          poBox: d.poBox ?? null,
          postalCode: d.postalCode ?? null,
          address: null,
        };
      }
    }
    await this.prisma.userResidence.upsert({ where: { userId }, create: { userId, ...data }, update: { ...data, updatedAt: new Date() } });
    await this.refreshCompleted(userId);
    return this.get(userId);
  }

  /**
   * profile_completed_at: sign-up is done once the education exists (cleared if it goes). The identity number, birth
   * date and residence are asked only when applying for membership (MembershipsService.apply checks them).
   */
  async refreshCompleted(userId: bigint) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { profileCompletedAt: true, userEducation: { select: { id: true } } } });
    const complete = !!u.userEducation;
    if (complete && !u.profileCompletedAt) await this.prisma.user.update({ where: { id: userId }, data: { profileCompletedAt: new Date() } });
    if (!complete && u.profileCompletedAt) await this.prisma.user.update({ where: { id: userId }, data: { profileCompletedAt: null } });
  }
}
