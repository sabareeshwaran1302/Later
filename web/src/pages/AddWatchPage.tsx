import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { formatFrequency } from '../lib/format';
import type { Preview } from '../types';

const FREQUENCIES = [30, 60, 180, 360, 720, 1440];

export default function AddWatchPage() {
  const navigate = useNavigate();
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState('');
  const [keywords, setKeywords] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [busy, setBusy] = useState<'preview' | 'create' | null>(null);
  const [error, setError] = useState('');

  async function handlePreview(event: FormEvent) {
    event.preventDefault();
    setBusy('preview');
    setError('');
    setPreview(null);
    setSelected('');
    try {
      const response = await api<Preview>('/pages/preview', { method: 'POST', body: { url } });
      setPreview(response);
      if (response.candidates.length === 1) setSelected(response.candidates[0].selector);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!preview || !selected) return;
    setBusy('create');
    setError('');
    try {
      await api('/watches', {
        method: 'POST',
        body: {
          url: preview.url,
          selector: selected,
          keywords,
          intervalMinutes,
        },
      });
      navigate('/watches');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="eyebrow">Add a watch</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">
          Point Later at a notice page
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Paste the page link. Later reads the links on it and lets you pick the list that holds the
          notices. Only public pages, and only http or https.
        </p>
      </header>

      {error && (
        <p className="rounded-xl border border-[#e8c3b9] bg-rose-soft px-4 py-3 text-sm text-accent-dark">
          {error}
        </p>
      )}

      <form onSubmit={handlePreview} className="card p-5 sm:p-6">
        <span className="step-number">Step 1</span>
        <label className="label mt-3" htmlFor="watch-url">
          Notice page link
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="watch-url"
            type="url"
            required
            className="input flex-1"
            placeholder="https://college.edu/notices"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setPreview(null);
              setSelected('');
            }}
          />
          <button type="submit" className="btn-primary shrink-0" disabled={busy !== null}>
            {busy === 'preview' ? 'Reading page...' : 'Find notice lists'}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">
          The page should show its notices in plain HTML. If it needs a login or loads notices with
          JavaScript, Later cannot read it yet.
        </p>
      </form>

      {preview && (
        <form onSubmit={handleCreate} className="card p-5 sm:p-6">
          <span className="step-number">Step 2</span>
          <h2 className="mt-3 font-display text-xl font-bold">
            Pick the list with the notices
          </h2>
          <p className="mt-1 text-sm text-muted">
            {preview.title || 'Untitled page'} · we found {preview.candidates.length} possible
            section{preview.candidates.length === 1 ? '' : 's'}.
          </p>

          <div className="mt-4 space-y-2.5">
            {preview.candidates.map((candidate) => (
              <label
                key={candidate.selector}
                className={`block cursor-pointer rounded-xl border p-4 transition-colors ${
                  selected === candidate.selector
                    ? 'border-ink bg-paper'
                    : 'border-line bg-card hover:border-ink/25'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="selector"
                    value={candidate.selector}
                    checked={selected === candidate.selector}
                    onChange={(event) => setSelected(event.target.value)}
                    className="mt-1 accent-[#b5451b]"
                    required
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {candidate.count} link{candidate.count === 1 ? '' : 's'}
                      <span className="ml-2 font-normal text-muted">
                        {selected === candidate.selector ? '· selected' : ''}
                      </span>
                    </p>
                    <ul className="mt-2 space-y-1">
                      {candidate.samples.map((sample, index) => (
                        <li key={index} className="truncate text-sm text-muted">
                          {sample}
                        </li>
                      ))}
                    </ul>
                    <code className="mt-2 block truncate text-[11px] text-muted/70">
                      {candidate.selector}
                    </code>
                  </div>
                </div>
              </label>
            ))}
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <span className="step-number">Step 3</span>
            <h2 className="mt-3 font-display text-xl font-bold">Optional filters and timing</h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="watch-keywords">
                  Keywords (optional)
                </label>
                <input
                  id="watch-keywords"
                  type="text"
                  className="input"
                  placeholder="engineering, second year, internship"
                  value={keywords}
                  onChange={(event) => setKeywords(event.target.value)}
                />
                <p className="mt-1.5 text-xs text-muted">
                  Comma separated. Leave empty to get every new notice on this list.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="watch-interval">
                  Check frequency
                </label>
                <select
                  id="watch-interval"
                  className="input"
                  value={intervalMinutes}
                  onChange={(event) => setIntervalMinutes(Number(event.target.value))}
                >
                  {FREQUENCIES.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {formatFrequency(minutes)}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-muted">
                  A page shared by other students is checked once for everyone.
                </p>
              </div>
            </div>

            <button type="submit" className="btn-accent mt-6 w-full sm:w-auto" disabled={busy !== null || !selected}>
              {busy === 'create' ? 'Saving watch...' : 'Start watching'}
            </button>
          </div>
        </form>
      )}

      <style>{`
        .step-number {
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: #b5451b;
        }
      `}</style>
    </div>
  );
}
