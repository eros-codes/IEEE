import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PUBLIC_USER } from '../auth/auth.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, forbidden } from '../common/errors';
import { PiiService } from '../common/pii.service';
import { normalizeIranMobile, toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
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
}
