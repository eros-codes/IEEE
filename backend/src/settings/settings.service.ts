import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { LinkDto, LinkOrderDto, PatchLinkDto, PutSettingsDto } from './settings.dto';
/** Settings only the panel reads (who gets mailed about new messages); never sent to the site. */
export const PRIVATE_SETTINGS = ['contact.notify_email'];

@Injectable()
export class SettingsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  async all() {
    const rows = await this.prisma.siteSetting.findMany({ where: { settingKey: { notIn: PRIVATE_SETTINGS } }, orderBy: { settingKey: 'asc' } });
    return Object.fromEntries(rows.map((r) => [r.settingKey, { fa: r.valueFa, en: r.valueEn }]));
  }

  /** Everything, private keys included, with who changed each and when. */
  async adminAll() {
    const rows = await this.prisma.siteSetting.findMany({ orderBy: { settingKey: 'asc' }, include: { updatedBy2: { select: { firstNameFa: true, lastNameFa: true } } } });
    return Object.fromEntries(
      rows.map((r) => [
        r.settingKey,
        { fa: r.valueFa, en: r.valueEn, updatedAt: r.updatedAt, updatedBy: r.updatedBy2 ? `${r.updatedBy2.firstNameFa} ${r.updatedBy2.lastNameFa}` : null },
      ]),
    );
  }

  async put(me: AuthUser, dto: PutSettingsDto) {
    await this.prisma.$transaction(
      dto.items.map((i) =>
        this.prisma.siteSetting.upsert({
          where: { settingKey: i.key },
          create: { settingKey: i.key, valueFa: i.valueFa ?? null, valueEn: i.valueEn ?? null, updatedBy: me.id },
          update: { valueFa: i.valueFa ?? null, valueEn: i.valueEn ?? null, updatedBy: me.id, updatedAt: new Date() },
        }),
      ),
    );
    await this.audit.log({ actorId: me.id, action: 'settings.update', entityType: 'site_settings', details: { keys: dto.items.map((i) => i.key) } });
    return this.adminAll();
  }

  async remove(me: AuthUser, key: string) {
    await this.prisma.siteSetting.delete({ where: { settingKey: key } });
    await this.audit.log({ actorId: me.id, action: 'settings.delete', entityType: 'site_settings', details: { key } });
    return { ok: true };
  }

  links() {
    return this.prisma.usefulLink.findMany({ orderBy: [{ linkGroup: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }] });
  }

  async addLink(me: AuthUser, d: LinkDto) {
    const last = await this.prisma.usefulLink.aggregate({ where: { linkGroup: d.linkGroup ?? 'university' }, _max: { sortOrder: true } });
    const r = await this.prisma.usefulLink.create({ data: { ...d, sortOrder: d.sortOrder ?? (last._max.sortOrder ?? -1) + 1 } });
    await this.audit.log({ actorId: me.id, action: 'link.create', entityType: 'useful_links', entityId: r.id });
    return r;
  }

  async orderLinks(d: LinkOrderDto) {
    await this.prisma.$transaction(d.ids.map((id, i) => this.prisma.usefulLink.update({ where: { id: BigInt(id) }, data: { sortOrder: i } })));
    return { ok: true };
  }

  async editLink(me: AuthUser, id: bigint, d: PatchLinkDto) {
    const r = await this.prisma.usefulLink.update({ where: { id }, data: d });
    await this.audit.log({ actorId: me.id, action: 'link.update', entityType: 'useful_links', entityId: id });
    return r;
  }

  async delLink(me: AuthUser, id: bigint) {
    await this.prisma.usefulLink.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'link.delete', entityType: 'useful_links', entityId: id });
    return { ok: true };
  }
}
