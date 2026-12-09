import './live.css';
import { useEffect, useId, useRef, type JSX, type MouseEvent, type SyntheticEvent } from 'react';
import { Hand, Mic, ShieldCheck } from 'lucide-react';
import { T } from '../content';

const CONSENT_KEY = 'ss.liveConsent';

/** Whether the family has already agreed to sending voice to Google for live sessions. */
export const hasLiveConsent: () => boolean = () => {
  try {
    return localStorage.getItem(CONSENT_KEY) === '1';
  } catch {
    return false;
  }
};

/** One-time modal consent sheet shown before opening the microphone for a live Gemini session. */
export function LiveConsent({ open, onAnswer }: { open: boolean; onAnswer: (ok: boolean) => void }): JSX.Element {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const yesRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg || !open) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dlg.open) dlg.showModal();
    yesRef.current?.focus();
    return () => {
      dlg.close();
      if (prev && document.contains(prev)) prev.focus();
    };
  }, [open]);

  const agree = () => {
    try {
      localStorage.setItem(CONSENT_KEY, '1');
    } catch {
      // ignore storage errors
    }
    onAnswer(true);
  };

  const decline = () => onAnswer(false);

  const onCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    decline();
  };

  const onBackdropClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    const inBox = r.width > 0 && r.height > 0
      && e.clientX >= r.left && e.clientX <= r.right
      && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inBox) decline();
  };

  return (
    <dialog
      ref={dialogRef}
      className="consent"
      aria-labelledby={titleId}
      onCancel={onCancel}
      onClick={onBackdropClick}
    >
      <h2 id={titleId} className="consent-title">{T.consentTitle}</h2>
      <ul className="consent-points">
        <li><Mic aria-hidden="true" /><span>{T.consentVoice}</span></li>
        <li><ShieldCheck aria-hidden="true" /><span>{T.consentPrivate}</span></li>
        <li><Hand aria-hidden="true" /><span>{T.consentStop}</span></li>
      </ul>
      <div className="consent-actions">
        <button type="button" className="secondary" onClick={decline}>{T.consentNo}</button>
        <button ref={yesRef} type="button" className="primary" autoFocus onClick={agree}>{T.consentYes}</button>
      </div>
    </dialog>
  );
}
