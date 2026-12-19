import type {Thread} from './forum';

export const orders=['Activity','Newest','Replies','Reactions','Players'] as const;
export type Order=typeof orders[number];

export function activity(t:Thread,viewer:string|undefined,since:number | ReadonlySet<string>){
  const last=t.replies.at(-1)??t;
  const emojis=Object.entries(t.reactions??{}).filter(([,ids])=>ids.length).sort((a,b)=>b[1].length-a[1].length);
  const people=new Set([...t.replies.map(p=>p.authorId),...emojis.flatMap(([,ids])=>ids)]);
  const unseen=(p:Thread['replies'][number])=>typeof since==='number'?Date.parse(p.createdAt)>since:since.has(p.id);
  const fresh=!t.removed&&t.authorId!==viewer&&unseen(t);
  const newReplies=t.replies.filter(p=>p.authorId!==viewer&&unseen(p)).map(p=>p.id);
  return {t,last,emojis,people:[...people],fresh,newReplies,updates:newReplies.length,Activity:Date.parse(last.createdAt),Newest:Date.parse(t.createdAt),
    Replies:t.replies.length,Reactions:emojis.reduce((n,[,ids])=>n+ids.length,0),Players:people.size};
}
export type Item=ReturnType<typeof activity>;
export const by=(key:Order)=>(a:Item,b:Item)=>b[key]-a[key]||b.Activity-a.Activity||b.Newest-a.Newest||b.t.id.localeCompare(a.t.id);
