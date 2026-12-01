-- Read-only formatting checks: no queue entries, fixtures or Slack calls.
select case_name,actual,actual=expected as passed
from (
 select case_name,foos_private.slack_score_line(a,b,sa,sb) actual,expected
 from (values
  ('side a wins','chris','andrew',10,6,'⚽ Final: chris 10–6 andrew'),
  ('side b wins','chris','andrew',6,10,'⚽ Final: andrew 10–6 chris'),
  ('doubles','chris & frank','kevin',11,13,'⚽ Final: kevin 13–11 chris & frank'),
  ('draw','chris','andrew',9,9,'⚽ Final: chris 9–9 andrew (draw)'),
  ('escaped names','Slack A & Slack B','Slack C & Slack <@here>',1,2,'⚽ Final: Slack C & Slack &lt;@here&gt; 2–1 Slack A & Slack B')
 ) cases(case_name,a,b,sa,sb,expected)
) results;
