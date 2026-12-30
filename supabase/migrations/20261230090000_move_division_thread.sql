-- Reclassify Frank's original thread in place. Keep its URL, replies, reactions,
-- edit history, pins and activity order. Safe to replay after an early move.
update public.foos_forum_posts as post
set topic = 'Discussion'
from public.foos_players as author
where post.id = '18e4b24c-4410-4ff2-a8f9-55ff13d9293b'
  and post.author_id = author.id and lower(trim(author.name)) = 'frank'
  and post.topic = 'Divisions' and post.thread_id is null and post.deleted_at is null;
