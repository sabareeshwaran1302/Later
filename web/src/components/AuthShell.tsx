import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Brand from './Brand';

interface AuthShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

const STEPS = [
  ['01', 'Pick a notice list', 'Choose the scholarship, internship or college notice page you check again and again.'],
  ['02', 'Let Later watch it', 'It compares the list item by item, not the whole page text.'],
  ['03', 'Get reminded in time', 'Confirm the last date and get reminders 7 days and 1 day before it closes.'],
];

export default function AuthShell({ eyebrow, title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center lg:py-12">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-line bg-card shadow-card lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-paper lg:flex">
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(rgba(247,244,236,0.22) 0.8px, transparent 0.8px)',
              backgroundSize: '16px 16px',
            }}
          />
          <div className="relative">
            <Link to="/login" className="font-display text-3xl font-bold tracking-tight text-paper">
              Later<span className="text-[#e9865e]">.</span>
            </Link>
            <p className="mt-8 max-w-sm font-display text-3xl leading-snug">
              New notices, before the last date.
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-paper/65">
              A small watcher for scholarship, internship and college notice pages. Built after
              missing one too many application windows.
            </p>
          </div>
