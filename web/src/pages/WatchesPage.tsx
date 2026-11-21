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
