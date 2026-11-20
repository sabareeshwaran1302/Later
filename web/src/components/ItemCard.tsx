import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { deadlineLabel, formatDate, timeAgo, todayInputDate } from '../lib/format';
import type { ItemState, NoticeItem } from '../types';

interface ItemCardProps {
  item: NoticeItem;
  variant?: 'home' | 'board';
  onChanged?: (item: NoticeItem) => void;
}

const STATES: Array<{ value: ItemState; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'ignored', label: 'Ignored' },
];

export default function ItemCard({ item, variant = 'board', onChanged }: ItemCardProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [deadlineInput, setDeadlineInput] = useState(item.deadline ?? '');

  useEffect(() => {
    setDeadlineInput(item.deadline ?? '');
  }, [item.deadline]);

  const removed = Boolean(item.removedAt);
  const closed = item.deadline ? deadlineLabel(item.deadline) : '';

  async function patch(body: { state?: ItemState; deadline?: string | null }, key: string) {
    setBusy(key);
    setError('');
    try {
      const response = await api<{ item: NoticeItem }>(`/items/${item.id}`, {
        method: 'PATCH',
        body,
      });
      onChanged?.(response.item);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function saveDeadline(event: React.FormEvent) {
    event.preventDefault();
    if (!deadlineInput) return;
    await patch({ deadline: deadlineInput }, 'deadline');
  }

  return (
    <article className={`card p-5 ${removed ? 'opacity-80' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted">
          {item.pageTitle || item.pageUrl}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {removed && <span className="badge bg-rose-soft text-accent-dark">Removed from page</span>}
          {item.deadline ? (
            <span className="badge bg-amber-soft text-amber">
              {formatDate(item.deadline)} · {deadlineLabel(item.deadline)}
            </span>
          ) : item.deadlineHint ? (
            <span className="badge bg-paper text-muted ring-1 ring-inset ring-line">
              Suggested: {formatDate(item.deadlineHint)}
            </span>
          ) : null}
        </div>
      </div>

      <h3 className="mt-2 font-display text-xl leading-snug text-ink">
        <a
          href={item.link}
          target="_blank"
          rel="noopener noreferrer"
          className="decoration-accent/40 underline-offset-4 hover:underline"
        >
          {item.title}
        </a>
      </h3>

      <p className="mt-2 text-xs text-muted">
        Seen {timeAgo(item.firstSeen)} · on {item.pageTitle || item.pageUrl}
      </p>

      {verifiedHint(item) && variant === 'board' && !item.deadline && (
        <p className="mt-1 text-xs text-muted">
          Page text mentions a last date. Confirm it so reminders can run.
        </p>
      )}

      {item.deadline && closed.startsWith('closed') && (
        <p className="mt-1 text-xs text-accent-dark">
          This date has passed. Update it if the page moved the deadline.
        </p>
      )}

      {error && <p className="mt-3 text-sm text-accent-dark">{error}</p>}

      {variant === 'home' ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn-ghost px-3 py-1.5 text-xs"
            onClick={() => patch({ state: 'saved' }, 'saved')}
            disabled={busy !== null}
          >
            {busy === 'saved' ? 'Saving...' : 'Save for later'}
          </button>
          <button
            type="button"
            className="btn-quiet text-xs"
            onClick={() => patch({ state: 'applied' }, 'applied')}
            disabled={busy !== null}
          >
            I applied
          </button>
          <button
            type="button"
            className="btn-quiet text-xs"
            onClick={() => patch({ state: 'ignored' }, 'ignored')}
            disabled={busy !== null}
          >
            Ignore
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-1.5 rounded-full border border-line bg-paper p-1 w-fit">
            {STATES.map((state) => (
              <button
                key={state.value}
                type="button"
                disabled={busy !== null}
                onClick={() => patch({ state: state.value }, state.value)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  item.state === state.value
                    ? 'bg-ink text-paper'
                    : 'text-muted hover:bg-line/60 hover:text-ink'
                }`}
              >
                {busy === state.value ? '...' : state.label}
              </button>
            ))}
          </div>

          <form onSubmit={saveDeadline} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
            <div>
              <label className="label" htmlFor={`deadline-${item.id}`}>
                Last date
              </label>
              <input
                id={`deadline-${item.id}`}
                type="date"
                min={todayInputDate()}
                value={deadlineInput}
                onChange={(event) => setDeadlineInput(event.target.value)}
                className="input w-auto py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="btn-ghost px-3 py-1.5 text-xs"
              disabled={!deadlineInput || busy !== null}
            >
              {busy === 'deadline' ? 'Saving...' : item.deadline ? 'Update date' : 'Confirm date'}
            </button>
            {item.deadlineHint && !item.deadline && (
              <button
                type="button"
                className="btn-quiet text-xs"
                disabled={busy !== null}
                onClick={() => {
                  setDeadlineInput(item.deadlineHint!);
                  void patch({ deadline: item.deadlineHint! }, 'suggested');
                }}
              >
                Use {formatDate(item.deadlineHint)}
              </button>
            )}
            {item.deadline && (
              <button
                type="button"
                className="btn-quiet text-xs"
                disabled={busy !== null}
                onClick={() => {
                  setDeadlineInput('');
                  void patch({ deadline: null }, 'clear');
                }}
              >
                Clear date
              </button>
            )}
          </form>
        </>
      )}
    </article>
  );
}

function verifiedHint(item: NoticeItem): boolean {
  return Boolean(item.deadlineHint) && item.deadline !== item.deadlineHint;
}
