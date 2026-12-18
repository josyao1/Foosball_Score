// @vitest-environment jsdom
import {it,expect} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {CommentEmoji} from './CommentEmoji';
it('keeps a readable shortcode when the shared image cannot load',()=>{
 render(<CommentEmoji id="max-shell"/>);const image=screen.getByRole('img',{name:':max-shell:'});
 expect(image.getAttribute('src')).toContain('/thumb/max-shell.webp');
 fireEvent.error(image);expect(image.getAttribute('src')).toContain('/max-shell.png');
 fireEvent.error(image);expect(screen.queryByRole('img')).toBeNull();expect(screen.getByText(':max-shell:')).toBeTruthy();cleanup();
});
it('does not load arbitrary unknown image IDs',()=>{
 render(<CommentEmoji id="retired-id"/>);expect(screen.queryByRole('img')).toBeNull();expect(screen.getByText(':retired-id:')).toBeTruthy();cleanup();
});
