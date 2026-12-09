// Dummy sign-in: pick a sample volunteer. No password: the prototype has none, and the screen says so.
import { ChevronRight, UserRound } from 'lucide-react';
import { api } from './api';
import { useCopy } from './copy';
import { useAction, useLoad } from './hooks';

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const c = useCopy();
  const list = useLoad(api.volunteers, 'volunteers');
  const action = useAction(() => {}, onSignedIn);
  return (
    <section className="V-sign" aria-labelledby="V-sign-h">
      <h1 id="V-sign-h">{c.signIn}</h1>
      <p className="V-sign-sub">{c.pick}</p>
      {list.status === 'loading' && <p role="status" className="V-state">{c.loading}</p>}
      {list.status === 'error' && (
        <div role="alert" className="V-state V-state-error">
          <p>{c.error(list.error.code)}</p>
          <button type="button" className="secondary" onClick={list.reload}>{c.retry}</button>
        </div>)}
      {list.status === 'ready' && (list.data.length === 0
        ? <p className="V-state">{c.noFamilies}</p>
        : <ul className="V-who-list">
            {list.data.map(v => (
              <li key={v.id}>
                <button type="button" className="V-who" disabled={action.busy} onClick={() => void action.run(() => api.login(v.id))}>
                  <UserRound aria-hidden="true" /><span><b>{v.name}</b><small>{c.families(v.families)}</small></span><ChevronRight aria-hidden="true" />
                </button>
              </li>))}
          </ul>)}
      {action.error && <p role="alert" className="V-error">{c.error(action.error)}</p>}
      <p className="V-note">{c.prototype}</p>
    </section>
  );
}
