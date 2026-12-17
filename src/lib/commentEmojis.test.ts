import {it,expect} from 'vitest';
import {COMMENT_EMOJIS,findCommentEmoji,emojiBody} from './commentEmojis';
it('resolves the supplied shortcodes in upload order without accepting arbitrary paths',()=>{
 expect(COMMENT_EMOJIS.map(e=>e.id)).toEqual([
  'frank-good-boy','max-f','chris-piano','sad-frank','locked-in-frank','shocked-kevin','max-shell',
  'dictator','excited-jeremy','punished-frank','brooksy-poo','happy-drew','hunrgy-max',
 ]);
 expect(findCommentEmoji('max-f')?.posterPath).toMatch(/^\/emojis\/v1\//);
 expect(emojiBody('max-f')).toBe(':max-f:');
 expect(()=>emojiBody('https://evil/image')).toThrow('unavailable');
});
