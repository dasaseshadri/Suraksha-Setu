import type { ChatPayload, FamilySummary, Lang, Me, Review } from './types';

const BASE = '/api/v1';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let devUser = 'lakshmi';
export const setDevUser = (id: string) => (devUser = id);

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(BASE + path, { ...init, headers: { 'x-dev-user': devUser, ...init.headers } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.title ?? res.statusText);
  return body as T;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export type ChatInput = {
  message?: string;
  threadId?: string;
  language: Lang;
  familyId?: string;
  event?: { type: 'document_confirmed'; docType: string };
};

/** Streams agent steps (SSE `status`) and resolves with the `final` payload. */
export async function chat(input: ChatInput, onStep: (node: string) => void, signal?: AbortSignal): Promise<ChatPayload> {
  const res = await fetch(BASE + '/agent/chat', {
    ...json(input),
    headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'x-dev-user': devUser },
    signal,
  });
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.title ?? 'Request failed');
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data = /^data: (.+)$/m.exec(block)?.[1];
      if (!event || !data) continue;
      const parsed = JSON.parse(data);
      if (event === 'status') onStep(parsed.node);
      if (event === 'final') return parsed as ChatPayload;
      if (event === 'error') throw new ApiError(500, parsed.title);
    }
  }
  throw new ApiError(500, 'The answer was interrupted');
}

export const getMe = () => request<Me>('/agent/me');

export function uploadDocument(file: File, opts: { source: 'camera' | 'file'; docTypeHint?: string; language: Lang; familyId?: string }) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('source', opts.source);
  fd.append('language', opts.language);
  if (opts.docTypeHint) fd.append('docTypeHint', opts.docTypeHint);
  if (opts.familyId) fd.append('familyId', opts.familyId);
  return request<Review>('/agent/documents', { method: 'POST', body: fd });
}

export const confirmDocument = (uploadId: string, fields: Record<string, string>) =>
  request<{ status: string; docType: string }>(`/agent/documents/${uploadId}/confirm`, json({ fields }));

export const rejectDocument = (uploadId: string) => request(`/agent/documents/${uploadId}/reject`, json({}));

export const getFamilies = (lang: Lang) => request<{ families: FamilySummary[] }>(`/field/families?lang=${lang}`);

export const getClaimPacket = (familyId: string, lang: Lang) =>
  request<FamilySummary & { preparedBy: string; generatedOn: string }>(`/field/families/${familyId}/claim-packet?lang=${lang}`);
