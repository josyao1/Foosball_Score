import './slack-notification-choice.css';

export function SlackNotificationChoice({checked,onChange,disabled=false}: {
 checked:boolean; onChange:(checked:boolean)=>void; disabled?:boolean;
}) {
 return <label className="slack-notification-choice">
  <input type="checkbox" checked={checked} disabled={disabled} onChange={event=>onChange(event.target.checked)}/>
  <span>{import.meta.env.VITE_TOURNAMENT_SANDBOX==='yes'?'Preview Slack message only (no post)':'Send score to Slack'}</span>
 </label>;
}
