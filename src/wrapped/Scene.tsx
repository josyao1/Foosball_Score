import type { ReactNode } from 'react';
export function Scene({value,title,body,art,action,stats}:{value:string;title:string;body:string;art:ReactNode;action?:ReactNode;stats:[string,string|number][]}){
  return <>
    <div className="scene">
      <div className="words"><h2><span>{value}</span> {title}</h2><p>{body}</p>{action}</div>
      <div className="illustration">{art}</div>
    </div>
    <div className={'figures'+(title==='locked level.'?' timed':'')}>{stats.map(([label,v])=><div key={label}><strong>{v}</strong><span>{label}</span></div>)}</div>
  </>;
}
