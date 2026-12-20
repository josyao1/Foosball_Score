import type {Data, Game} from './types';
export interface LeagueManifest { catalog:string; games:Record<string,string> }
export interface LeagueSyncResponse {
  training?: Data['training'];
  resync?:boolean; delta?:Record<string,string|null>; catalogVersion?:string; tournaments?:Data['tournaments'];
  cursor:string; unchanged?:boolean; manifest?:LeagueManifest;
  catalog?:Omit<Data,'games'>; games?:Game[];
}
type Snapshot={schema:1;cursor:string;manifest:LeagueManifest;data:Data};
type CacheStorage=Pick<Storage,'getItem'|'setItem'>;
function validSnapshot(value:unknown):value is Snapshot {
  const s=value as Snapshot|undefined;
  return !!s&&s.schema===1&&typeof s.cursor==='string'&&typeof s.manifest?.catalog==='string'&&
    !!s.manifest.games&&typeof s.manifest.games==='object'&&Array.isArray(s.data?.rivalries)&&Array.isArray(s.data?.games)&&
    s.data.games.every(g=>typeof g.id==='string'&&Number.isInteger(g.revision)&&Array.isArray(g.goals)&&typeof s.manifest.games[g.id]==='string')&&
    s.data.games.length===Object.keys(s.manifest.games).length&&
    new Set(s.data.games.map(g=>g.id)).size===Object.keys(s.manifest.games).length;
}
/** Keep the manifest and its exact snapshot together; never advance a cursor on a failed/partial read. */
export function createLeagueSync(
  request:(args:{p_cursor:string|null;p_manifest:LeagueManifest|null})=>Promise<LeagueSyncResponse>,
  storage:CacheStorage|undefined, backend:string,
) {
  const key=`tabletalk.league-cache.v1:${backend}`;
  let snapshot:Snapshot|undefined,inFlight:Promise<Data>|undefined;
  try {const cached=JSON.parse(storage?.getItem(key)??'null');if(validSnapshot(cached))snapshot=cached;}catch{/* Cache is optional. */}
  async function read():Promise<Data>{
    const previous=snapshot;
    const incremental=previous?.cursor.startsWith('v2:');
    let response=await request({p_cursor:previous?.cursor??null,p_manifest:incremental?null:previous?.manifest??null});
    if(response.resync && previous)response=await request({p_cursor:null,p_manifest:previous.manifest});
    if(response.unchanged){
      if(!previous||response.cursor!==previous.cursor)throw new Error('League sync returned an invalid version. Please retry.');
      return previous.data;
    }
    let manifest=response.manifest, catalog=response.catalog;
    if(response.delta){
      if(!previous || !incremental || !response.cursor?.startsWith('v2:') || !Array.isArray(response.games))
        throw new Error('League sync returned an invalid delta. Please retry.');
      const versions={...previous.manifest.games};
      const incoming=new Set(response.games.map(g=>g.id));
      for(const [id,version] of Object.entries(response.delta)){
        if(version===null) delete versions[id];
        else {
          if(!incoming.delete(id))throw new Error('League sync returned an incomplete game. Please retry.');
          versions[id]=version;
        }
      }
      if(incoming.size)throw new Error('League sync returned unexpected games. Please retry.');
      manifest={catalog:response.catalogVersion??previous.manifest.catalog,games:versions};
      if(response.catalogVersion && Array.isArray(response.tournaments))
        catalog={...previous.data,tournaments:response.tournaments};
    }
    if(!manifest||!response.games||(!previous&&!catalog))throw new Error('League sync returned an incomplete update. Please retry.');
    // Keep the games reference (and cached Elo fits) for diary-only changes.
    const sameGames=previous && response.delta && Object.keys(response.delta).length===0;
    const updates=new Map(response.games.map(g=>[g.id,g]));
    const old=new Map(sameGames ? [] : previous?.data.games.map(g=>[g.id,g]));
    const games=sameGames ? previous.data.games : Object.entries(manifest.games).map(([id,version])=>{
      const game=updates.get(id)??(previous?.manifest.games[id]===version?old.get(id):undefined);
      if(!game)throw new Error('League sync returned an incomplete game. Please retry.');
      return game;
    }).sort((a,b)=>a.started_at.localeCompare(b.started_at)||a.id.localeCompare(b.id));
    if(previous&&manifest.catalog!==previous.manifest.catalog&&!catalog)throw new Error('League sync returned an incomplete catalog. Please retry.');
    const data:Data={...(catalog??previous!.data),games};
    const training=response.training ?? previous?.data.training;
    if (training) data.training=training;
    const next:Snapshot={schema:1,cursor:response.cursor,manifest,data};
    if(!validSnapshot(next))throw new Error('League sync returned invalid data. Please retry.');
    snapshot=next;
    try{storage?.setItem(key,JSON.stringify(next));}catch{/* Full/blocked storage must not break scoring. */}
    return data;
  }
  function load(){if(!inFlight)inFlight=read().finally(()=>{inFlight=undefined;});return inFlight;}
  return {load,reload:async()=>{if(inFlight)try{await inFlight;}catch{/* Retry after an older failed read. */}return load();}};
}
