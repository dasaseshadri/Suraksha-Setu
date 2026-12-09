// Documents tab: files grouped by policy, an inline preview (PDF or image), upload of a new document, and attaching a
// file to a record that has none. The server decides the real file type; the checks here only save a round trip.
import { ExternalLink, Eye, FileImage, FileText, Paperclip, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { api, ApiError, type Doc } from './api';
import { Chip } from './Chip';
import type { PanelCtx } from './ctx';
import { useCopy, useFormat } from './copy';
import { useAction } from './hooks';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png'];
const fileProblem = (file: File | undefined) => !file ? 'empty_file' : file.size > MAX_BYTES ? 'file_too_large' : !ALLOWED.includes(file.type) ? 'unsupported_type' : null;

function Preview({ familyId, doc, onClose }: { familyId: number; doc: Doc; onClose: () => void }) {
  const c = useCopy();
  const url = api.fileUrl(familyId, doc.id);
  const box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, [doc.id]);
  return (
    <section ref={box} className="V-preview" aria-label={`${c.preview}: ${doc.filename}`}>
      <header>
        <b title={doc.filename}>{doc.filename}</b>
        <a className="V-ghost" href={url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" /><span>{c.openTab}</span></a>
        <button type="button" className="V-ghost" onClick={onClose}><X aria-hidden="true" /><span>{c.closePreview}</span></button>
      </header>
      {doc.mime_type === 'application/pdf'
        ? <iframe title={doc.filename} src={url} />
        : <img src={url} alt={doc.filename} />}
    </section>
  );
}

function DocRow({ doc, ctx, open, onPreview }: { doc: Doc; ctx: PanelCtx; open: boolean; onPreview: () => void }) {
  const c = useCopy(), f = useFormat();
  const action = useAction(ctx.onAuthLost, ctx.refresh);
  const Icon = doc.mime_type?.startsWith('image/') ? FileImage : FileText;
  const attach = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const problem = fileProblem(file);
    if (problem || !file) { void action.run(() => Promise.reject(new ApiError(400, problem ?? 'error'))); return; }
    void action.run(() => api.attach(ctx.family.id, doc.id, file));
  };
  return (
    <li className="V-doc" data-open={open || undefined}>
      <Icon aria-hidden="true" />
      <span className="V-doc-name"><b title={doc.filename}>{doc.filename}</b><small>{c.docType[doc.document_type] ?? doc.document_type}{doc.size_bytes ? ` · ${f.size(doc.size_bytes)}` : ''}</small></span>
      {doc.stored
        ? <button type="button" className="secondary" aria-pressed={open} onClick={onPreview}><Eye aria-hidden="true" />{c.preview}</button>
        : <><Chip tone="info" icon={Paperclip}>{c.noFile}</Chip>
            <label className="secondary V-file"><Paperclip aria-hidden="true" />{c.attach}
              <input type="file" accept={ALLOWED.join(',')} disabled={action.busy} onChange={attach} /></label></>}
      {action.error && <p role="alert" className="V-error V-doc-error">{c.error(action.error)}</p>}
    </li>
  );
}

function UploadForm({ ctx, onDone }: { ctx: PanelCtx; onDone: () => void }) {
  const c = useCopy();
  const action = useAction(ctx.onAuthLost, ctx.refresh);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const file = d.get('file') as File | null;
    const bad = fileProblem(file && file.size > 0 ? file : undefined);
    setProblem(bad);
    if (bad || !file) return;
    if (await action.run(() => api.upload(ctx.family.id, file, Number(d.get('policy')), String(d.get('type'))))) onDone();
  };
  return (
    <form className="V-form V-upload" onSubmit={e => void submit(e)} noValidate>
      <label>{c.policy}<select name="policy" defaultValue={ctx.family.policies[0]?.id}>
        {ctx.family.policies.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>{c.type}<select name="type" defaultValue="policy_copy">
        {Object.entries(c.docType).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="V-file-field">{c.chooseFile}<input name="file" type="file" accept={ALLOWED.join(',')} required aria-describedby="V-up-err" /></label>
      <button type="submit" className="gold" disabled={action.busy}><Upload aria-hidden="true" />{action.busy ? c.uploading : c.upload}</button>
      <p id="V-up-err" role="alert" className="V-error">{problem ? c.error(problem) : action.error ? c.error(action.error) : ''}</p>
    </form>
  );
}

export function Documents(ctx: PanelCtx) {
  const c = useCopy();
  const { family } = ctx;
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const preview = family.documents.find(d => d.id === previewId && d.stored);
  const groups = family.policies.map(p => ({ policy: p, docs: family.documents.filter(d => d.policy_id === p.id) })).filter(g => g.docs.length > 0);
  return (
    <div className="V-docs" data-preview={preview ? '' : undefined}>
      <div className="V-docs-list">
        <div className="V-docs-bar">
          {uploading
            ? <button type="button" className="V-ghost" onClick={() => setUploading(false)}>{c.cancel}</button>
            : <button type="button" className="gold" disabled={family.policies.length === 0} onClick={() => setUploading(true)}><Upload aria-hidden="true" />{c.upload}</button>}
        </div>
        {uploading && <UploadForm ctx={ctx} onDone={() => setUploading(false)} />}
        {groups.length === 0 && <p className="V-empty">{c.noDocs}</p>}
        {groups.map(({ policy, docs }) => (
          <section key={policy.id} aria-labelledby={`V-dg-${policy.id}`} className="V-sec">
            <h2 id={`V-dg-${policy.id}`}>{policy.name}</h2>
            <ul>{docs.map(d => <DocRow key={d.id} doc={d} ctx={ctx} open={d.id === previewId} onPreview={() => setPreviewId(d.id === previewId ? null : d.id)} />)}</ul>
          </section>))}
      </div>
      {preview && <Preview familyId={family.id} doc={preview} onClose={() => setPreviewId(null)} />}
    </div>
  );
}
