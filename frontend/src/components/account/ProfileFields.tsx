'use client';

import { useEffect } from 'react';
import { FA_NAME, EN_NAME, faDigits, isValidNationalCode, isValidPostalCode, isoToJalali, jalaliToIso, jalaliYearNow, toLatinDigits, type JDate } from '@/lib/fa';
import { REF, useList } from '@/lib/reference';
import { useFeatures } from '@/contexts/FeaturesContext';
import {
  DEGREE_LABEL,
  LAST_DEGREE_LABEL,
  RESIDENCY_LABEL,
  STUDENT_STATUS_LABEL,
  type DegreeLevel,
  type Education,
  type LastDegree,
  type Profile,
  type Residence,
  type Residency,
  type StudentStatus,
  type City,
  type Dormitory,
  type Faculty,
  type Major,
  type Province,
  type Specialization,
} from '@/lib/types';
import { Checkbox, Choices, Field, FieldSet, Input, JalaliDateSelect, Select, Textarea } from '../ui/Form';
import styles from './ProfileFields.module.css';

/* ------------------------------------------------------------------ personal */

export interface PersonalState {
  firstNameFa: string;
  lastNameFa: string;
  firstNameEn: string;
  lastNameEn: string;
  foreign: boolean;
  nationalCode: string;
  foreignId: string;
  birth: Partial<JDate>;
}
export type PersonalErrors = Partial<Record<'firstNameFa' | 'lastNameFa' | 'firstNameEn' | 'lastNameEn' | 'nationalCode' | 'foreignId' | 'birth', string>>;

export const emptyPersonal: PersonalState = { firstNameFa: '', lastNameFa: '', firstNameEn: '', lastNameEn: '', foreign: false, nationalCode: '', foreignId: '', birth: {} };

/** Nothing typed in the identity number or the birth date (both are asked only for membership). */
export const identityEmpty = (p: PersonalState) => !p.nationalCode.trim() && !p.foreignId.trim() && !p.birth.y && !p.birth.m && !p.birth.d;

/**
 * names: the Persian (and, with english, English) names; identity: the identity number and birth date, which only
 * membership needs (sign-up leaves them out; the profile page checks them once one of them is typed).
 */
export function validatePersonal(p: PersonalState, opts: { english?: boolean; names?: boolean; identity?: boolean } = {}): PersonalErrors {
  const e: PersonalErrors = {};
  const fa = (v: string) => v.trim().length >= 2 && FA_NAME.test(v.trim());
  if (opts.names !== false) {
    if (!fa(p.firstNameFa)) e.firstNameFa = 'نام را به فارسی بنویسید';
    if (!fa(p.lastNameFa)) e.lastNameFa = 'نام خانوادگی را به فارسی بنویسید';
  }
  if (opts.english) {
    if (p.firstNameEn.trim() && (p.firstNameEn.trim().length < 2 || !EN_NAME.test(p.firstNameEn.trim()))) e.firstNameEn = 'تنها حروف انگلیسی';
    if (p.lastNameEn.trim() && (p.lastNameEn.trim().length < 2 || !EN_NAME.test(p.lastNameEn.trim()))) e.lastNameEn = 'تنها حروف انگلیسی';
  }
  if (opts.identity === false) return e;
  if (p.foreign) {
    const v = p.foreignId.trim();
    if (v.length < 5 || v.length > 30) e.foreignId = 'شمارهٔ اتباع یا گذرنامه را کامل وارد کنید';
  } else if (!isValidNationalCode(p.nationalCode)) e.nationalCode = 'کد ملی معتبر نیست';
  const iso = p.birth.y && p.birth.m && p.birth.d ? jalaliToIso(p.birth as JDate) : null;
  if (!iso) e.birth = 'تاریخ تولد را کامل انتخاب کنید';
  return e;
}

/** identity: send the identity number; birth: send the birth date; names: send the names (default yes). */
export function personalDto(p: PersonalState, opts: { identity: boolean; birth?: boolean; english?: boolean; names?: boolean }) {
  return {
    ...(opts.names !== false ? { firstNameFa: p.firstNameFa.trim(), lastNameFa: p.lastNameFa.trim() } : {}),
    ...(opts.english ? { firstNameEn: p.firstNameEn.trim() || null, lastNameEn: p.lastNameEn.trim() || null } : {}),
    ...(opts.identity ? (p.foreign ? { foreignId: p.foreignId.trim() } : { nationalCode: toLatinDigits(p.nationalCode).trim() }) : {}),
    ...(opts.birth !== false ? { birthDate: jalaliToIso(p.birth as JDate) } : {}),
  };
}

export function PersonalFields({
  value: p,
  onChange,
  errors,
  identityLocked,
  english,
  names = true,
  identity = true,
  identityOptional,
}: {
  value: PersonalState;
  onChange: (p: PersonalState) => void;
  errors: PersonalErrors;
  identityLocked?: boolean;
  english?: boolean;
  /** the name fields (off where only the identity is asked, as in the membership request) */
  names?: boolean;
  /** the identity number and birth date (off in sign-up: only membership needs them) */
  identity?: boolean;
  /** shown as not required (the profile page: needed only to apply for membership) */
  identityOptional?: boolean;
}) {
  const set = (patch: Partial<PersonalState>) => onChange({ ...p, ...patch });
  const year = jalaliYearNow();
  return (
    <div className={styles.stack}>
      {names && (
        <div className={styles.grid2}>
          <Field label="نام" required error={errors.firstNameFa}>
            {({ id, invalid }) => <Input id={id} autoComplete="given-name" value={p.firstNameFa} onChange={(e) => set({ firstNameFa: e.target.value })} invalid={invalid} />}
          </Field>
          <Field label="نام خانوادگی" required error={errors.lastNameFa}>
            {({ id, invalid }) => <Input id={id} autoComplete="family-name" value={p.lastNameFa} onChange={(e) => set({ lastNameFa: e.target.value })} invalid={invalid} />}
          </Field>
        </div>
      )}
      {english && (
        <div className={styles.grid2}>
          <Field label="نام (انگلیسی)" error={errors.firstNameEn} hint="برای گواهی‌های انگلیسی لازم است">
            {({ id, invalid, describedBy }) => (
              <Input
                id={id}
                ltr
                lang="en"
                autoComplete="off"
                placeholder="First name"
                value={p.firstNameEn}
                onChange={(e) => set({ firstNameEn: e.target.value })}
                invalid={invalid}
                aria-describedby={describedBy}
              />
            )}
          </Field>
          <Field label="نام خانوادگی (انگلیسی)" error={errors.lastNameEn}>
            {({ id, invalid }) => (
              <Input
                id={id}
                ltr
                lang="en"
                autoComplete="off"
                placeholder="Last name"
                value={p.lastNameEn}
                onChange={(e) => set({ lastNameEn: e.target.value })}
                invalid={invalid}
              />
            )}
          </Field>
        </div>
      )}
      {identity && (
        <>
          <div className={styles.grid2}>
            {p.foreign ? (
              <Field
                label="شماره اتباع یا گذرنامه"
                required={!identityOptional}
                error={errors.foreignId}
                hint={identityLocked ? 'قابل تغییر نیست؛ برای اصلاح به مدیر سایت پیام دهید' : undefined}
              >
                {({ id, invalid, describedBy }) => (
                  <Input
                    id={id}
                    ltr
                    value={p.foreignId}
                    onChange={(e) => set({ foreignId: e.target.value })}
                    invalid={invalid}
                    aria-describedby={describedBy}
                    readOnly={identityLocked}
                  />
                )}
              </Field>
            ) : (
              <Field
                label="کد ملی"
                required={!identityOptional}
                error={errors.nationalCode}
                hint={
                  identityLocked
                    ? 'قابل تغییر نیست؛ برای اصلاح به مدیر سایت پیام دهید'
                    : identityOptional
                      ? 'تنها برای درخواست عضویت لازم است'
                      : 'بدون خط تیره؛ رقم کنترلی بررسی می‌شود'
                }
              >
                {({ id, invalid, describedBy }) => (
                  <Input
                    id={id}
                    ltr
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="۱۰ رقم"
                    value={p.nationalCode}
                    onChange={(e) => set({ nationalCode: toLatinDigits(e.target.value).replace(/\D/g, '') })}
                    invalid={invalid}
                    aria-describedby={describedBy}
                    readOnly={identityLocked}
                  />
                )}
              </Field>
            )}
            <FieldSet label="تاریخ تولد" required={!identityOptional} error={errors.birth}>
              <JalaliDateSelect value={p.birth} onChange={(birth) => set({ birth })} fromYear={year - 80} toYear={year - 12} invalid={!!errors.birth} />
            </FieldSet>
          </div>
          {!identityLocked && (
            <Checkbox checked={p.foreign} onChange={(foreign) => set({ foreign })}>
              تبعهٔ غیرایرانی هستم
            </Checkbox>
          )}
        </>
      )}
    </div>
  );
}

export function personalFrom(pr: Profile): PersonalState {
  const j = isoToJalali(pr.user.birthDate) ?? {};
  return {
    firstNameFa: pr.user.firstNameFa ?? '',
    lastNameFa: pr.user.lastNameFa ?? '',
    firstNameEn: pr.user.firstNameEn ?? '',
    lastNameEn: pr.user.lastNameEn ?? '',
    foreign: !pr.user.nationalCode && !!pr.user.foreignId,
    nationalCode: pr.user.nationalCode ?? '',
    foreignId: pr.user.foreignId ?? '',
    birth: j,
  };
}

/* ------------------------------------------------------------------ education */

export interface EduState {
  studentStatus: StudentStatus | null;
  facultyId: string;
  majorId: string;
  specializationId: string; // '' = not chosen ("بدون گرایش" is a row of its own in the reference data)
  degreeLevel: DegreeLevel | '';
  studentId: string;
  entryYear: string;
  universityName: string;
  facultyName: string;
  lastDegree: LastDegree | '';
}
export type EduErrors = Partial<Record<keyof EduState, string>>;

export const emptyEdu: EduState = {
  studentStatus: null,
  facultyId: '',
  majorId: '',
  specializationId: '',
  degreeLevel: '',
  studentId: '',
  entryYear: '',
  universityName: '',
  facultyName: '',
  lastDegree: '',
};

export function eduFrom(e: Education | null): EduState {
  if (!e) return emptyEdu;
  return {
    studentStatus: e.studentStatus,
    facultyId: e.facultyId ?? '',
    majorId: e.majorId ?? '',
    specializationId: e.specializationId ?? '',
    degreeLevel: e.degreeLevel ?? '',
    studentId: e.studentId ?? '',
    entryYear: e.entryYear ? String(e.entryYear) : '',
    universityName: e.universityName ?? '',
    facultyName: e.facultyName ?? '',
    lastDegree: e.lastDegree ?? '',
  };
}

/** A specialization (گرایش) is asked only from a master's on; associate and bachelor students have none. */
export const withSpecialization = (d: DegreeLevel | '' | null | undefined) => d === 'master' || d === 'phd';

export function validateEdu(e: EduState, specsExist: boolean): EduErrors {
  const r: EduErrors = {};
  if (!e.studentStatus) {
    r.studentStatus = 'یکی را انتخاب کنید';
    return r;
  }
  if (e.studentStatus === 'not_student') {
    if (!e.lastDegree) r.lastDegree = 'آخرین مدرک تحصیلی را انتخاب کنید';
    return r;
  }
  if (e.studentStatus === 'tabriz' && !e.facultyId) r.facultyId = 'دانشکده را انتخاب کنید';
  if (e.studentStatus === 'other_university') {
    if (!e.universityName.trim()) r.universityName = 'نام دانشگاه را بنویسید';
    if (!e.facultyName.trim()) r.facultyName = 'نام دانشکده را بنویسید';
  }
  if (!e.majorId) r.majorId = 'رشته را انتخاب کنید';
  if (!e.degreeLevel) r.degreeLevel = 'مقطع را انتخاب کنید';
  if (specsExist && withSpecialization(e.degreeLevel) && !e.specializationId) r.specializationId = 'گرایش را انتخاب کنید';
  if (!/^[0-9A-Za-z-]{4,30}$/.test(toLatinDigits(e.studentId.trim()))) r.studentId = 'کد دانشجویی معتبر نیست';
  if (e.entryYear && !/^1[34]\d\d$/.test(toLatinDigits(e.entryYear))) r.entryYear = 'سال ورود را چهاررقمی بنویسید، مانند ۱۴۰۳';
  return r;
}

export function eduDto(e: EduState) {
  if (e.studentStatus === 'not_student') return { studentStatus: e.studentStatus, lastDegree: e.lastDegree };
  return {
    studentStatus: e.studentStatus,
    ...(e.studentStatus === 'tabriz' ? { facultyId: e.facultyId } : { universityName: e.universityName.trim(), facultyName: e.facultyName.trim() }),
    majorId: e.majorId,
    ...(e.specializationId && withSpecialization(e.degreeLevel) ? { specializationId: e.specializationId } : {}),
    degreeLevel: e.degreeLevel,
    studentId: toLatinDigits(e.studentId.trim()),
    ...(e.entryYear ? { entryYear: Number(toLatinDigits(e.entryYear)) } : {}),
  };
}

/** The design lists «بدون گرایش» last. */
function specOptions(items: { id: string; nameFa: string }[]) {
  const none = (n: string) => n.replace(/\u200c/g, '').trim() === 'بدون گرایش';
  return [...items.filter((s) => !none(s.nameFa)), ...items.filter((s) => none(s.nameFa))].map((s) => ({ value: s.id, label: s.nameFa }));
}

const STATUS_OPTIONS = (Object.keys(STUDENT_STATUS_LABEL) as StudentStatus[]).map((v) => ({ value: v, label: STUDENT_STATUS_LABEL[v] }));

/** Returns whether the chosen major has specializations (the caller needs it for validation). */
export function EducationFields({
  value: e,
  onChange,
  errors,
  onSpecsKnown,
  entryYear,
  locked,
}: {
  value: EduState;
  onChange: (e: EduState) => void;
  errors: EduErrors;
  onSpecsKnown?: (exist: boolean) => void;
  entryYear?: boolean;
  /** after the membership is approved: university, faculty, major, student id and entry year are read-only */
  locked?: boolean;
}) {
  const set = (patch: Partial<EduState>) => onChange({ ...e, ...patch });
  const { elections } = useFeatures();
  const tabriz = e.studentStatus === 'tabriz';
  const other = e.studentStatus === 'other_university';
  const student = tabriz || other;

  const faculties = useList<Faculty>(tabriz ? REF.faculties : null);
  const majors = useList<Major>(tabriz ? (e.facultyId ? REF.facultyMajors(e.facultyId) : null) : other ? REF.majors : null);
  const specs = useList<Specialization>(student && e.majorId ? REF.specializations(e.majorId) : null);

  useEffect(() => {
    if (!specs.loading) onSpecsKnown?.(specs.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specs.loading, specs.items.length]);

  const year = jalaliYearNow();
  return (
    <div className={styles.stack}>
      {locked && (
        <p className={styles.lockNote} data-testid="education-locked">
          عضویت شما تأیید شده است و دانشگاه، دانشکده، رشته، کد دانشجویی و سال ورود دیگر از این بخش قابل تغییر نیستند
          {elections ? ' (رأی‌دهندگان انتخابات بر اساس همین اطلاعات مشخص می‌شوند)' : ''}. اگر موردی نادرست است، به مدیر سایت پیام دهید.
        </p>
      )}
      {/* a disabled fieldset turns off every control inside it; display: contents keeps the layout */}
      <fieldset disabled={!!locked} className={styles.lock}>
        <FieldSet label="دانشگاه" required error={errors.studentStatus}>
          <Choices
            name="دانشگاه"
            value={e.studentStatus}
            options={STATUS_OPTIONS}
            invalid={!!errors.studentStatus}
            onChange={(studentStatus) =>
              onChange({ ...emptyEdu, studentStatus, lastDegree: e.lastDegree, degreeLevel: e.degreeLevel, studentId: e.studentId, entryYear: e.entryYear })
            }
          />
        </FieldSet>

        {tabriz && (
          <div className={styles.grid2}>
            <Field label="دانشکده" required error={errors.facultyId}>
              {({ id, invalid }) => (
                <Select id={id} value={e.facultyId} invalid={invalid} onChange={(ev) => set({ facultyId: ev.target.value, majorId: '', specializationId: '' })}>
                  <option value="">{faculties.loading ? 'در حال بارگذاری…' : 'انتخاب کنید'}</option>
                  {faculties.items.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nameFa}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="رشتهٔ تحصیلی" required error={errors.majorId} hint="رشته‌های همین دانشکده">
              {({ id, invalid, describedBy }) => (
                <Select
                  id={id}
                  value={e.majorId}
                  invalid={invalid}
                  disabled={!e.facultyId}
                  aria-describedby={describedBy}
                  onChange={(ev) => set({ majorId: ev.target.value, specializationId: '' })}
                >
                  <option value="">{!e.facultyId ? 'ابتدا دانشکده را انتخاب کنید' : majors.loading ? 'در حال بارگذاری…' : 'انتخاب کنید'}</option>
                  {majors.items.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nameFa}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        )}

        {other && (
          <>
            <div className={styles.grid2}>
              <Field label="نام دانشگاه" required error={errors.universityName}>
                {({ id, invalid }) => (
                  <Input
                    id={id}
                    placeholder="برای نمونه دانشگاه صنعتی سهند"
                    value={e.universityName}
                    onChange={(ev) => set({ universityName: ev.target.value })}
                    invalid={invalid}
                  />
                )}
              </Field>
              <Field label="دانشکده" required error={errors.facultyName}>
                {({ id, invalid }) => <Input id={id} placeholder="نام دانشکده" value={e.facultyName} onChange={(ev) => set({ facultyName: ev.target.value })} invalid={invalid} />}
              </Field>
            </div>
            <Field label="رشتهٔ تحصیلی" required error={errors.majorId} hint="از میان همهٔ رشته‌های دانشگاهی">
              {({ id, invalid, describedBy }) => (
                <Select id={id} value={e.majorId} invalid={invalid} aria-describedby={describedBy} onChange={(ev) => set({ majorId: ev.target.value, specializationId: '' })}>
                  <option value="">{majors.loading ? 'در حال بارگذاری…' : 'انتخاب کنید'}</option>
                  {majors.items.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nameFa}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
      </fieldset>

      {student && (
        <div className={styles.grid2}>
          <Field label="مقطع" required error={errors.degreeLevel}>
            {({ id, invalid }) => (
              <Select
                id={id}
                value={e.degreeLevel}
                invalid={invalid}
                // below a master's there's no specialization: a choice made before is dropped
                onChange={(ev) => {
                  const degreeLevel = ev.target.value as DegreeLevel | '';
                  set({ degreeLevel, ...(withSpecialization(degreeLevel) ? {} : { specializationId: '' }) });
                }}
              >
                <option value="">انتخاب کنید</option>
                {(['bachelor', 'master', 'phd', 'associate'] as DegreeLevel[]).map((d) => (
                  <option key={d} value={d}>
                    {DEGREE_LABEL[d]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      )}

      {student && withSpecialization(e.degreeLevel) && specs.items.length > 0 && (
        <FieldSet label="گرایش" required error={errors.specializationId}>
          <Choices
            name="گرایش"
            value={e.specializationId || null}
            invalid={!!errors.specializationId}
            options={specOptions(specs.items)}
            onChange={(specializationId) => set({ specializationId })}
          />
        </FieldSet>
      )}

      {/* a disabled fieldset turns off every control inside it; display: contents keeps the layout */}
      <fieldset disabled={!!locked} className={styles.lock}>
        {student && (
          <div className={styles.grid2}>
            <Field label="کد دانشجویی" required error={errors.studentId}>
              {({ id, invalid }) => <Input id={id} ltr inputMode="numeric" value={e.studentId} onChange={(ev) => set({ studentId: ev.target.value })} invalid={invalid} />}
            </Field>
            {entryYear && (
              <Field label="سال ورود" error={errors.entryYear}>
                {({ id, invalid }) => (
                  <Select id={id} value={e.entryYear} invalid={invalid} onChange={(ev) => set({ entryYear: ev.target.value })}>
                    <option value="">انتخاب کنید</option>
                    {Array.from({ length: 15 }, (_, i) => year - i).map((y) => (
                      <option key={y} value={y}>
                        {faDigits(y)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </div>
        )}
      </fieldset>

      {e.studentStatus === 'not_student' && (
        <Field label="آخرین مدرک تحصیلی" required error={errors.lastDegree}>
          {({ id, invalid }) => (
            <Select id={id} value={e.lastDegree} invalid={invalid} onChange={(ev) => set({ lastDegree: ev.target.value as LastDegree })}>
              <option value="">انتخاب کنید</option>
              {(Object.keys(LAST_DEGREE_LABEL) as LastDegree[]).map((d) => (
                <option key={d} value={d}>
                  {LAST_DEGREE_LABEL[d]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ residence */

export interface ResState {
  provinceId: string;
  cityId: string;
  residency: Residency | null;
  address: string;
  postalCode: string;
  dormitoryId: string; // '' | id | 'other'
  dormitoryOther: string;
  /** non-native students: a postal code or a PO box, whichever they have */
  postOrBox: string;
}
export type ResErrors = Partial<Record<keyof ResState, string>>;

export const emptyRes: ResState = { provinceId: '', cityId: '', residency: null, address: '', postalCode: '', dormitoryId: '', dormitoryOther: '', postOrBox: '' };

export function resFrom(r: Residence | null): ResState {
  if (!r) return emptyRes;
  return {
    provinceId: r.provinceId,
    cityId: r.cityId,
    residency: r.residency,
    address: r.address ?? '',
    postalCode: r.postalCode ?? '',
    dormitoryId: r.dormitoryId ?? (r.dormitoryOther ? 'other' : ''),
    dormitoryOther: r.dormitoryOther ?? '',
    postOrBox: r.postalCode ?? r.poBox ?? '',
  };
}

const needsAddress = (r: ResState, status: StudentStatus | null) => status === 'not_student' || r.residency === 'native';

export function validateRes(r: ResState, status: StudentStatus | null): ResErrors {
  const e: ResErrors = {};
  if (!r.provinceId) e.provinceId = 'استان را انتخاب کنید';
  if (!r.cityId) e.cityId = 'شهر را انتخاب کنید';
  const student = status !== 'not_student';
  if (student && !r.residency) e.residency = 'بومی یا غیربومی بودن را مشخص کنید';
  if (needsAddress(r, status)) {
    if (r.address.trim().length < 10) e.address = 'نشانی کامل را بنویسید';
    if (!isValidPostalCode(r.postalCode)) e.postalCode = 'کد پستی ۱۰ رقمی معتبر نیست';
  } else if (student && r.residency === 'non_native') {
    if (status === 'tabriz' && !r.dormitoryId) e.dormitoryId = 'خوابگاه را انتخاب کنید';
    if ((status !== 'tabriz' || r.dormitoryId === 'other') && r.dormitoryOther.trim().length < 2) e.dormitoryOther = 'نام خوابگاه را بنویسید';
    const v = toLatinDigits(r.postOrBox).replace(/[\s-]/g, '');
    if (!v) e.postOrBox = 'کد پستی یا کد صندوق پستی را وارد کنید';
    else if (!/^\d{1,20}$/.test(v)) e.postOrBox = 'تنها عدد';
  }
  return e;
}

export function resDto(r: ResState, status: StudentStatus | null) {
  const base = { provinceId: r.provinceId, cityId: r.cityId, ...(status !== 'not_student' ? { residency: r.residency } : {}) };
  if (needsAddress(r, status)) return { ...base, address: r.address.trim(), postalCode: toLatinDigits(r.postalCode).replace(/[\s-]/g, '') };
  const v = toLatinDigits(r.postOrBox).replace(/[\s-]/g, '');
  return {
    ...base,
    ...(r.dormitoryId && r.dormitoryId !== 'other' ? { dormitoryId: r.dormitoryId } : { dormitoryOther: r.dormitoryOther.trim() }),
    ...(isValidPostalCode(v) ? { postalCode: v } : { poBox: v }),
  };
}

const RES_OPTIONS = (Object.keys(RESIDENCY_LABEL) as Residency[]).map((v) => ({ value: v, label: RESIDENCY_LABEL[v] }));

export function ResidenceFields({ value: r, onChange, errors, status }: { value: ResState; onChange: (r: ResState) => void; errors: ResErrors; status: StudentStatus | null }) {
  const set = (patch: Partial<ResState>) => onChange({ ...r, ...patch });
  const provinces = useList<Province>(REF.provinces);
  const cities = useList<City>(r.provinceId ? REF.cities(r.provinceId) : null);
  const student = status !== 'not_student';
  const nonNative = student && r.residency === 'non_native';
  const dorms = useList<Dormitory>(nonNative && status === 'tabriz' ? REF.dormitories : null);

  return (
    <div className={styles.stack}>
      <div className={styles.grid2}>
        <Field label="استان محل سکونت" required error={errors.provinceId}>
          {({ id, invalid }) => (
            <Select id={id} value={r.provinceId} invalid={invalid} onChange={(e) => set({ provinceId: e.target.value, cityId: '' })}>
              <option value="">{provinces.loading ? 'در حال بارگذاری…' : 'انتخاب کنید'}</option>
              {provinces.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nameFa}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="شهر" required error={errors.cityId} hint="شهرهای استان انتخاب‌شده">
          {({ id, invalid, describedBy }) => (
            <Select id={id} value={r.cityId} invalid={invalid} disabled={!r.provinceId} aria-describedby={describedBy} onChange={(e) => set({ cityId: e.target.value })}>
              <option value="">{!r.provinceId ? 'ابتدا استان را انتخاب کنید' : cities.loading ? 'در حال بارگذاری…' : 'انتخاب کنید'}</option>
              {cities.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameFa}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      {student && (
        <FieldSet label="وضعیت سکونت" required error={errors.residency}>
          <Choices name="وضعیت سکونت" value={r.residency} options={RES_OPTIONS} invalid={!!errors.residency} onChange={(residency) => set({ residency })} />
        </FieldSet>
      )}

      {needsAddress(r, status) && (student ? !!r.residency : true) && (
        <>
          <Field label="آدرس محل سکونت" required error={errors.address}>
            {({ id, invalid }) => (
              <Textarea
                id={id}
                rows={3}
                autoComplete="street-address"
                placeholder="خیابان، کوچه، پلاک، واحد"
                value={r.address}
                onChange={(e) => set({ address: e.target.value })}
                invalid={invalid}
              />
            )}
          </Field>
          <div className={styles.grid2}>
            <Field label="کد پستی" required error={errors.postalCode}>
              {({ id, invalid }) => (
                <Input
                  id={id}
                  ltr
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={11}
                  placeholder="۱۰ رقم"
                  value={r.postalCode}
                  onChange={(e) => set({ postalCode: e.target.value })}
                  invalid={invalid}
                />
              )}
            </Field>
          </div>
        </>
      )}

      {nonNative && (
        <>
          {status === 'tabriz' ? (
            <FieldSet label="خوابگاه" required error={errors.dormitoryId}>
              <Choices
                name="خوابگاه"
                value={r.dormitoryId || null}
                invalid={!!errors.dormitoryId}
                options={[...dorms.items.map((d) => ({ value: d.id, label: d.nameFa })), { value: 'other', label: 'سایر' }]}
                onChange={(dormitoryId) => set({ dormitoryId })}
              />
            </FieldSet>
          ) : null}
          {(status !== 'tabriz' || r.dormitoryId === 'other') && (
            <Field label={status === 'tabriz' ? 'نام خوابگاه' : 'خوابگاه'} required error={errors.dormitoryOther}>
              {({ id, invalid }) => (
                <Input
                  id={id}
                  placeholder={status === 'tabriz' ? 'نام خوابگاه را بنویسید' : 'نام خوابگاه دانشگاه شما'}
                  value={r.dormitoryOther}
                  onChange={(e) => set({ dormitoryOther: e.target.value })}
                  invalid={invalid}
                />
              )}
            </Field>
          )}
          <div className={styles.grid2}>
            <Field label="کد پستی یا کد صندوق پستی" required error={errors.postOrBox} hint="هر کدام که دارید">
              {({ id, invalid, describedBy }) => (
                <Input id={id} ltr inputMode="numeric" value={r.postOrBox} onChange={(e) => set({ postOrBox: e.target.value })} invalid={invalid} aria-describedby={describedBy} />
              )}
            </Field>
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ helpers */

/** Put the first error on screen (the list can be long on mobile). */
export function focusFirstError() {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>('[aria-invalid="true"]');
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.focus({ preventScroll: true });
  });
}

export const hasErrors = (e: object) => Object.values(e).some(Boolean);
