import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useGameComments } from '../lib/useGameComments';

export function FinishedGoalTimeline({ children }: { children: ReactNode }) {
  const { loading, total } = useGameComments();
  const details = useRef<HTMLDetailsElement>(null);
  const initialized = useRef(false);

  // Apply the default once. Comment refreshes should never move the reader.
  useLayoutEffect(() => {
    if (loading || initialized.current || !details.current) return;
    initialized.current = true;
    details.current.open = total === 0;
  }, [loading, total]);

  return (
    <details ref={details} className="finished-goal-timeline"
      onToggle={() => { initialized.current = true; }}>
      {children}
    </details>
  );
}
