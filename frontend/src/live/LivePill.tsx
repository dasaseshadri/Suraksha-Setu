import './live.css';
import type { JSX } from 'react';
import { AudioLines, CircleAlert, Loader, Mic, MoonStar, RefreshCw, TimerOff, WifiOff, type LucideIcon } from 'lucide-react';
import { T } from '../content';
import type { LiveState } from './session';

type PillView = { icon: LucideIcon; text: string; spin?: boolean; live?: boolean };

function pillView(state: LiveState): PillView | null {
  switch (state.kind) {
    case 'idle':
      return null;
    case 'connecting':
      return { icon: Loader, text: T.liveConnecting, spin: true };
    case 'live':
      return {
        icon: state.userSpeaking ? Mic : AudioLines,
        text: state.userSpeaking ? T.liveYouSpeak : T.liveListening,
        live: true,
      };
    case 'reconnecting':
      return { icon: RefreshCw, text: T.liveReconnecting(state.attempt), spin: true };
    case 'closed':
      if (state.reason === 'user') return null;
      return {
        silence: { icon: MoonStar, text: T.liveClosedSilence },
        limit: { icon: TimerOff, text: T.liveClosedLimit },
        offline: { icon: WifiOff, text: T.liveClosedOffline },
      }[state.reason];
    case 'error':
      return { icon: CircleAlert, text: T.liveErr[state.error] };
  }
}

/** Status pill in the top bar showing the Gemini Live connection state. */
export function LivePill({ state }: { state: LiveState }): JSX.Element | null {
  const view = pillView(state);
  if (!view) return null;
  const Icon = view.icon;
  return (
    <div className={`pill live-pill live-${state.kind}`} role="status">
      <Icon aria-hidden="true" className={view.spin ? 'spin' : undefined} />
      {view.live && <span className="live-dot" aria-hidden="true" />}
      <span>{view.text}</span>
    </div>
  );
}

/** Dev preview: maps a ?pill= query value to a fixture state, or null if absent/unknown. */
export function pillPreview(q: string | null): LiveState | null {
  switch (q) {
    case 'connecting': return { kind: 'connecting' };
    case 'live': return { kind: 'live', userSpeaking: false };
    case 'speaking': return { kind: 'live', userSpeaking: true };
    case 'reconnecting': return { kind: 'reconnecting', attempt: 2 };
    case 'silence': return { kind: 'closed', reason: 'silence' };
    case 'limit': return { kind: 'closed', reason: 'limit' };
    case 'offline': return { kind: 'closed', reason: 'offline' };
    case 'no_key': return { kind: 'error', error: 'no_key' };
    case 'token': return { kind: 'error', error: 'token' };
    case 'network': return { kind: 'error', error: 'network' };
    case 'mic_denied': return { kind: 'error', error: 'mic_denied' };
    default: return null;
  }
}
