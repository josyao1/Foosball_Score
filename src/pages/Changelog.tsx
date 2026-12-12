import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { changelog } from '../content/changelog';
import './changelog.css';

// Dates are release-calendar dates, not instants: never shift them with the viewer's timezone.
const jumpFormat = new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
const headingFormat = new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'});
const monthFormat = new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const dayFormat = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const dateLabel = (value: string, formatter: Intl.DateTimeFormat) =>
  formatter.format(new Date(value+'T12:00:00Z'));
const months = [...new Set(changelog.map(entry => entry.date.slice(0, 7)))];

export function Changelog() {
  return <section className="changelog-page" aria-labelledby="changelog-title">
    <header className="changelog-header">
      <div><h1 id="changelog-title">Changelog</h1><p>New features. Major updates.</p></div>
      <nav aria-label="Jump to month">{months.map(month => <a key={month} href={`#updates-${month}`}>{dateLabel(`${month}-01`, jumpFormat)}</a>)}</nav>
    </header>
    {months.map(month => <section className="changelog-month" key={month} id={`updates-${month}`} aria-labelledby={`month-${month}`}>
      <h2 id={`month-${month}`}>{dateLabel(`${month}-01`, headingFormat)}<span>{month.slice(0, 4)}</span></h2>
      <ol className="changelog-timeline" role="list" aria-label={`${dateLabel(`${month}-01`, monthFormat)} updates`}>
        {changelog.filter(entry => entry.date.startsWith(month)).map(entry => <li key={entry.id} className={entry === changelog[0] ? 'changelog-latest' : undefined}>
          <article aria-labelledby={`release-${entry.id}`}>
            <div className="changelog-date"><time dateTime={entry.date}>{dateLabel(entry.date, dayFormat)}</time>{entry === changelog[0] && <span>Latest update</span>}</div>
            <h3 id={`release-${entry.id}`}>{entry.title}</h3>
            <ul className="changelog-bullets">{entry.bullets.map(bullet => <li key={bullet}>{bullet}</li>)}</ul>
            {entry.links && <div className="changelog-links">{entry.links.map(link => link.to.endsWith('.zip')
              ? <a key={link.to} href={link.to} download>{link.label}<ArrowUpRight size={13} aria-hidden="true"/></a>
              : <Link key={link.to} to={link.to}>{link.label}<ArrowUpRight size={13} aria-hidden="true"/></Link>)}</div>}
          </article>
        </li>)}
      </ol>
    </section>)}
  </section>;
}
