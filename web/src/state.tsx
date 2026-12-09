import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { chat as chatApi, getMe, setDevUser, type ChatInput } from './api';
import { translate, type TKey } from './i18n';
import type { ChatPayload, ChecklistCard, DeadlineCard, Lang, Me } from './types';

export type Route = { screen: 'home' | 'chat' | 'documents' | 'families'; param?: string };
type SendInput = { message?: string; event?: ChatInput['event'] };
export type AgentTurn = { id: string; role: 'agent'; steps: string[]; payload?: ChatPayload; error?: string; queued?: boolean; input?: SendInput };
export type Turn = { id: string; role: 'user'; text: string } | AgentTurn;
type Claim = { checklist: ChecklistCard; deadline?: DeadlineCard } | null;

export const DEMO_USERS = [
  { id: 'lakshmi', label: 'Lakshmi' },
  { id: 'ravi', label: 'Ravi' },
  { id: 'salma', label: 'Salma' },
  { id: 'anitha', label: 'Anitha (field worker)' },
];

function parseHash(): Route {
  const [, screen, param] = window.location.hash.split('/');
  const s = (['home', 'chat', 'documents', 'families'] as const).find((x) => x === screen) ?? 'home';
  return { screen: s, param: param ? decodeURIComponent(param) : undefined };
}

// localStorage can be unavailable (private mode, blocked storage); the app must work without it.
const store = {
  get<T>(k: string): T | null {
    try {
      const v = localStorage.getItem(k);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* not persisted */
    }
  },
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Cached = { turns: Turn[]; claim: Claim; threadId?: string; outbox: { agentId: string; input: SendInput }[] };
const cacheKey = (user: string) => `ss.cache.${user}`;
const loadCache = (user: string): Cached => store.get<Cached>(cacheKey(user)) ?? { turns: [], claim: null, outbox: [] };

function useAppState() {
  const [user, setUserState] = useState(() => store.get<string>('ss.user') ?? 'lakshmi');
  const [lang, setLangState] = useState<Lang>(() => store.get<Lang>('ss.lang') ?? 'te');
  const [me, setMe] = useState<Me | null>(() => store.get<Me>(`ss.me.${user}`));
  const [route, setRoute] = useState<Route>(parseHash);
  const initial = useRef(loadCache(user));
  const [turns, setTurns] = useState<Turn[]>(initial.current.turns);
  const [claim, setClaim] = useState<Claim>(initial.current.claim);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [activeFamily, setActiveFamily] = useState<string | undefined>();
  const [pendingDocType, setPendingDocType] = useState<string | undefined>();
  const threadId = useRef<string | undefined>(initial.current.threadId);
  const outbox = useRef(initial.current.outbox);

  setDevUser(user);

  useEffect(() => {
    const onHash = () => {
      const apply = () => setRoute(parseHash());
      if (document.startViewTransition && !reducedMotion()) document.startViewTransition(() => flushSync(apply));
      else apply();
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    let live = true;
    getMe()
      .then((m) => {
        if (!live) return;
        setMe(m);
        store.set(`ss.me.${user}`, m);
      })
      .catch(() => undefined); // offline: keep the cached profile
    return () => {
      live = false;
    };
  }, [user]);

  // Keep the last conversation and claim on the device so the app is useful with no signal.
  useEffect(() => {
    const finished = turns.filter((x) => x.role === 'user' || x.payload || x.queued).slice(-20);
    store.set(cacheKey(user), { turns: finished, claim, threadId: threadId.current, outbox: outbox.current });
  }, [turns, claim, user]);

  const setUser = useCallback((id: string) => {
    store.set('ss.user', id);
    setDevUser(id);
    const cached = loadCache(id);
    setUserState(id);
    setMe(store.get<Me>(`ss.me.${id}`));
    setTurns(cached.turns);
    setClaim(cached.claim);
    threadId.current = cached.threadId;
    outbox.current = cached.outbox;
    setActiveFamily(undefined);
  }, []);

  const setLang = useCallback((l: Lang) => {
    store.set('ss.lang', l);
    setLangState(l);
  }, []);

  const go = useCallback((screen: Route['screen'], param?: string) => {
    window.location.hash = `/${screen}${param ? `/${encodeURIComponent(param)}` : ''}`;
  }, []);

  const t = useCallback((key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);

  const updateAgent = useCallback((id: string, patch: (x: AgentTurn) => Partial<AgentTurn>) => {
    setTurns((prev) => prev.map((x) => (x.id === id && x.role === 'agent' ? { ...x, ...patch(x) } : x)));
  }, []);

  const run = useCallback(
    async (agentId: string, input: SendInput) => {
      updateAgent(agentId, () => ({ steps: [], error: undefined, queued: false, input }));
      setBusy(true);
      try {
        const payload = await chatApi({ ...input, threadId: threadId.current, language: lang, familyId: activeFamily }, (node) =>
          updateAgent(agentId, (x) => ({ steps: [...x.steps, node] })),
        );
        threadId.current = payload.threadId;
        updateAgent(agentId, () => ({ payload }));
        const checklist = payload.cards.find((c): c is ChecklistCard => c.type === 'checklist');
        if (checklist) setClaim({ checklist, deadline: payload.cards.find((c): c is DeadlineCard => c.type === 'deadline') });
        return payload;
      } catch {
        updateAgent(agentId, () => ({ error: translate(lang, navigator.onLine ? 'error.generic' : 'offline.queued') }));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [activeFamily, lang, updateAgent],
  );

  const send = useCallback(
    async (input: SendInput, opts: { navigate?: boolean } = {}) => {
      if (opts.navigate !== false) go('chat');
      const agentId = crypto.randomUUID();
      const offline = !navigator.onLine;
      setTurns((prev) => [
        ...prev,
        ...(input.message ? [{ id: crypto.randomUUID(), role: 'user' as const, text: input.message }] : []),
        { id: agentId, role: 'agent', steps: [], queued: offline, input },
      ]);
      if (offline) {
        outbox.current = [...outbox.current, { agentId, input }];
        return null;
      }
      return run(agentId, input);
    },
    [go, run],
  );

  const retry = useCallback((agentId: string, input: SendInput) => void run(agentId, input), [run]);

  // Send queued questions as soon as the connection is back.
  useEffect(() => {
    const flush = async () => {
      setOnline(true);
      const queue = outbox.current;
      outbox.current = [];
      for (const item of queue) await run(item.agentId, item.input);
    };
    const offline = () => setOnline(false);
    window.addEventListener('online', flush);
    window.addEventListener('offline', offline);
    if (navigator.onLine && outbox.current.length) void flush();
    return () => {
      window.removeEventListener('online', flush);
      window.removeEventListener('offline', offline);
    };
  }, [run]);

  return useMemo(
    () => ({
      user,
      setUser,
      lang,
      setLang,
      t,
      me,
      route,
      go,
      turns,
      busy,
      send,
      retry,
      claim,
      online,
      activeFamily,
      setActiveFamily,
      pendingDocType,
      setPendingDocType,
    }),
    [user, setUser, lang, setLang, t, me, route, go, turns, busy, send, retry, claim, online, activeFamily, pendingDocType],
  );
}

type AppState = ReturnType<typeof useAppState>;
const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useAppState()}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}
