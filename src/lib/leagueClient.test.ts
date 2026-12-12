import { expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { createCloudRepository } from './supabase';
import { createCloudCommentsRepository } from './commentsRepository';

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    channel: vi.fn(() => ({on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis()})),
    removeChannel: vi.fn(),
  })),
}));

it('shares the league client while keeping a reopened game subscribed during cleanup', () => {
  createCloudRepository();
  const first = createCloudCommentsRepository().subscribe('game', vi.fn(), vi.fn());
  const second = createCloudCommentsRepository().subscribe('game', vi.fn(), vi.fn());
  expect(createClient).toHaveBeenCalledTimes(1);
  const client = vi.mocked(createClient).mock.results[0].value;
  const [a,b] = client.channel.mock.calls;
  expect(a[0]).not.toEqual(b[0]);
  const [oldRoom,newRoom] = client.channel.mock.results;
  expect(newRoom.value.on).toHaveBeenCalledWith('postgres_changes', expect.objectContaining({filter:'game_id=eq.game'}), expect.any(Function));
  first();
  expect(client.removeChannel).toHaveBeenCalledExactlyOnceWith(oldRoom.value);
  second();
  expect(client.removeChannel).toHaveBeenLastCalledWith(newRoom.value);
});
