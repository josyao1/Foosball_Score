import {RefreshCw,Wifi} from 'lucide-react';
import './sync-notice.css';

type Props = {
  error: string;
  kind: 'refresh' | 'save';
  hasLoaded: boolean;
  refreshing: boolean;
  busy: boolean;
  onRetry: () => void;
};

/** App-wide status; a failed write must never look like a harmless stale refresh. */
export function SyncNotice({error,kind,hasLoaded,refreshing,busy,onRetry}: Props) {
  if (!error) return null;
  const failedSave = kind === 'save';
  const message = failedSave
    ? 'Check the current score before trying that change again.'
    : hasLoaded ? 'Showing the last update. Try again in a moment.' : 'Try again in a moment.';

  return <div className={`sync-notice${failedSave ? ' sync-notice-save' : ''}`} role={failedSave ? 'alert' : 'status'}>
    <Wifi size={17}/>
    <div>
      <strong>{failedSave ? 'Couldn’t confirm your last change' : 'Having trouble refreshing'}</strong>
      <p>{message}</p>
      <details><summary>Technical details</summary><p>{error}</p></details>
    </div>
    <button className="button secondary" onClick={onRetry} disabled={busy || refreshing}>
      <RefreshCw size={14} className={refreshing ? 'loading-spinner' : ''}/>
      {refreshing ? 'Refreshing…' : 'Retry'}
    </button>
  </div>;
}
