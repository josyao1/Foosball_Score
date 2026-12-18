export const forumMarks = {Bold:'**', Italic:'*', Underline:'++'} as const;
export type ForumMark = typeof forumMarks[keyof typeof forumMarks];

export function toggleMark(text:string, start:number, end:number, mark:ForumMark) {
  const n = mark.length;
  const selected = text.slice(start,end);
  if (selected.trim()) {
    start+=selected.length-selected.trimStart().length;
    end-=selected.length-selected.trimEnd().length;
  }
  // The toolbar leaves the words selected. Look through other formatting
  // around that selection so styles can be removed in any order.
  let left=start, right=end;
  while (left>0 && right<text.length) {
    const layer = Object.values(forumMarks).find(m=>text.slice(0,left).endsWith(m) && text.startsWith(m,right));
    if (!layer) break;
    if (layer===mark) {
      return {text:text.slice(0,left-n)+text.slice(left,right)+text.slice(right+n),
        start:start-n,end:end-n};
    }
    left-=layer.length;
    right+=layer.length;
  }
  const content=text.slice(start,end);
  if (content.length>=2*n && content.startsWith(mark) && content.endsWith(mark)
      && !(mark==='*' && content.startsWith('**') && !content.startsWith('***'))) {
    return {text:text.slice(0,start)+content.slice(n,-n)+text.slice(end),start,end:end-2*n};
  }
  return {text:text.slice(0,start)+mark+content+mark+text.slice(end),start:start+n,end:end+n};
}

type Span = {mark:ForumMark; children:Inline[]};
export type Inline = string | Span;

// Match before clipping a feed excerpt. Only three styles can be open at once.
export function forumInlines(body:string, limit=body.length):Inline[] {
  const root:Inline[] = [];
  const stack:Span[] = [];
  const current = () => stack.at(-1)?.children ?? root;
  let from = 0;
  function flush(end:number) {
    const text = body.slice(from,Math.min(end,limit));
    if (text) current().push(text);
  }
  for (let i=0;i<body.length;) {
    const top = stack.at(-1);
    const closing = top && body.startsWith(top.mark,i) && (i>from || top.children.length>0)
      && !(top.mark==='*' && body.startsWith('**',i) && !body.startsWith('***',i));
    const mark = closing ? top.mark : body.startsWith('++',i) ? '++' :
      body.startsWith('**',i) ? '**' : body[i]==='*' ? '*' : null;
    if (!mark) { i++; continue; }
    if (closing) {
      flush(i);
      const span = stack.pop()!;
      if (span.children.length) current().push(span);
    } else if (i<limit && /\S/.test(body[i+mark.length]??'') && !stack.some(s=>s.mark===mark)) {
      flush(i);
      stack.push({mark,children:[]});
    } else { i+=mark.length; continue; }
    i+=mark.length;
    from=i;
  }
  flush(body.length);
  while (stack.length) {
    const span = stack.pop()!;
    current().push(span.mark,...span.children);
  }
  return root;
}
