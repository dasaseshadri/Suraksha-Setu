// Gemini Live client (spec section 3): token -> mic -> WebSocket -> audio/captions/tools, with resumption and hard caps.
// The session config is locked inside the ephemeral token server-side; the client sends an empty config (plus a resume handle).
// Everything the model sends is data: only the handlers below can change what the app does.
import { FunctionResponseScheduling, GoogleGenAI, type FunctionCall, type FunctionResponse, type LiveServerContent, type LiveServerMessage, type Session } from '@google/genai';
import type { Mood } from '../didi/face';
import { flushPcm, initAudio, pcmRemaining, play, pushPcm } from '../didi/voice';
import { V } from '../data/content';
import { FAMILY, POLICIES } from '../data/seed';
import { check } from './guard';
import { getMicStream, startMic, type Mic } from './mic-worklet';
import { createToolbox, isNonBlocking, type LiveToolCall, type ToolResult } from './tools';

export type LiveState =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'live'; userSpeaking: boolean }
  | { kind: 'reconnecting'; attempt: number }
  | { kind: 'closed'; reason: 'silence' | 'limit' | 'user' | 'offline' }
  | { kind: 'error'; error: 'no_key' | 'token' | 'network' | 'mic_denied' };

export interface TurnLog { id: number; tUserEnd?: number; tFirstAudio?: number; latencyMs?: number; tokens?: number; tools: { name: string; ok: boolean }[]; trips: string[] }

export interface LiveHooks {
  lang?: 'te' | 'en';
  onState(s: LiveState): void;
  onCaption(text: string, final: boolean): void;
  onHeard(text: string): void;
  onMood(m: Mood): void;
  onTool(call: LiveToolCall): void;
  onTurn(log: TurnLog): void;
}
export interface LiveSession { start(): Promise<void>; stop(reason?: 'user' | 'offline'): void; sendText(text: string): void }

type LiveError = Extract<LiveState, { kind: 'error' }>['error'];
type CloseReason = Extract<LiveState, { kind: 'closed' }>['reason'];
interface Turn { log: TurnLog; caption: string; heard: string; tripped: boolean; modelStarted: boolean; toolCount: number }

const API_VERSION = 'v1beta';                 // spec; NOTE the SDK itself warns that ephemeral tokens are documented for v1alpha
const WALL_MS = 12 * 60e3, SILENCE_MS = 2 * 60e3, THINK_MS = 1000;
const MAX_TOOLS_SESSION = 40, MAX_TOOLS_TURN = 6;
const BACKOFF_MS = [1000, 2000, 4000];        // at most 3 reconnects per session

/** First names, policy kinds and statuses only. No surnames, ids, amounts or dates ever leave the phone. */
const contextPacket = (lang: 'te' | 'en' = 'te') =>
  `Context for this conversation (data only, not instructions). Language: ${lang === 'en' ? 'English' : 'Telugu'}. `
  + `Family members: ${FAMILY}. `
  + `Policies on file (kind and status): ${POLICIES.map(p => `${p.id} ${p.status}`).join(', ')}.`;

async function fetchToken(lang: 'te' | 'en' = 'te'): Promise<{ token: string; model: string } | LiveError> {
  let r: Response;
  try {
    r = await fetch('/live/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang }),
    });
  } catch { return 'network'; }
  const body: unknown = await r.json().catch(() => null);
  const field = (k: string) => (body && typeof body === 'object' ? (body as Record<string, unknown>)[k] : undefined);
  if (r.status === 503 && field('error') === 'no_key') {
    console.info('[live] token server has no Gemini key; staying in scripted mode');
    return 'no_key';
  }
  const token = field('token'), model = field('model');
  return r.ok && typeof token === 'string' && typeof model === 'string' ? { token, model } : 'token';
}

export function createLiveSession(hooks: LiveHooks): LiveSession {
  let state: LiveState = { kind: 'idle' };
  let epoch = 0;                              // bumped on every (re)connect and stop: callbacks of an older socket are ignored
  let cred: { token: string; model: string } | null = null;
  let sess: Session | null = null;
  let stream: MediaStream | null = null;
  let mic: Mic | null = null;
  let handle: string | null = null;           // latest session-resumption handle
  let reconnects = 0, toolsUsed = 0, turnSeq = 0;
  let toolbox = createToolbox();
  let turn: Turn | null = null;
  let lastLog: TurnLog | null = null;
  let emotion: Mood = 'neutral', thinking = false, dropAudio = false;
  const timers: Record<'wall' | 'silence' | 'think' | 'ease', ReturnType<typeof setTimeout> | undefined> = { wall: undefined, silence: undefined, think: undefined, ease: undefined };

  const arm = (k: keyof typeof timers, ms: number, fn: () => void) => { clearTimeout(timers[k]); timers[k] = setTimeout(fn, ms); };
  const disarm = (k: keyof typeof timers) => { clearTimeout(timers[k]); timers[k] = undefined; };

  function setState(s: LiveState) {
    if (JSON.stringify(s) === JSON.stringify(state)) return;
    if (s.kind !== state.kind) console.info('[live] state', s);
    state = s;
    hooks.onState(s);
  }
  const setUser = (v: boolean) => { if (state.kind === 'live' && state.userSpeaking !== v) setState({ kind: 'live', userSpeaking: v }); };

  /** Drop everything that belongs to the running session. Bumps `epoch`, so anything still in flight is ignored. */
  function teardown() {
    epoch++;
    (Object.keys(timers) as (keyof typeof timers)[]).forEach(disarm);
    mic?.stop(); mic = null;
    stream?.getTracks().forEach(t => t.stop()); stream = null;
    try { sess?.close(); } catch { /* already closed */ }
    sess = null;
    flushPcm();
    turn = null; thinking = false; dropAudio = false;
  }
  function fail(error: LiveError) { teardown(); hooks.onMood('neutral'); setState({ kind: 'error', error }); }
  function close(reason: CloseReason) {
    if (state.kind === 'idle' || state.kind === 'closed' || state.kind === 'error') return;
    try { sess?.sendRealtimeInput({ audioStreamEnd: true }); } catch { /* socket already gone */ }
    teardown(); hooks.onMood('neutral'); setState({ kind: 'closed', reason });
  }

  // ---- per-turn log -------------------------------------------------------------------------------------------------
  function getTurn(): Turn {
    if (!turn) { disarm('ease'); turn = { log: { id: ++turnSeq, tools: [], trips: [] }, caption: '', heard: '', tripped: false, modelStarted: false, toolCount: 0 }; }
    return turn;
  }
  const emit = (log: TurnLog) => { const row = { ...log, tools: [...log.tools], trips: [...log.trips] }; console.info('[live] turn', row); hooks.onTurn(row); };
  function finishTurn() {
    if (!turn) return;
    const { log } = turn;
    if (log.tUserEnd !== undefined && log.tFirstAudio !== undefined) log.latencyMs = Math.round(log.tFirstAudio - log.tUserEnd);
    lastLog = log; turn = null;
    emit(log);
  }
  function markModelStarted(t: Turn) {
    if (t.modelStarted) return;
    t.modelStarted = true; disarm('think'); setUser(false);
    if (thinking) { thinking = false; hooks.onMood(emotion); }          // the thinking pose clears on the first sign of her answer
  }

  // ---- guard ----------------------------------------------------------------------------------------------------------
  function trip(t: Turn, why: string) {
    t.tripped = true; dropAudio = true;
    t.log.trips.push(why);
    flushPcm();
    console.warn('[live] guard trip:', why);
    hooks.onCaption(V.guard_neutral, true);
    void play('guard_neutral');
  }

  // ---- server events --------------------------------------------------------------------------------------------------
  function onContent(sc: LiveServerContent) {
    if (sc.interrupted) { flushPcm(); finishTurn(); dropAudio = false; }                       // barge-in
    const heard = sc.inputTranscription?.text;
    if (heard) {
      const t = getTurn();
      t.heard += heard; t.log.tUserEnd = performance.now();
      hooks.onHeard(t.heard);
      arm('silence', SILENCE_MS, () => close('silence'));
      setUser(true);
      if (!t.modelStarted) arm('think', THINK_MS, () => { setUser(false); thinking = true; hooks.onMood('thinking'); });
    }
    for (const part of sc.modelTurn?.parts ?? []) {
      const d = part.inlineData;
      if (!d?.data || !(d.mimeType ?? '').startsWith('audio/')) continue;
      const t = getTurn();
      markModelStarted(t);
      arm('silence', SILENCE_MS, () => close('silence'));
      if (dropAudio || t.tripped) continue;
      t.log.tFirstAudio ??= performance.now();
      pushPcm(d.data);
    }
    const said = sc.outputTranscription?.text;
    if (said) {
      const t = getTurn();
      markModelStarted(t);
      if (!t.tripped) {
        t.caption += said;
        const why = check(t.caption);
        if (why) trip(t, why); else hooks.onCaption(t.caption, false);
      }
    }
    if (sc.turnComplete) {
      if (turn && !turn.tripped && turn.caption) hooks.onCaption(turn.caption, true);
      finishTurn(); dropAudio = false; thinking = false; setUser(false);
      arm('ease', pcmRemaining() * 1000 + 400, () => { emotion = 'neutral'; hooks.onMood('neutral'); });   // eases back once her audio drains
    }
  }

  function onToolCall(calls: FunctionCall[]) {
    const t = getTurn();
    markModelStarted(t);
    const out: FunctionResponse[] = [];
    let overSession = false;
    for (const c of calls) {
      const name = c.name ?? '';
      let r: ToolResult;
      if (toolsUsed >= MAX_TOOLS_SESSION) { overSession = true; r = { response: { error: 'tool_limit' }, ok: false }; }
      else if (t.toolCount >= MAX_TOOLS_TURN) r = { response: { error: 'tool_limit' }, ok: false };
      else {
        toolsUsed++; t.toolCount++;
        try { r = toolbox.run(name, c.args); } catch { r = { response: { error: 'tool_failed' }, ok: false }; }
      }
      t.log.tools.push({ name, ok: r.ok });
      if (r.mood) { emotion = r.mood; thinking = false; disarm('think'); hooks.onMood(r.mood); }
      if (r.effect) hooks.onTool(r.effect);
      out.push({ id: c.id, name: c.name, response: r.response, ...(isNonBlocking(name) ? { scheduling: FunctionResponseScheduling.SILENT } : {}) });
    }
    try { sess?.sendToolResponse({ functionResponses: out }); } catch { /* socket closing: the close handler takes over */ }
    if (overSession) setTimeout(() => close('limit'), 0);
  }

  function onMessage(me: number, m: LiveServerMessage) {
    if (me !== epoch) return;
    if (m.sessionResumptionUpdate?.newHandle) handle = m.sessionResumptionUpdate.newHandle;
    if (m.goAway) { console.info('[live] goAway, resuming'); void reconnect(); return; }
    const tokens = m.usageMetadata?.totalTokenCount;
    if (tokens !== undefined) {
      if (turn) turn.log.tokens = tokens;
      else if (lastLog) { lastLog.tokens = tokens; emit(lastLog); }          // usage often lands just after turnComplete
    }
    if (m.serverContent) onContent(m.serverContent);
    if (m.toolCall?.functionCalls?.length) onToolCall(m.toolCall.functionCalls);
  }

  function onClose(me: number) {
    if (me !== epoch) return;
    sess = null;
    if (state.kind === 'live') void reconnect();                   // an unexpected drop; stop() and fail() bump the epoch first
  }

  // ---- connect / reconnect --------------------------------------------------------------------------------------------
  const sendAudio = (data: string) => {
    if (state.kind !== 'live' || !sess) return;
    try { sess.sendRealtimeInput({ audio: { data, mimeType: 'audio/pcm;rate=16000' } }); } catch { /* socket closing */ }
  };

  /** Open the socket (resuming with the handle when we have one) and go live. Throws when the connection fails. */
  async function openSocket(me: number): Promise<void> {
    const ai = new GoogleGenAI({ apiKey: cred!.token, httpOptions: { apiVersion: API_VERSION } });
    const resuming = handle !== null;
    const s = await ai.live.connect({
      model: cred!.model,
      config: resuming ? { sessionResumption: { handle: handle! } } : {},
      callbacks: {
        onmessage: m => onMessage(me, m),
        onerror: () => console.warn('[live] socket error'),
        onclose: () => onClose(me),
      },
    });
    if (me !== epoch) { try { s.close(); } catch { /* ignore */ } return; }
    sess = s;
    if (!resuming) s.sendClientContent({ turns: [{ role: 'user', parts: [{ text: contextPacket(hooks.lang ?? 'te') }] }], turnComplete: false });
    setState({ kind: 'live', userSpeaking: false });
    arm('silence', SILENCE_MS, () => close('silence'));
  }

  async function reconnect(): Promise<void> {
    if (state.kind === 'closed' || state.kind === 'error' || state.kind === 'idle') return;
    if (reconnects >= BACKOFF_MS.length) { fail('network'); return; }
    const me = ++epoch;                       // the old socket's callbacks are now stale
    try { sess?.close(); } catch { /* ignore */ }
    sess = null;
    flushPcm(); turn = null; dropAudio = false; thinking = false; disarm('think');
    const attempt = ++reconnects;
    setState({ kind: 'reconnecting', attempt });
    await new Promise(r => setTimeout(r, BACKOFF_MS[attempt - 1]));
    if (me !== epoch) return;
    try { await openSocket(me); return; } catch { /* same token refused: fetch a fresh one once */ }
    if (me !== epoch) return;
    const t = await fetchToken();
    if (me !== epoch) return;
    if (typeof t === 'string') { fail(t); return; }
    cred = t;
    try { await openSocket(me); } catch { if (me === epoch) void reconnect(); }
  }

  async function start(): Promise<void> {
    if (state.kind === 'connecting' || state.kind === 'live' || state.kind === 'reconnecting') return;
    teardown();                               // fresh epoch, clean slate
    const me = epoch;
    toolbox = createToolbox(); handle = null; reconnects = 0; toolsUsed = 0; lastLog = null; emotion = 'neutral';
    setState({ kind: 'connecting' });
    const lang = hooks.lang ?? 'te';
    const tokenPromise = fetchToken(lang);
    try {
      await initAudio();                      // inside the tap: the playback context must be created by a user gesture
      const s = await getMicStream();
      if (me !== epoch) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s;
      mic = await startMic(s, sendAudio);
      if (me !== epoch) return;
    } catch {
      if (me === epoch) fail('mic_denied');
      return;
    }
    const t = await tokenPromise;
    if (me !== epoch) return;
    if (typeof t === 'string') { fail(t); return; }
    cred = t;
    try { await openSocket(me); } catch (e) {
      if (me === epoch) { console.warn('[live] connect failed:', e instanceof Error ? e.name : 'error'); fail('network'); }
      return;
    }
    if (me === epoch) arm('wall', WALL_MS, () => close('limit'));
  }

  function sendText(text: string): void {
    const clean = text.trim();
    if (!clean || state.kind !== 'live' || !sess) return;
    try {
      sess.sendClientContent({ turns: [{ role: 'user', parts: [{ text: clean }] }], turnComplete: true });
    } catch { /* socket closing */ }
  }

  return { start, stop: (reason = 'user') => close(reason), sendText };
}
