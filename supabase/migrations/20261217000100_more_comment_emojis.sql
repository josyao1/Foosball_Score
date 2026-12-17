-- Append to the existing catalog so saved messages and recent picks keep their IDs.
insert into public.foos_comment_emojis (id, shortcode, label, image_path, poster_path, sort_order)
select id, id, label, '/emojis/v1/' || id || '.png', '/emojis/v1/' || id || '.png', sort_order
from (values
  ('dictator', 'Dictator', 7),
  ('excited-jeremy', 'Excited Jeremy', 8),
  ('punished-frank', 'Punished Frank', 9),
  ('brooksy-poo', 'Brooksy Poo', 10),
  ('happy-drew', 'Happy Drew', 11),
  ('hunrgy-max', 'Hunrgy Max', 12)
) as additions(id, label, sort_order)
on conflict (id) do nothing;
