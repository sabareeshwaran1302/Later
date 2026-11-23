import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api, errorMessage } from '../api';
import type { LayoutContext } from '../components/Layout';
import { formatFrequency, friendlyUrl, timeAgo } from '../lib/format';
import type { PublicPage } from '../types';

export default function PublicPagesPage() {
  const { refreshKey } = useOutletContext<LayoutContext>();
  const [pages, setPages] = useState<PublicPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api<{ pages: PublicPage[] }>('/pages');
      setPages(response.pages);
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

  async function follow(page: PublicPage) {
    setBusyId(page.id);
    setError('');
    try {
      await api(`/pages/${page.id}/follow`, { method: 'POST', body: {} });
      setPages((current) =>
        current.map((item) =>
          item.id === page.id
            ? { ...item, isFollowing: true, followers: item.followers + 1 }
            : item,
        ),
      );
    } catch (err) {
      setError(errorMessage(err));
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Public pages</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
          Pages other students already watch
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Follow a page in one click. A shared page is checked once and every follower gets the
          alert, so the same college server is not hit over and over.
        </p>
      </header>

      {error && (
        <p className="rounded-xl border border-[#e8c3b9] bg-rose-soft px-4 py-3 text-sm text-accent-dark">
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="card h-48 animate-pulse bg-card/60" />
          <div className="card h-48 animate-pulse bg-card/60" />
        </div>
      ) : pages.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-display text-xl">No shared pages yet.</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Add a notice page and it will show up here for other students to follow.
          </p>
          <Link to="/add" className="btn-primary mt-5">
            Add the first page
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {pages.map((page) => (
            <article key={page.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold leading-snug">
                    <a
                      href={page.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline-offset-4 hover:underline"
                    >
                      {page.title || friendlyUrl(page.url)}
                    </a>
                  </h2>
                  <p className="mt-1 truncate text-xs text-muted">{friendlyUrl(page.url)}</p>
                </div>
                {page.status === 'needs_attention' && (
                  <span className="badge shrink-0 bg-rose-soft text-accent-dark">Needs attention</span>
                )}
              </div>

              <div className="mt-4 flex-1 space-y-1.5 text-xs text-muted">
                <p>
                  <span className="font-medium text-ink">{page.followers}</span> follower
                  {page.followers === 1 ? '' : 's'} · {formatFrequency(page.intervalMinutes)}
                </p>
                <p>
                  Last checked {timeAgo(page.lastCheckedAt)}
                </p>
                {page.latestNotice ? (
                  <p className="line-clamp-2 text-sm text-ink/80">
                    Latest: {page.latestNotice}
                  </p>
                ) : (
                  <p>No notices on the list yet.</p>
                )}
              </div>

              <div className="mt-4">
                {page.isFollowing ? (
                  <span className="badge bg-sage-soft text-sage">Following</span>
                ) : (
                  <button
                    type="button"
                    className="btn-primary px-3 py-1.5 text-xs"
                    disabled={busyId === page.id}
                    onClick={() => follow(page)}
                  >
                    {busyId === page.id ? 'Adding...' : 'Follow this page'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
