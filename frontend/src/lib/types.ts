/** Shapes returned by the NestJS API (ids are bigint on the server and arrive as strings). */

export type Id = string;

export interface Me {
  id: Id;
  phone: string;
  phoneVerifiedAt: string | null;
  email: string | null;
  emailVerifiedAt: string | null;
  firstNameFa: string;
  lastNameFa: string;
  firstNameEn: string | null;
  lastNameEn: string | null;
  avatarUrl: string | null;
  preferredLang: 'fa' | 'en';
  profileCompletedAt: string | null;
  isActive: boolean;
  createdAt: string;
  hasPassword: boolean;
  hasIdentityNumber: boolean;
  roles: string[];
  permissions: string[];
  membership: { status: MembershipStatus; reviewedAt: string | null } | null;
}

export type MembershipStatus = 'pending' | 'awaiting_payment' | 'approved' | 'rejected' | 'cancelled';

/** POST /auth/otp/request, /auth/password/reset/request, email/phone change */
export interface OtpShape {
  expiresIn: number;
  resendIn: number;
  digits: number;
}

export type VerifyOtpResult = { isNew: true; signupToken: string } | { isNew: false; user: Me; csrfToken: string };

export interface Session {
  user: Me;
  csrfToken: string;
}

export interface Named {
  id: Id;
  nameFa: string;
  nameEn: string | null;
}
export interface Province extends Named {
  sortOrder?: number;
}
export interface City extends Named {
  provinceId: Id;
}
export interface Faculty extends Named {
  isActive?: boolean;
}
export interface Major extends Named {
  isActive?: boolean;
}
export interface Specialization extends Named {
  majorId: Id;
}
export interface Dormitory extends Named {
  isActive?: boolean;
}

export type StudentStatus = 'tabriz' | 'other_university' | 'not_student';
export type DegreeLevel = 'associate' | 'bachelor' | 'master' | 'phd';
export type LastDegree = 'diploma' | DegreeLevel;
export type Residency = 'native' | 'non_native';

export interface Education {
  studentStatus: StudentStatus;
  universityName: string | null;
  facultyId: Id | null;
  facultyName: string | null;
  majorId: Id | null;
  specializationId: Id | null;
  degreeLevel: DegreeLevel | null;
  studentId: string | null;
  entryYear: number | null;
  lastDegree: LastDegree | null;
  faculty: Named | null;
  major: Named | null;
  specialization: Named | null;
  /** set when the membership is approved: university, faculty, major, entry year and student id then change only by an admin */
  verifiedAt?: string | null;
}

export interface Residence {
  provinceId: Id;
  cityId: Id;
  residency: Residency | null;
  address: string | null;
  postalCode: string | null;
  dormitoryId: Id | null;
  dormitoryOther: string | null;
  poBox: string | null;
  province: Named;
  city: Named;
  dormitory: Named | null;
}

/** GET /me/profile */
export interface Profile {
  user: Omit<Me, 'hasPassword' | 'hasIdentityNumber' | 'roles' | 'permissions' | 'membership'> & {
    nationalCode: string | null;
    foreignId: string | null;
    birthDate: string | null;
  };
  education: Education | null;
  residence: Residence | null;
}

export interface AuthSessionRow {
  id: Id;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
  current: boolean;
}

export const DEGREE_LABEL: Record<DegreeLevel, string> = {
  associate: 'کاردانی',
  bachelor: 'کارشناسی',
  master: 'کارشناسی ارشد',
  phd: 'دکتری',
};
export const LAST_DEGREE_LABEL: Record<LastDegree, string> = { diploma: 'دیپلم', ...DEGREE_LABEL };
export const STUDENT_STATUS_LABEL: Record<StudentStatus, string> = {
  tabriz: 'دانشگاه تبریز',
  other_university: 'سایر دانشگاه‌ها',
  not_student: 'دانشجو نیستم',
};
export const RESIDENCY_LABEL: Record<Residency, string> = { native: 'بومی', non_native: 'غیربومی' };
export const MEMBERSHIP_LABEL: Record<MembershipStatus, string> = {
  pending: 'درخواست عضویت در حال بررسی',
  awaiting_payment: 'در انتظار پرداخت حق عضویت',
  approved: 'عضو تأییدشده',
  rejected: 'درخواست عضویت رد شده',
  cancelled: 'عضویت لغو شده',
};
