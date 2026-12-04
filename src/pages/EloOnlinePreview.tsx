import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PlayerJersey } from '../components/PlayerJersey';
import { ELO_MODES, eloNumber, type EloMode } from '../lib/elo';
import { onlineEloRatings } from '../lib/onlineElo';
import { playerAppearance } from '../lib/playerAppearance';
import { useProfile } from '../lib/profile';
import { matchesProfile } from '../lib/participants';
import { useStore } from '../lib/store';
import { useElo } from '../lib/useElo';
import './elo.css';
import './elo-online-preview.css';

export function EloOnlinePreview() {
  const [params,setParams]=useSearchParams();
  const mode:EloMode=ELO_MODES.find(m=>m.id===params.get('mode'))?.id??'all';
  const {games,rivalries,players}=useStore();
  const profile=useProfile();
  const current=useElo(mode);
  const online=useMemo(()=>onlineEloRatings(games,rivalries,players??[],mode),
    [games,rivalries,players,mode]);
  const previous=new Map(current.rows.map(row=>[row.player.id,row]));
  return <section className="elo-page elo-online-preview">
    <header className="elo-heading">
      <div><h1>Frozen-update Elo preview</h1>
        <p>What if a match's Elo change stayed fixed after it finished?</p></div>
      <Link to="/elo" className="elo-preview-back">Current Elo</Link>
    </header>
    <p className="elo-preview-intro">A read-only alternative calculated from the same recorded matches. Only the players in a finished game move; no one earns points later when an old opponent gets better.</p>
    <div className="elo-preview-modes">
      <span>Game format</span>
      <nav className="elo-modes" aria-label="Online Elo game format">{ELO_MODES.map(option=>
        <button key={option.id} aria-pressed={option.id===mode} onClick={()=>
          setParams(option.id==='all'?{}:{mode:option.id})}>{option.label}</button>)}</nav>
    </div>
    <section className="elo-standings" aria-label="Frozen Elo comparison">
      <header><div><h2>Head-to-head ranking comparison</h2><p>Same qualifying players, different rating calculations</p></div>
        <span>{online.gameCount} rated games · {online.rows.length} ranked players</span></header>
      <table>
        <thead><tr><th scope="col">New rank</th><th scope="col">Player</th>
          <th scope="col">Current model</th><th scope="col">No retro</th>
          <th scope="col">Rank shift</th></tr></thead>
        <tbody>{online.rows.map(row=>{
          const old=previous.get(row.player.id);
          const shift=old?.rank!=null?old.rank-row.rank:0;
          return <tr key={row.player.id} className={matchesProfile(row.player,profile)?'is-you':undefined}>
            <td className="elo-preview-rank">#{row.rank}</td>
            <th scope="row"><span className="elo-preview-player"><PlayerJersey name={row.player.name} appearance={playerAppearance(row.player)} decorative/><span><b>{row.player.name}</b><small>{row.singlesPlayed} 1v1 · {row.played} rated</small></span></span></th>
            <td className="elo-preview-number">{old?eloNumber(old.rating):'—'}</td>
            <td className="elo-preview-number elo-preview-frozen">{eloNumber(row.rating)}</td>
            <td className={shift>0?'elo-preview-up':shift<0?'elo-preview-down':'elo-preview-same'}>
              {shift>0?`↑ ${shift}`:shift<0?`↓ ${Math.abs(shift)}`:'—'}
            </td>
          </tr>;
        })}</tbody>
      </table>
      {!online.rows.length&&<p className="elo-empty">No qualifying 1v1 games yet.</p>}
    </section>
    <section className="elo-preview-details" aria-label="How the frozen model works">
      <h2>How this version works</h2>
      <p>Both start everyone at 1,500 and use the same opponent-strength win probability, goal-margin multiplier, team averaging, 100-point extra-player advantage, and reduced weighting for team games.</p>
      <p><strong>Current:</strong> Refit the entire match history every time a game finishes. Other players can move even when they don't play.</p>
      <p><strong>No retro:</strong> Apply one Bayesian Bradley–Terry update using the participants' ratings and uncertainty just before each game. Earlier results are frozen. Uncertainty shrinks as players accumulate matches, so new players can initially move more.</p>
      <p>Ratings are not directly comparable as point differences between models. The <strong>rank shift</strong> is the difference in standing, not a change since last week. A correction to an old score still requires a chronological replay of later results.</p>
      <p className="elo-preview-disclaimer">Experimental preview only. It does not change official Elo, game outcomes, divisions, or the database.</p>
    </section>
  </section>;
}
