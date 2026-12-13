import { useLocation, useSearchParams } from 'react-router-dom';
import './views.css';


export function useView<const T extends Record<string,string>>(options:T, key='view') {
  const [params, setParams]=useSearchParams();
  const {hash}=useLocation();
  const keys=Object.keys(options);
  const view=keys.find(k=>k===params.get(key)) ?? (hash==='#scorelines'&&'scorigami' in options?'scorigami':keys[0]);
  function select(k:string) {
    const next=new URLSearchParams(params);
    if(k===keys[0])next.delete(key);
    else next.set(key,k);
    setParams(next,{replace:true,preventScrollReset:true});
  }
  return {view, tabs:(label:string)=><nav className="view-tabs" aria-label={label}>
    {keys.map(k=><button type="button" key={k} aria-pressed={k===view} onClick={()=>select(k)}>{options[k]}</button>)}
  </nav>};
}
