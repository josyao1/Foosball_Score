import { BookOpen, Flag, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import './archive-heading.css';

const tabs = [
  { label: 'Record book', path: '/record-book', icon: BookOpen },
  { label: 'Hall of Fame', path: '/hall-of-fame', icon: Trophy },
  { label: 'League history', path: '/league-history', icon: Flag },
] as const;

export const archiveHome = tabs[0].path;

// Tabs keep their own URLs and history entries but share one scroll and transition boundary.
export function pageSurface(pathname: string) {
  const path = pathname.toLowerCase().replace(/\/+$/, '');
  return tabs.some(tab => tab.path === path) ? archiveHome : pathname;
}

export function ArchiveHeading({ page, note, children }: {
  page: typeof tabs[number]['label'];
  note?: ReactNode;
  children?: ReactNode;
}) {
  return <header className="archive-header">
    <div className="archive-title">
      <h1 id="archive-title" aria-label={`Archive · ${page}`}>Archive</h1>
      {note && <span>{note}</span>}
    </div>
    <nav className="archive-tabs" aria-label="Archive">
      {tabs.map(({ label, path, icon: Icon }) =>
        <Link key={path} to={path} aria-current={page === label ? 'page' : undefined}
          onClick={page === label ? event => event.preventDefault() : undefined}>
          <Icon size={15} aria-hidden="true"/>{label}
        </Link>
      )}
    </nav>
    {children}
  </header>;
}
