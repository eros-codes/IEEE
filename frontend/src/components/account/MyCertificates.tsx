'use client';

import Link from 'next/link';
import { useToast } from '@/contexts/ToastContext';
import { dateLong, faDigits } from '@/lib/fa';
import { copyText } from '@/lib/hooks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { Loading } from '@/components/ui/Spinner';
import { PageHead } from './AccountShell';
import styles from './MyCertificates.module.css';
import { useApi } from '@/lib/query';

export interface MyCertificate {
  id: string;
  code: string;
  certType: 'attendance' | 'completion' | 'legacy';
  titleFa: string | null;
  titleEn: string | null;
  scorePercent: number | null;
  issuedAt: string;
  pdfUrl: string | null;
}

const KIND: Record<MyCertificate['certType'], string> = { attendance: 'گواهی حضور', completion: 'گواهی پایان دوره', legacy: 'گواهی' };

/** «گواهی‌ها»: every certificate of mine, with its PDF and the public link anyone can check it on. */
export function MyCertificates() {
  const toast = useToast();

  const { data: list, failed, reload: load } = useApi<MyCertificate[]>('/me/certificates');

  const copy = async (code: string) => ((await copyText(`${window.location.origin}/certificates/${code}`)) ? toast.ok('لینک استعلام کپی شد') : toast.error('کپی نشد'));

  return (
    <>
      <PageHead title="گواهی‌ها" />
      <p className={styles.lead}>هر گواهی کدی دارد که هر کسی می‌تواند آن را در صفحهٔ استعلام بررسی کند؛ پیوند آن را در رزومه یا لینکدین خود قرار دهید.</p>
      {failed ? (
        <div className={styles.empty}>
          <p>{failed}</p>
          <Button variant="secondary" onClick={load}>
            تلاش دوباره
          </Button>
        </div>
      ) : !list ? (
        <Loading />
      ) : list.length === 0 ? (
        <div className={styles.empty}>
          <Icon name="award" size={30} />
          <h2>هنوز گواهی‌ای ندارید</h2>
          <p>با شرکت در رویدادها و به پایان رساندن دوره‌ها، گواهی‌های شما در این بخش گردآوری می‌شوند.</p>
          <div className={styles.emptyActions}>
            <ButtonLink href="/events" variant="secondary">
              رویدادها
            </ButtonLink>
            <ButtonLink href="/courses" variant="secondary">
              دوره‌ها
            </ButtonLink>
          </div>
        </div>
      ) : (
        <ul className={styles.grid}>
          {list.map((c) => (
            <li key={c.id} className={styles.card}>
              <span className={styles.seal} aria-hidden="true">
                <Icon name="award" size={26} />
              </span>
              <div className={styles.body}>
                <Pill tone={c.certType === 'completion' ? 'ok' : 'brand'}>{KIND[c.certType]}</Pill>
                <h2 className={styles.title}>{c.titleFa ?? c.titleEn}</h2>
                <p className={styles.meta}>
                  {dateLong(c.issuedAt)}
                  {c.scorePercent !== null && `، نمره ${faDigits(c.scorePercent)}٪`}
                </p>
                <p className={`mono ltr ${styles.code}`}>{c.code}</p>
              </div>
              <div className={styles.actions}>
                {c.pdfUrl ? (
                  <a className={styles.action} href={c.pdfUrl} target="_blank" rel="noopener noreferrer" download>
                    <Icon name="download" size={16} />
                    دانلود PDF
                  </a>
                ) : (
                  <span className={styles.wait}>PDF در حال آماده‌سازی است</span>
                )}
                <Link className={styles.action} href={`/certificates/${c.code}`}>
                  <Icon name="check" size={16} />
                  صفحهٔ استعلام
                </Link>
                <button type="button" className={styles.action} onClick={() => copy(c.code)}>
                  <Icon name="link" size={16} />
                  کپی لینک
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
