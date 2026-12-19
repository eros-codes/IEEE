import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  Allow,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { BigIntField, LangQuery, PageQuery } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, Text } from '../common/dto/fields';

export const EVENT_TYPES = ['workshop', 'class', 'conference', 'competition', 'webinar', 'visit', 'other'] as const;
export const SESSION_TYPES = ['session', 'talk', 'panel', 'workshop', 'break', 'ceremony'] as const;
export const SPEAKER_ROLES = ['speaker', 'instructor', 'judge', 'mentor', 'host'] as const;
export const FIELD_TYPES = ['text', 'textarea', 'number', 'select', 'multiselect', 'checkbox', 'file'] as const;

/** Rials as a string or number → bigint ≥ 0. */
const Money = () => (t: object, k: string) => {
  Transform(({ value }) =>
    value === null || value === '' ? null : value === undefined ? undefined : typeof value === 'bigint' ? value : /^\d{1,15}$/.test(String(value)) ? BigInt(value) : value,
  )(t, k);
  ValidateBy({ name: 'isRials', validator: { validate: (v) => typeof v === 'bigint' && v >= 0n, defaultMessage: () => 'مبلغ باید عدد صحیح (ریال) باشد' } })(t, k);
};

export class SessionDto {
  @ApiPropertyOptional({ type: String, description: 'existing session id (omit for a new one)' }) @IsOptional() @BigIntField() id?: bigint;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ enum: SESSION_TYPES }) @IsOptional() @IsIn(SESSION_TYPES) sessionType?: (typeof SESSION_TYPES)[number];
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() startsAt: Date;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() endsAt: Date;
  @ApiPropertyOptional({ nullable: true, description: 'empty = event venue' }) @OptText(300) venueFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) venueEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() onlineLink?: string | null;
}

export class EventDto {
  @ApiProperty({ enum: EVENT_TYPES }) @IsIn(EVENT_TYPES) eventType: (typeof EVENT_TYPES)[number];
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(3, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) summaryEn?: string | null;
  @ApiPropertyOptional({ enum: ['beginner', 'intermediate', 'advanced'], nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(['beginner', 'intermediate', 'advanced'])
  level?: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'one item per line' }) @OptText(5000) outcomesFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) outcomesEn?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'HTML, sanitized' }) @IsOptional() @IsString() @MaxLength(200_000) descriptionFa?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) @IsOptional() @IsString() @MaxLength(200_000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) venueFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) venueEn?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isOnline?: boolean;
  @ApiPropertyOptional({ nullable: true, description: 'shown only to confirmed registrants' }) @OptUrl() onlineLink?: string | null;
  @ApiProperty({ type: [SessionDto], description: 'at least one; event start/end come from them' })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SessionDto)
  sessions: SessionDto[];
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() registrationOpensAt?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time', description: 'default: event start' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  registrationClosesAt?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time', description: 'call for posters/abstracts; empty = no call' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  submissionsCloseAt?: Date | null;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'empty = unlimited' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  capacity?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasWaitlist?: boolean;
  @ApiPropertyOptional({ description: 'false = open entry: anyone can come, no registration (default true)' }) @IsOptional() @IsBoolean() registrationRequired?: boolean;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'A series: how many parts it will have. Until that many sessions exist the event is not over, even after its last scheduled session.',
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(2)
  @Max(100)
  plannedSessions?: number | null;
  @ApiPropertyOptional({ type: String, example: '2000000', description: 'Rials; 0 = free' }) @IsOptional() @Money() price?: bigint;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Rials, for approved members' }) @IsOptional() @Money() memberPrice?: bigint | null;
  @ApiPropertyOptional({ description: 'members get their tier discount off the member price (default true)' }) @IsOptional() @IsBoolean() tierDiscount?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isTeamBased?: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) minTeamSize?: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) maxTeamSize?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasCertificate?: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true, description: '% of sessions attended; empty = at least one check-in' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  certificateMinAttendance?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
}

export class SetStatusDto {
  @ApiProperty({ enum: ['draft', 'published', 'cancelled'] }) @IsIn(['draft', 'published', 'cancelled']) status: 'draft' | 'published' | 'cancelled';
  @ApiPropertyOptional({ nullable: true, description: 'cancelling: SMS text to registrants' }) @OptText(300) message?: string | null;
}

export class EventSpeakerItem {
  @ApiProperty({ type: String }) @BigIntField() speakerId: bigint;
  @ApiPropertyOptional({ enum: SPEAKER_ROLES }) @IsOptional() @IsIn(SPEAKER_ROLES) role?: (typeof SPEAKER_ROLES)[number];
  @ApiPropertyOptional({ nullable: true, type: String, description: 'only for one session' }) @IsOptional() @BigIntField() sessionId?: bigint | null;
}
export class EventSpeakersDto {
  @ApiProperty({ type: [EventSpeakerItem] }) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => EventSpeakerItem) items: EventSpeakerItem[];
}
export class EventStaffItem {
  @ApiProperty({ type: String }) @BigIntField() userId: bigint;
  @ApiProperty({ enum: ['manager', 'checkin'] }) @IsIn(['manager', 'checkin']) staffRole: 'manager' | 'checkin';
}
export class EventStaffDto {
  @ApiProperty({ type: [EventStaffItem] }) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => EventStaffItem) items: EventStaffItem[];
}
export class EventSponsorItem {
  @ApiProperty({ type: String }) @BigIntField() sponsorId: bigint;
  @ApiPropertyOptional({ nullable: true, example: 'حامی اصلی' }) @OptText(30) tier?: string | null;
}
export class EventSponsorsDto {
  @ApiProperty({ type: [EventSponsorItem] }) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => EventSponsorItem) items: EventSponsorItem[];
}
export class FormFieldItem {
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() id?: bigint;
  @ApiProperty() @Text(1, 300) labelFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) labelEn?: string | null;
  @ApiProperty({ enum: FIELD_TYPES }) @IsIn(FIELD_TYPES) fieldType: (typeof FIELD_TYPES)[number];
  @ApiPropertyOptional({ nullable: true, type: [String], description: 'for select / multiselect' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Length(1, 200, { each: true })
  options?: string[] | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRequired?: boolean;
}
export class FormFieldsDto {
  @ApiProperty({ type: [FormFieldItem] }) @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => FormFieldItem) items: FormFieldItem[];
}

export class PublicEventsQuery extends LangQuery {
  @IsOptional() @IsIn(EVENT_TYPES) type?: string;
  @IsOptional() @IsIn(['upcoming', 'ongoing', 'past', 'all']) when?: 'upcoming' | 'ongoing' | 'past' | 'all';
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() featured?: boolean;
}
export class AdminEventsQuery extends PageQuery {
  @IsOptional() @IsIn(['draft', 'published', 'cancelled']) status?: string;
  @IsOptional() @IsIn(EVENT_TYPES) type?: string;
  /** true = only archived events; otherwise archived ones are left out */
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() archived?: boolean;
}
export class ArchiveDto {
  @ApiProperty({ description: 'true = archive (hide from the site), false = bring back' }) @IsBoolean() archived: boolean;
}

export class AnswerDto {
  @ApiProperty({ type: String }) @BigIntField() fieldId: bigint;
  @ApiProperty({
    oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }, { type: 'array', items: { type: 'string' } }],
    description: 'text / number / "true" / option / array of options / uploaded file URL',
  })
  @Allow()
  value: unknown;
}
export class TeamChoiceDto {
  @ApiProperty({ enum: ['create', 'join'] }) @IsIn(['create', 'join']) mode: 'create' | 'join';
  @ApiPropertyOptional({ description: 'create: team name' }) @IsOptional() @Text(2, 150) name?: string;
  @ApiPropertyOptional({ description: 'join: invite code from the leader' }) @IsOptional() @IsString() @Length(4, 20) code?: string;
}
export class RegisterDto {
  @ApiPropertyOptional({ type: [AnswerDto] }) @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => AnswerDto) answers?: AnswerDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 40) discountCode?: string;
  @ApiPropertyOptional({ type: TeamChoiceDto, description: 'team-based competitions' }) @IsOptional() @ValidateNested() @Type(() => TeamChoiceDto) team?: TeamChoiceDto;
}
export class QuoteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 40) discountCode?: string;
}

export class AdminRegistrationsQuery extends PageQuery {
  @IsOptional() @IsIn(['pending_payment', 'confirmed', 'waitlisted', 'cancelled']) status?: string;
}
export class AdminRegistrationStatusDto {
  @ApiProperty({ enum: ['confirmed', 'cancelled'], description: 'manual confirm (e.g. paid in cash) or cancel' }) @IsIn(['confirmed', 'cancelled']) status:
    'confirmed' | 'cancelled';
  @ApiPropertyOptional({ nullable: true }) @OptText(300) note?: string | null;
}

export class CheckinDto {
  @ApiProperty({ description: 'from the QR ticket' }) @IsString() @Length(4, 40) code: string;
  @ApiPropertyOptional({ type: String, description: 'empty = the session running now (or the next one today)' }) @IsOptional() @BigIntField() sessionId?: bigint;
}

export class AttendanceMarkDto {
  @ApiProperty({ type: String }) @BigIntField() registrationId: bigint;
  @ApiProperty({ type: String }) @BigIntField() sessionId: bigint;
  @ApiProperty({ description: 'true = present, false = remove the check-in' }) @IsBoolean() present: boolean;
}
export class FindUserQuery {
  @ApiProperty({ example: '09121234567' }) @IsString() @Length(10, 20) phone: string;
}

export class ScoreItem {
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() teamId?: bigint;
  @ApiPropertyOptional({ type: String }) @IsOptional() @BigIntField() registrationId?: bigint;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(100) roundNo: number;
  @ApiPropertyOptional({ nullable: true }) @OptText(100) roundLabelFa?: string | null;
  @ApiProperty({ type: Number, nullable: true, description: 'null removes this entrant from the round' })
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(-1_000_000)
  @Max(1_000_000)
  score: number | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) bestTimeMs?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDisqualified?: boolean;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) note?: string | null;
}
export class ScoresDto {
  @ApiProperty({ type: [ScoreItem] }) @IsArray() @ArrayMaxSize(1000) @ValidateNested({ each: true }) @Type(() => ScoreItem) entries: ScoreItem[];
}

export class SubmissionDto {
  @ApiProperty() @Text(5, 300) title: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) authors?: string | null;
  @ApiProperty() @Text(50, 10000) abstract: string;
  @ApiPropertyOptional({ nullable: true, description: 'PDF from POST /me/uploads/submission' }) @OptUrl() fileUrl?: string | null;
}
export class ReviewSubmissionDto {
  @ApiProperty({ enum: ['accepted', 'rejected'] }) @IsIn(['accepted', 'rejected']) status: 'accepted' | 'rejected';
  @ApiPropertyOptional({ nullable: true }) @OptText(500) reviewNote?: string | null;
}

const SCOPES = ['all', 'events', 'courses', 'one_event', 'one_course'] as const;
export class DiscountDto {
  @ApiProperty({ example: 'IEEEDAY' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z0-9_-]{3,40}$/, { message: 'کد: حروف لاتین، عدد، - و _' })
  code: string;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'one of percentOff / amountOff' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  percentOff?: number | null;
  @ApiPropertyOptional({ nullable: true, type: String, description: 'Rials' }) @IsOptional() @Money() amountOff?: bigint | null;
  @ApiPropertyOptional({ enum: SCOPES }) @IsOptional() @IsIn(SCOPES) appliesTo?: (typeof SCOPES)[number];
  @ApiPropertyOptional({ nullable: true, type: String }) @IsOptional() @BigIntField() eventId?: bigint | null;
  @ApiPropertyOptional({ nullable: true, type: String, description: 'phase 4' }) @IsOptional() @BigIntField() courseId?: bigint | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() membersOnly?: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(1) maxUses?: number | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() validFrom?: Date | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' }) @IsOptional() @Type(() => Date) @IsDate() validUntil?: Date | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class LegacyCertificateDto {
  @ApiPropertyOptional({ description: 'existing paper code, e.g. TBZ_000042; empty = next number' }) @IsOptional() @Matches(/^[A-Z]{2,10}_\d{4,10}$/) code?: string;
  @ApiPropertyOptional({ nullable: true, type: String, description: 'link to an account if the person has one' }) @IsOptional() @BigIntField() userId?: bigint | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) recipientNameFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) recipientNameEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(100) scorePercent?:
    number | null;
  @ApiProperty({ type: String, format: 'date' }) @Type(() => Date) @IsDate() issuedAt: Date;
  @ApiPropertyOptional({ nullable: true, description: 'scan of the paper certificate (PDF)' }) @OptUrl() pdfUrl?: string | null;
}
export class CertificatesQuery extends PageQuery {
  @IsOptional() @IsIn(['attendance', 'completion', 'legacy']) type?: 'attendance' | 'completion' | 'legacy';
  @IsOptional() @IsIn(['valid', 'revoked']) status?: 'valid' | 'revoked';
  @IsOptional() @BigIntField() eventId?: bigint;
}
export class IssueOneDto {
  @ApiProperty({ type: String, description: 'a confirmed registration of this event' }) @BigIntField() registrationId: bigint;
}
export class RevokeDto {
  @ApiProperty() @Text(3, 300) reason: string;
}
