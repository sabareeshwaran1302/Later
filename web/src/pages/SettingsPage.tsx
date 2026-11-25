import { useEffect, useState } from 'react';
import { useAuth } from '../AuthContext';
import { api, errorMessage } from '../api';
import type { Settings } from '../types';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    api<Settings>('/settings')
      .then((response) => {
        setSettings(response);
        setEmailAlerts(response.emailAlerts);
      })
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const response = await api<Settings>('/settings', {
        method: 'PATCH',
        body: { emailAlerts },
      });
      setSettings(response);
      setSaved('Email preference saved.');
      if (user) setUser({ ...user, emailAlerts: response.emailAlerts });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const dirty = settings !== null && settings.emailAlerts !== emailAlerts;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <p className="eyebrow">Settings</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">Account and email</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Later sends alerts and deadline reminders to your account email. Live board updates stay
          on either way.
        </p>
      </header>

      {error && (
        <p className="rounded-xl border border-[#e8c3b9] bg-rose-soft px-4 py-3 text-sm text-accent-dark">
          {error}
        </p>
      )}
      {saved && (
        <p className="rounded-xl border border-[#c9dccf] bg-sage-soft px-4 py-3 text-sm text-sage">
          {saved}
        </p>
      )}

      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold">Account</h2>
        {loading ? (
          <div className="mt-4 h-16 animate-pulse rounded-xl bg-paper" />
        ) : (
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="label">Name</dt>
              <dd className="text-sm">{settings?.name || user?.name}</dd>
            </div>
            <div>
              <dt className="label">Email</dt>
              <dd className="break-all text-sm">{settings?.email || user?.email}</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-5">
          <div>
            <h2 className="font-display text-xl font-bold">Email alerts</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Get an email for each new notice that matches your keywords. You also get reminders
              7 days and 1 day before a confirmed deadline.
            </p>
            <p className="mt-2 text-xs text-muted">
              Each notice is emailed once. If the mail server is down, Later retries a few times.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={emailAlerts}
            aria-label="Email alerts"
            onClick={() => {
              setEmailAlerts((value) => !value);
              setSaved('');
            }}
            className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors ${
              emailAlerts ? 'bg-sage' : 'bg-line'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-card shadow transition-transform ${
                emailAlerts ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
        <button
          type="button"
          className="btn-primary mt-5"
          disabled={busy || loading || !dirty}
          onClick={save}
        >
          {busy ? 'Saving...' : 'Save preference'}
        </button>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold">Good to know</h2>
        <ul className="prose-later mt-3 list-disc space-y-2 pl-5">
          <li>
            Later only opens public pages. It never asks for a college portal password.
          </li>
          <li>
            Checks run on a schedule, so a new notice can take up to one check interval to appear.
          </li>
          <li>
            A last date found on the page is only a suggestion. Confirm it before reminders start.
          </li>
        </ul>
      </section>
    </div>
  );
}
