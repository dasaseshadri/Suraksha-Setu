import { useEffect, useRef, useState } from 'react';
import { createLiveSession, type LiveSession, type LiveState } from '../live/session';
import type { LiveToolCall } from '../live/tools';
import { hasLiveConsent } from '../live/LiveConsent';
import { hush } from '../didi/voice';
import { didi } from './DemoDidi';
import { viewFor, type QId } from './liveMap';
import type { Lang } from './lang';

export function useLive(lang: Lang, onView: (v: QId | 'ui', call: LiveToolCall) => void) {
  const [state, setState] = useState<LiveState>({ kind: 'idle' });
  const [caption, setCaption] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);          // one-time consent sheet
  const view = useRef(onView);
  useEffect(() => { view.current = onView; });           // latest callback, session not recreated
  const ref = useRef<LiveSession | null>(null);
  const activeLang = useRef<Lang>(lang);

  useEffect(() => {
    if (activeLang.current === lang) return;
    activeLang.current = lang;
    ref.current?.stop('user');                           // language switched: next Speak starts a session in the new language
    ref.current = null;
    setCaption(null);
  }, [lang]);

  const session = () => (ref.current ??= createLiveSession({
    lang,
    onState: s => { setState(s); didi.listening = s.kind === 'live' && s.userSpeaking; },
    onCaption: text => setCaption(text),
    onHeard: () => {},
    onMood: m => { didi.mood = m; },
    onTool: call => { const v = viewFor(call); if (v) view.current(v, call); else console.info('[live] no view for', call); },
    onTurn: () => {},
  }));
  useEffect(() => () => ref.current?.stop('user'), []);  // leaving the screen stops Live + mic

  const busy = state.kind === 'connecting' || state.kind === 'live' || state.kind === 'reconnecting';
  const start = () => { hush(); setCaption(null); void session().start(); };
  const toggle = () => { if (busy) session().stop('user'); else if (!hasLiveConsent()) setAsking(true); else start(); };
  const stop = () => { if (busy) session().stop('user'); };
  const sendText = (text: string) => { ref.current?.sendText(text); };
  const answerConsent = (ok: boolean) => { setAsking(false); if (ok) start(); };
  return { state, caption, busy, asking, toggle, stop, sendText, answerConsent };
}
