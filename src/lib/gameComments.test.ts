import {describe,it,expect} from 'vitest';
import {validateCommentBody,mergeCommentRows,type GameComment} from './gameComments';
describe('comment text and reconciliation',()=>{
 it('counts Unicode code points, trims, and preserves plain text',()=>{
  expect(validateCommentBody('  <b>hello</b>\nthere  ')).toBe('<b>hello</b>\nthere');
  expect(validateCommentBody('😀'.repeat(500))).toHaveLength(1000);
  expect(()=>validateCommentBody('😀'.repeat(501))).toThrow('500');
  expect(()=>validateCommentBody(' \n ')).toThrow();
 });
 it('rejects stale versions and orders equal-time rows deterministically',()=>{
  const a={id:'a',createdAt:'2026-12-06T00:00:00Z',revision:2,body:null,deletedAt:'now'} as GameComment;
  const b={...a,id:'b',body:'Hi',deletedAt:null};
  expect(mergeCommentRows([b,a],[{...a,revision:1,body:'old'}])).toEqual([a,b]);
 });
});
