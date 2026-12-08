const key='sb_publishable_Anukae3VeLV8iiNuJRB0pQ_2niZCYk3', base='https://iqiffravpddrvpwqbrkm.supabase.co/rest/v1/';
async function read(path,body){
 const r=await fetch(base+path,{headers:{apikey:key,'Content-Type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Error('League read failed ('+r.status+')');
 return r.json();
}
async function start(){try{
 if(import.meta.env.VITE_TOURNAMENT_SANDBOX!=='yes'){await import('/src/main.tsx');return;}
 const league='table-talk-demo-v1', comments='tabletalk.comments.preview.v1';
 if(localStorage.getItem(league)===null){
  document.getElementById('root').textContent='Loading a local copy of Table Talk…';
  const data=await read('rpc/foos_sync_state',{p_cursor:null,p_manifest:null});
  if(!data.catalog||!Array.isArray(data.games))throw Error('Incomplete league snapshot');
  if(localStorage.getItem(comments)===null){
   const ids=new Set((await read('foos_game_comments?select=game_id')).map(x=>x.game_id));
   const rows=[];
   for(const id of ids){
    let before=null;
    do{const page=await read('rpc/foos_load_comments',{p_game_id:id,p_before:before});rows.push(...page.items);before=page.earlier;}while(before);
   }
   localStorage.setItem(comments,JSON.stringify({rows,originals:{}}));
  }
  localStorage.setItem(league,JSON.stringify({...data.catalog,games:data.games}));
 }
 await import('/src/main.tsx');
}catch(e){document.getElementById('root').textContent='Could not open the local league. '+e.message+' Reload to retry.'}

}
start();
