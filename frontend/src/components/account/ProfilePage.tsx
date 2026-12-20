'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ApiError, api, errorText } from '@/lib/api';
import { faDigits } from '@/lib/fa';
import type { Me, Profile } from '@/lib/types';
import { Avatar } from '../layout/Avatar';
import { Button } from '../ui/Button';
import { FormError } from '../ui/Form';
import { Icon } from '../ui/Icon';
import { Loading } from '../ui/Spinner';
import { PageHead, Panel } from './AccountShell';
import {
  EducationFields,
  PersonalFields,
  ResidenceFields,
  eduDto,
  eduFrom,
  focusFirstError,
  hasErrors,
  personalDto,
  personalFrom,
  resDto,
  resFrom,
  validateEdu,
  validatePersonal,
  identityEmpty,
  validateRes,
  type EduErrors,
  type EduState,
  type PersonalErrors,
  type PersonalState,
  type ResErrors,
  type ResState,
} from './ProfileFields';
import { SecurityPanel } from './SecurityPanel';
import styles from './ProfilePage.module.css';
import { useAdopt, useApi } from '@/lib/query';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function ProfilePage() {
  const { user, setUser, reload } = useAuth();
  const toast = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);

  const [personal, setPersonal] = useState<PersonalState | null>(null);
  const [edu, setEdu] = useState<EduState | null>(null);
  const [res, setRes] = useState<ResState | null>(null);
  const [saved, setSaved] = useState<{ personal: PersonalState; edu: EduState; res: ResState } | null>(null);
  const [pErr, setPErr] = useState<PersonalErrors>({});
  const [eErr, setEErr] = useState<EduErrors>({});
  const [rErr, setRErr] = useState<ResErrors>({});
  const [specsExist, setSpecsExist] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const adopt = useCallback((pr: Profile) => {
    const s = { personal: personalFrom(pr), edu: eduFrom(pr.education), res: resFrom(pr.residence) };
    setSaved(s);
    setProfile(pr);
    setPersonal(s.personal);
    setEdu(s.edu);
    setRes(s.res);
  }, []);

  // the form's copy of the profile (manual: never refetched under an edit); adopt() also runs after each save
  const stored = useApi<Profile>('/me/profile', { manual: true });
  useAdopt(stored.data, adopt);
  const loadError = stored.failed;

  const dirty = !!saved && !!personal && !!edu && !!res && (!same(personal, saved.personal) || !same(edu, saved.edu) || !same(res, saved.res));

  // don't lose unsaved edits by closing the tab
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (loadError) return <FormError>{loadError}</FormError>;
  if (!profile || !personal || !edu || !res || !user) return <Loading />;

  const identityLocked = !!(profile.user.nationalCode || profile.user.foreignId);
  const percent = completion(profile, user);

  async function save() {
    if (!personal || !edu || !res || !saved) return;
    const pChanged = !same(personal, saved.personal);
    const eChanged = !same(edu, saved.edu);
    const rChanged = !same(res, saved.res) || (eChanged && !!profile?.residence);
    // the identity number and birth date are optional here (membership asks for them); once one is typed, both are checked
    const withIdentity = identityLocked || !identityEmpty(personal);
    const pe = pChanged ? validatePersonal(personal, { english: true, identity: withIdentity }) : {};
    const ee = eChanged ? validateEdu(edu, specsExist) : {};
    const re = rChanged ? validateRes(res, edu.studentStatus) : {};
    setPErr(pe);
    setEErr(ee);
    setRErr(re);
    if (hasErrors(pe) || hasErrors(ee) || hasErrors(re)) {
      focusFirstError();
      return;
    }
    setBusy(true);
    setError(null);
    let latest: Profile | null = null;
    try {
      if (pChanged) {
        try {
          latest = await api<Profile>('/me/profile', {
            method: 'PATCH',
            json: personalDto(personal, { identity: !identityLocked && withIdentity, birth: withIdentity, english: true }),
          });
        } catch (e) {
          if (e instanceof ApiError && (e.code === 'id_taken' || e.code === 'one_id_only')) setPErr(personal.foreign ? { foreignId: e.message } : { nationalCode: e.message });
          throw e;
        }
      }
      if (eChanged) {
        try {
          latest = await api<Profile>('/me/education', { method: 'PUT', json: eduDto(edu) });
        } catch (e) {
          if (e instanceof ApiError && e.field) setEErr({ [e.field]: e.message });
          throw e;
        }
      }
      // changing student ↔ non-student drops the old residence on the server; send the form's version again
      if (rChanged && (res.provinceId || profile?.residence)) {
        try {
          latest = await api<Profile>('/me/residence', { method: 'PUT', json: resDto(res, edu.studentStatus) });
        } catch (e) {
          if (e instanceof ApiError && e.field) setRErr({ [e.field === 'poBox' ? 'postOrBox' : e.field]: e.message });
          throw e;
        }
      }
      if (latest) adopt(latest);
      await reload(); // names / completion shown in the header and sidebar
      toast.ok('تغییرات ذخیره شد');
    } catch (e) {
      if (latest) adopt(latest);
      setError(errorText(e));
      focusFirstError();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="پروفایل">
        <div className={styles.ring} style={{ ['--p' as string]: percent }} aria-label={`پروفایل شما ٪${faDigits(percent)} کامل است`}>
          <span>٪{faDigits(percent)}</span>
        </div>
        <span className={styles.ringText}>پروفایل شما ٪{faDigits(percent)} کامل است</span>
        <Button onClick={() => void save()} loading={busy} disabled={!dirty}>
          <Icon name="check" size={16} />
          ذخیرهٔ تغییرات
        </Button>
      </PageHead>

      <FormError>{error}</FormError>

      <Panel title="اطلاعات شخصی" id="personal">
        <AvatarRow user={user} onChange={(avatarUrl) => setUser({ ...user, avatarUrl })} />
        <PersonalFields
          value={personal}
          onChange={(p) => {
            setPersonal(p);
            setPErr({});
          }}
          errors={pErr}
          identityLocked={identityLocked}
          identityOptional={!identityLocked}
          english
        />
      </Panel>

      <Panel title="اطلاعات تحصیلی" id="education">
        <EducationFields
          value={edu}
          onChange={(e) => {
            setEdu(e);
            setEErr({});
          }}
          errors={eErr}
          onSpecsKnown={setSpecsExist}
          entryYear
          locked={!!profile.education?.verifiedAt}
        />
      </Panel>

      <Panel title="محل سکونت" id="residence">
        <p className={styles.muted}>تنها برای درخواست عضویت لازم است؛ اگر قصد عضویت ندارید، می‌توانید آن را خالی بگذارید.</p>
        {!edu.studentStatus ? (
          <p className={styles.muted}>ابتدا اطلاعات تحصیلی را کامل کنید.</p>
        ) : (
          <ResidenceFields
            value={res}
            onChange={(r) => {
              setRes(r);
              setRErr({});
            }}
            errors={rErr}
            status={edu.studentStatus}
          />
        )}
      </Panel>

      {dirty && (
        <div className={styles.sticky}>
          <span>تغییرات ذخیره‌نشده دارید</span>
          <Button
            variant="secondary"
            onClick={() => saved && (setPersonal(saved.personal), setEdu(saved.edu), setRes(saved.res), setPErr({}), setEErr({}), setRErr({}))}
            disabled={busy}
          >
            لغو
          </Button>
          <Button onClick={() => void save()} loading={busy}>
            ذخیره
          </Button>
        </div>
      )}

      <SecurityPanel user={user} onUser={(u: Me) => setUser(u)} />
    </>
  );
}

/** Rough share of what the branch asks for: names, identity, birth date, verified e-mail, education, residence, English names. */
function completion(p: Profile, u: Me): number {
  const checks = [
    // what everyone needs; the identity number, birth date and residence count only for membership, so not here
    !!(p.user.firstNameFa && p.user.lastNameFa),
    !!u.emailVerifiedAt,
    !!p.education,
    !!(p.user.firstNameEn && p.user.lastNameEn),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function AvatarRow({ user, onChange }: { user: Me; onChange: (url: string | null) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(f: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      toast.error('تنها عکس JPG، PNG یا WebP');
      return;
    }
    if (f.size > 2 * 1024 * 1024) {
      toast.error('حجم عکس حداکثر ۲ مگابایت');
      return;
    }
    const body = new FormData();
    body.append('file', f);
    setBusy(true);
    try {
      const r = await api<{ avatarUrl: string }>('/me/avatar', { method: 'POST', body });
      onChange(r.avatarUrl);
      toast.ok('عکس پروفایل تغییر کرد');
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api('/me/avatar', { method: 'DELETE' });
      onChange(null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.avatarRow}>
      <Avatar user={user} size={64} />
      <div className={styles.avatarActions}>
        <Button variant="secondary" onClick={() => input.current?.click()} loading={busy}>
          <Icon name="camera" size={16} />
          {user.avatarUrl ? 'تغییر عکس' : 'افزودن عکس'}
        </Button>
        {user.avatarUrl && (
          <Button variant="ghost" onClick={() => void remove()} disabled={busy}>
            حذف عکس
          </Button>
        )}
        <span className={styles.muted}>JPG، PNG یا WebP، حداکثر ۲ مگابایت</span>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label="عکس پروفایل"
        onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
      />
    </div>
  );
}
