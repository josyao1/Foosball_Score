import { useMemo } from 'react';
import { Crown } from 'lucide-react';
import { useAvailabilityDate } from '../lib/playerAvailability';
import { crownDefenses } from '../lib/crowns';
import { isWinningScore, matchPointSide } from '../lib/stats';
import { playerName, otherSide, type Game, type Rivalry, type Side } from '../lib/types';

const labels={league:'League',d1:'D1',d2:'D2','non-andrew':'Non-Andrew'};
type Props={games:Game[];rivalries:Rivalry[];rivalry:Rivalry;scores:Record<Side,number>;asOf?:number};

export function LiveCrownStakes({games,rivalries,rivalry,scores,asOf}:Props) {
  const today=useAvailabilityDate();
  const stakes=useMemo(()=>crownDefenses(rivalry,games,rivalries,asOf),[rivalry,games,rivalries,asOf,today]);
  if(!stakes.length || isWinningScore(scores))return null;
  const point=matchPointSide(scores);
  return <div className="watch-crowns" role="status">
    {stakes.map(({side,holder,titles})=>{
      const challenger=otherSide(side);
      const danger=point===challenger;
      const title=new Intl.ListFormat('en').format(titles.map(id=>labels[id]))+(titles.length===1?' crown':' crowns');
      return <div key={side} className={danger?'in-danger':''}>
        <Crown size={19} aria-hidden="true"/>
        <span><strong>{holder.name} defends the {title}</strong>
          {danger&&<b>{playerName(rivalry,challenger)} is one goal away</b>}
        </span>
      </div>;
    })}
  </div>;
}
