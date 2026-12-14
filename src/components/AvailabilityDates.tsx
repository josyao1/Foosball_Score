import type { AvailabilityDraft } from '../lib/types';
import './availability-dates.css';

type Props = {
  draft: AvailabilityDraft;
  today: string;
  update: (patch: Partial<AvailabilityDraft>) => void;
  savedStart?: string;
  disabled?: boolean;
  returnLabel?: string;
};

export function AvailabilityDates({draft, today, update, savedStart, disabled, returnLabel='Return date'}: Props) {
  const start = draft.startDate ?? today;
  const scheduled = start > today;
  const earliestReturn = new Date(Date.parse(scheduled ? start : today) + 86400000).toISOString().slice(0, 10);
  return <div className="availability-dates">
    <label>Start date<input type="date" required disabled={disabled} value={start}
      min={savedStart && savedStart < today ? savedStart : today} onChange={e=>update({startDate:e.target.value})}/></label>
    <label>{returnLabel}<input type="date" disabled={disabled} value={draft.returnDate}
      min={earliestReturn} onChange={e=>update({returnDate:e.target.value})}/></label>
    <small>{scheduled && 'Available until the start date. '}
      {draft.returnDate ? 'Back at midnight Pacific on the return date.' : 'Leave the return date blank to end the absence manually.'}
    </small>
  </div>;
}
