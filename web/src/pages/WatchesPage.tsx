import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api, errorMessage } from '../api';
import type { LayoutContext } from '../components/Layout';
import { formatFrequency, friendlyUrl, shortDateTime, timeAgo } from '../lib/format';
import type { CheckResult, Watch } from '../types';

function statusOf(watch: Watch): { label: string; className: string } {
  if (watch.paused) return { label: 'Paused', className: 'bg-line/70 text-muted' };
  if (watch.status === 'needs_attention') {
    return { label: 'Needs attention', className: 'bg-rose-soft text-accent-dark' };
  }
  return { label: 'Working', className: 'bg-sage-soft text-sage' };
}

function resultText(watch: Watch, result: CheckResult): string {
  const name = watch.pageTitle || friendlyUrl(watch.url);
  if (result.result === 'ok') {
    return `Checked ${name}: ${result.itemsFound} notice${result.itemsFound === 1 ? '' : 's'} on the page, ${result.added} new, ${result.removed} removed.`;
  }
  if (result.result === 'locked') return 'A check is already running for this page.';
  return result.error || `Could not check ${name}.`;
}

export default function WatchesPage() {
  const { refreshKey } = useOutletContext<LayoutContext>();
  const [watches, setWatches] = useState<Watch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api<{ watches: Watch[] }>('/watches');
      setWatches(response.watches);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function togglePause(watch: Watch) {
    setBusy(`pause-${watch.id}`);
    setError('');
    try {
      await api(`/watches/${watch.id}`, { method: 'PATCH', body: { paused: !watch.paused } });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function removeWatch(watch: Watch) {
    const name = watch.pageTitle || friendlyUrl(watch.url);
    if (!window.confirm(`Stop watching ${name}? Notices saved from this page will also be removed.`)) {
      return;
    }
    setBusy(`delete-${watch.id}`);
    setError('');
    try {
      await api(`/watches/${watch.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function checkNow(watch: Watch) {
    setBusy(`check-${watch.id}`);
    setError('');
    setFlash('');
    try {
      const response = await api<{ result: CheckResult }>(`/watches/${watch.id}/check`, {
        method: 'POST',
      });
      setFlash(resultText(watch, response.result));
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">My watches</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">Pages you follow</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Each watch checks only the notice list you picked. A page that breaks is marked and
            left alone, so you do not get false alerts.
          </p>
        </div>
        <Link to="/add" className="btn-accent w-fit">
          Add a watch
        </Link>
      </header>

      {error && (
        <p className="rounded-xl border border-[#e8c3b9] bg-rose-soft px-4 py-3 text-sm text-accent-dark">
          {error}
        </p>
      )}
      {flash && (
        <p className="rounded-xl border border-[#c9dccf] bg-sage-soft px-4 py-3 text-sm text-sage">
          {flash}
        </p>
      )}

      {loading ? (
        <div className="space-y-3">
          <div className="card h-40 animate-pulse bg-card/60" />
          <div className="card h-40 animate-pulse bg-card/60" />
        </div>
      ) : watches.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-display text-xl">You are not watching any page yet.</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Start with a scholarship or internship notice page you check every week.
          </p>
          <Link to="/add" className="btn-primary mt-5">
            Add your first watch
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {watches.map((watch) => {
            const status = statusOf(watch);
            const busyNow = busy?.endsWith(`-${watch.id}`) ?? false;
            return (
              <article key={watch.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold leading-snug">
                      <a
                        href={watch.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline-offset-4 hover:underline"
                      >
                        {watch.pageTitle || friendlyUrl(watch.url)}
                      </a>
                    </h2>
                    <p className="mt-1 truncate text-xs text-muted">{watch.url}</p>
                  </div>
                  <span className={`badge ${status.className}`}>{status.label}</span>
                </div>

                {watch.status === 'needs_attention' && !watch.paused && (
                  <p className="mt-3 rounded-xl bg-rose-soft px-3.5 py-2.5 text-xs leading-relaxed text-accent-dark">
                    {watch.lastError || 'The page could not be read.'} The old notices are kept. Add
                    the page again if the layout changed.
                  </p>
                )}

                <div className="mt-4 grid gap-x-6 gap-y-2 text-xs text-muted sm:grid-cols-2">
                  <p>
                    <span className="font-medium text-ink">{watch.itemCount}</span> notice
                    {watch.itemCount === 1 ? '' : 's'} on the list ·{' '}
                    <span className="font-medium text-ink">{watch.newCount}</span> new
                  </p>
                  <p>
                    {watch.paused
                      ? 'Paused by you'
                      : `Last checked ${timeAgo(watch.lastCheckedAt)} · next ${shortDateTime(watch.nextCheckAt)}`}
                  </p>
                  <p>{formatFrequency(watch.intervalMinutes)}</p>
                  <p className="truncate">
                    {watch.keywords ? `Keywords: ${watch.keywords}` : 'All notices'}
                  </p>
                </div>

                <div className="mt-3 truncate rounded-lg bg-paper px-3 py-2 text-[11px] text-muted">
                  List selector: <code>{watch.selector}</code>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-ghost px-3 py-1.5 text-xs"
                    disabled={busyNow || watch.paused}
                    onClick={() => checkNow(watch)}
                  >
                    {busy === `check-${watch.id}` ? 'Checking...' : 'Check now'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost px-3 py-1.5 text-xs"
                    disabled={busyNow}
                    onClick={() => togglePause(watch)}
                  >
                    {watch.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    className="btn-danger px-3 py-1.5 text-xs"
                    disabled={busyNow}
                    onClick={() => removeWatch(watch)}
                  >
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
