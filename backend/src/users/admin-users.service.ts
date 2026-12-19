import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PUBLIC_USER } from '../auth/auth.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { PiiService } from '../common/pii.service';
import { normalizeIranMobile, toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { PrivateStorage, StorageService } from '../storage/storage.service';
import { ProfileService } from './profile.service';
import { AdminUsersQuery, EducationDto, SetActiveDto } from './users.dto';

@Injectable()
export class AdminUsersService {
  constructor(
    private prisma: PrismaService,
    private pii: PiiService,
    private profile: ProfileService,
    private audit: AuditService,
    private rbac: RbacService,
    private storage: StorageService,
    private files: PrivateStorage,
  ) {}

  async list(q: AdminUsersQuery) {
    const and: Prisma.UserWhereInput[] = [];
    if (q.q) {
      const s = toLatinDigits(q.q.trim());
      const phone = normalizeIranMobile(s);
      and.push({
        OR: [
          { firstNameFa: { contains: s } },
          { lastNameFa: { contains: s } },
          { email: { contains: s, mode: 'insensitive' } },
          { phone: { contains: phone ?? s } },
          ...(/^\d{10}$/.test(s) ? [{ nationalCodeHash: this.pii.blindIndex('national_code', s) }] : []),
          { foreignIdHash: this.pii.blindIndex('foreign_id', s.toUpperCase()) },
          { userEducation: { studentId: s } },
        ],
      });
    }
    if (q.role) and.push({ userRoles: { some: { role: { roleKey: q.role }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } } });
    if (q.membership === 'none') and.push({ membership: { is: null } });
    else if (q.membership) and.push({ membership: { is: { status: q.membership } } });
    if (q.active !== undefined) and.push({ isActive: q.active });
    if (q.staff) and.push({ userRoles: { some: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } } });
    const where: Prisma.UserWhereInput = { AND: and };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        select: {
          ...PUBLIC_USER,
          lastLoginAt: true,
          membership: { select: { status: true } },
          userRoles: { select: { expiresAt: true, role: { select: { roleKey: true, nameFa: true } } } },
          userEducation: { select: { studentStatus: true, studentId: true, major: { select: { nameFa: true } } } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return paged(items, total, q);
  }

  async one(id: bigint) {
    const [p, roles, membership] = await Promise.all([
      this.profile.get(id),
      this.prisma.userRole.findMany({ where: { userId: id }, select: { expiresAt: true, grantedAt: true, role: { select: { roleKey: true, nameFa: true } } } }),
      this.prisma.membership.findUnique({ where: { userId: id } }),
    ]);
    return { ...p, roles, membership };
  }

  async setEducation(me: AuthUser, id: bigint, dto: EducationDto) {
    const r = await this.profile.setEducation(id, dto, true);
    await this.audit.log({ actorId: me.id, action: 'user.education', entityType: 'users', entityId: id });
    return r;
  }

  /** Deactivating signs the user out everywhere. */
  async setActive(me: AuthUser, id: bigint, dto: SetActiveDto) {
    if (id === me.id) throw badRequest('self', 'نمی‌توانید حساب خودتان را غیرفعال کنید');
    const target = await this.rbac.access(id);
    if (target.roles.includes('super_admin') && !me.isSuperAdmin) throw forbidden();
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { isActive: dto.isActive, updatedAt: new Date() } }),
      ...(dto.isActive ? [] : [this.prisma.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })]),
    ]);
    await this.audit.log({ actorId: me.id, action: dto.isActive ? 'user.activate' : 'user.deactivate', entityType: 'users', entityId: id });
    return { ok: true };
  }

  /**
   * A user asked for their account to be deleted (the privacy policy's promise). Everything that identifies them goes:
   * phone, e-mail, names, identity number, birth date, photo, residence, student number, sign-in sessions and codes,
   * video playbacks, form answers, what they wrote in the contact form, roles and the link to a speaker profile; the
   * membership ends and its cards are revoked. What the law or the site still needs stays, with no name on it:
   * payments, registrations and enrollments (counts, refunds), election participation, and certificates already
   * issued (they carry their own copy of the name, so a code still verifies). Security events and audit entries stay
   * until the six-month purge (the app may only append to them). Can't be undone.
   */
  async anonymize(me: AuthUser, id: bigint) {
    if (id === me.id) throw badRequest('self', 'نمی‌توانید حساب خودتان را حذف کنید');
    const target = await this.rbac.access(id);
    if (target.roles.includes('super_admin')) throw badRequest('super_admin', 'حساب مدیر کل حذف نمی‌شود؛ اول نقشش را بگیرید');
    const u = await this.prisma.user.findUnique({
      where: { id },
      select: { phone: true, email: true, avatarUrl: true, membership: { select: { id: true, cardPhotoKey: true, cards: { select: { photoKey: true } } } } },
    });
    if (!u) throw notFound();
    if (u.phone === `del-${id}`) throw conflict('already_anonymized', 'این حساب قبلاً حذف شده است');
    const now = new Date();
    const m = u.membership;
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          phone: `del-${id}`,
          phoneVerifiedAt: null,
          email: `deleted-${id}@deleted.invalid`,
          emailVerifiedAt: null,
          passwordHash: null,
          firstNameFa: 'کاربر',
          lastNameFa: 'حذف‌شده',
          firstNameEn: null,
          lastNameEn: null,
          nationalCodeEnc: null,
          nationalCodeHash: null,
          foreignIdEnc: null,
          foreignIdHash: null,
          birthDate: null,
          avatarUrl: null,
          isActive: false,
          updatedAt: now,
        },
      });
      await tx.userResidence.deleteMany({ where: { userId: id } });
      await tx.userEducation.updateMany({ where: { userId: id }, data: { studentId: null, universityName: null, facultyName: null } });
      await tx.playbackSession.deleteMany({ where: { userId: id } });
      await tx.authSession.deleteMany({ where: { userId: id } });
      await tx.otpCode.deleteMany({ where: { target: { in: [u.phone, u.email] } } });
      await tx.registrationAnswer.deleteMany({ where: { registration: { userId: id } } });
      await tx.contactMessage.updateMany({
        where: { userId: id },
        // a message must keep a way back (contact_reach_chk): the same dead address as the account's
        data: { fullName: 'کاربر حذف‌شده', organization: null, email: `deleted-${id}@deleted.invalid`, phone: null, message: '—' },
      });
      await tx.speaker.updateMany({ where: { userId: id }, data: { userId: null } });
      await tx.userRole.deleteMany({ where: { userId: id } });
      if (m) {
        await tx.membershipCard.updateMany({
          where: { membershipId: m.id, status: 'active' },
          data: { status: 'revoked', revokedAt: now, revokedBy: me.id, revokeReason: 'حساب حذف شد' },
        });
        await tx.membershipCard.updateMany({ where: { membershipId: m.id }, data: { nameFa: 'کاربر حذف‌شده', studentId: null } });
        await tx.membership.update({
          where: { id: m.id },
          data: {
            status: 'cancelled',
            adminNote: 'حساب حذف شد',
            applicantNote: null,
            ieeeMemberNumber: null,
            cardUid: null,
            cardIssuedAt: null,
            cardPhotoKey: null,
            cardPhotoStatus: null,
            cardPhotoNote: null,
          },
        });
      }
    });
    // the files go after the rows that point at them
    const avatar = this.storage.keyFromUrl(u.avatarUrl);
    if (avatar) await this.storage.remove(avatar).catch(() => undefined);
    for (const key of new Set([m?.cardPhotoKey, ...(m?.cards.map((c) => c.photoKey) ?? [])].filter((k): k is string => !!k))) await this.files.remove(key).catch(() => undefined);
    await this.audit.log({ actorId: me.id, action: 'user.anonymize', entityType: 'users', entityId: id });
    return { ok: true };
  }
}
