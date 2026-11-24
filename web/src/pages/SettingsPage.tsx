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
