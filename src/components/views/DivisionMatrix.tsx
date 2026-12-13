import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { type DivisionRecord, type divisionRecords } from '../../lib/divisionRecords';
import { playerAppearance } from '../../lib/playerAppearance';
import { gameDate } from '../../lib/time';
import type { Player } from '../../lib/types';
import { PlayerJersey } from '../PlayerJersey';
import './division-matrix.css';

function Shirt({player}:{player:Player}) {
  return <PlayerJersey name={player.name} appearance={playerAppearance(player)} decorative/>;
}

function matchup(row:DivisionRecord, player:Player) {
  const games=row.matches.filter(m=>m.opponent.id===player.id);
  return {wins:games.filter(m=>m.result==='Win').length,losses:games.filter(m=>m.result==='Loss').length,played:games.length};
}
export function DivisionMatrix({records,open,upsets}:{upsets:ReactNode;records:ReturnType<typeof divisionRecords>;open:(id:string,opponent?:Player)=>void}) {
  const challengers=[...records.d2].sort((a,b)=>b.promotionProgress-a.promotionProgress||b.wins-a.wins);
  const upset=challengers.flatMap(row=>row.matches.filter(m=>m.result==='Win').map(m=>({...m,player:row.player})))
    .sort((a,b)=>Date.parse(b.game.ended_at!)-Date.parse(a.game.ended_at!))[0];
  return <div className="race-main">
    {upset&&<Link className="race-upset" to={'/game/'+upset.game.id}>
      <header>Latest upset <ArrowUpRight size={16}/></header>
      <div><span><Shirt player={upset.player}/>{upset.player.name}</span><strong>{upset.playerScore}–{upset.opponentScore}</strong><span><Shirt player={upset.opponent}/>{upset.opponent.name}</span></div>
      <small>{gameDate(upset.game.ended_at!)}</small>
    </Link>}
    {upsets}
    <div className="race-grid">
      <h2>Division 2 vs Division 1</h2>
      <p>Wins and losses for each Division 2 player.</p>
      <div className="race-scroll"><table>
        <thead><tr><th scope="col">D2</th>{records.d1.map(({player})=><th key={player.id} scope="col"><Shirt player={player}/>{player.name}</th>)}</tr></thead>
        <tbody>{challengers.map(row=><tr key={row.player.id}>
          <th scope="row"><button onClick={()=>open(row.player.id)}><Shirt player={row.player}/>{row.player.name}</button></th>
          {records.d1.map(({player})=>{
            const {wins,losses,played}=matchup(row,player);
            const label=row.player.name+' vs '+player.name+' · '+wins+(wins===1?' win, ':' wins, ')+losses+(losses===1?' loss':' losses');
            return <td key={player.id}>
              {played?<button className={wins?'won':''} aria-label={label} title={label} onClick={()=>open(row.player.id,player)}>
                {wins}–{losses}
              </button>:'–'}
            </td>;
          })}
        </tr>)}</tbody>
      </table></div>
      {!challengers.length&&<p>No Division 2 players yet.</p>}
    </div>
  </div>;
}
