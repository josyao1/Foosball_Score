import {it,expect} from 'vitest';
import {activity,by} from './forumActivity';

const post={id:'a',createdAt:new Date(1).toISOString(),body:'Hello',authorId:'me'};
const thread={...post,reactions:{'😂':['mia','joe'],'👍':['mia']},replies:[
  {...post,id:'b',authorId:'mia',createdAt:new Date(2).toISOString()},
  {...post,id:'c',createdAt:new Date(3).toISOString()}
]};
it('flags new replies from others even on a post by the selected player',()=>{
  expect(activity(thread,'me',0)).toMatchObject({fresh:false,updates:1,Activity:3,Replies:2});
  expect(activity(thread,'me',2).updates).toBe(0);
  expect(activity(thread,'joe',0).fresh).toBe(true);
});
it('separates reaction totals, distinct people and recent activity',()=>{
  const a=activity(thread,'me',0);
  const b=activity({...post,id:'d',createdAt:new Date(4).toISOString(),replies:[]},'me',0);
  expect(a).toMatchObject({Players:3,Reactions:3,Replies:2});
  expect([b,a].sort(by('Reactions'))[0]).toBe(a);
  expect([a,b].sort(by('Activity'))[0]).toBe(b);
});
