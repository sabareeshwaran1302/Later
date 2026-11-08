import { Link } from 'react-router-dom';

export default function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-baseline gap-0.5 font-display text-2xl font-bold tracking-tight text-ink">
      Later<span className="text-accent">.</span>
    </Link>
  );
}
