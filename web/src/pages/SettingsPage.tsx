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
