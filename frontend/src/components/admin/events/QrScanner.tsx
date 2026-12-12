'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import styles from './Attendance.module.css';

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };

/**
 * The phone's back camera, reading ticket QR codes. Uses the browser's own BarcodeDetector where it has one and
 * the small jsQR library elsewhere (loaded only when the camera is turned on). The same code isn't reported twice
 * within a few seconds, so holding a ticket in front of the camera checks it in once.
 */
export function QrScanner({ onCode, paused }: { onCode: (code: string) => void; paused?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // read the latest props from inside the scanning loop without restarting the camera when they change
  const emit = useEffectEvent((code: string) => onCode(code));
  const isPaused = useEffectEvent(() => !!paused);

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const last = { code: '', at: 0 };
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const Native = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
        let detector: Detector | null = null;
        if (Native && (!Native.getSupportedFormats || (await Native.getSupportedFormats()).includes('qr_code'))) detector = new Native({ formats: ['qr_code'] });
        const jsQR = detector ? null : (await import('jsqr')).default;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const tick = async () => {
          if (stop) return;
          try {
            if (!isPaused() && v.readyState >= 2 && v.videoWidth) {
              let code: string | null = null;
              if (detector) code = (await detector.detect(v))[0]?.rawValue ?? null;
              else if (jsQR && ctx) {
                const w = Math.min(640, v.videoWidth);
                const h = Math.round((v.videoHeight * w) / v.videoWidth);
                canvas.width = w;
                canvas.height = h;
                ctx.drawImage(v, 0, 0, w, h);
                code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data ?? null;
              }
              const now = Date.now();
              if (code && (code !== last.code || now - last.at > 4000)) {
                last.code = code;
                last.at = now;
                emit(code.trim());
              }
            }
          } catch {
            /* a frame the detector couldn't read: try the next one */
          }
          timer = setTimeout(() => void tick(), 250);
        };
        void tick();
      } catch (e) {
        setOn(false);
        const name = (e as Error).name;
        setErr(
          name === 'NotAllowedError'
            ? 'اجازهٔ دوربین داده نشد؛ از تنظیمات مرورگر اجازه بده یا کد بلیت رو تایپ کن.'
            : name === 'NotFoundError' || (e as Error).message === 'nocam'
              ? 'دوربینی پیدا نشد؛ کد بلیت رو تایپ کن.'
              : 'دوربین روشن نشد؛ کد بلیت رو تایپ کن.',
        );
      }
    })();
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on]);

  return (
    <div className={styles.scanner}>
      <div className={styles.viewport}>
        <video ref={video} className={on ? styles.video : styles.hidden} muted playsInline aria-label="تصویر دوربین برای اسکن بلیت" />
        {on ? (
          <span className={styles.frame} aria-hidden="true" />
        ) : (
          <div className={styles.camOff}>
            <Icon name="camera" size={26} />
            <Button size="sm" variant="secondary" onClick={() => (setErr(null), setOn(true))}>
              روشن کردن دوربین
            </Button>
          </div>
        )}
      </div>
      {on && (
        <Button size="sm" variant="ghost" onClick={() => setOn(false)}>
          خاموش کردن دوربین
        </Button>
      )}
      {err && (
        <p className={styles.camErr} role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
