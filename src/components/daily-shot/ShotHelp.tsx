import { Dialog } from '../Dialog';
import { possessionLimit } from '../../lib/dailyShotRules';

function Rod({ x, y, second }: { x: number; y: number; second?: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M0 0V80" stroke="#112e28" strokeWidth="6" />
      <path d="M0 0V80" stroke="#ccd8d3" strokeWidth="4" />
      <path d="M-1 0V80" stroke="white" />
      {[y, second].map((at) =>
        at === undefined ? null : (
          <g key={at} transform={`translate(0 ${at})`}>
            <rect x="-9" y="-11" width="19" height="23" rx="4" fill="#163d77" stroke="#122538" strokeWidth="1.5" />
            <path d="M-8 -8H9M-8 8H9" stroke="#79c3ff" strokeWidth="2" />
            <circle r="7" fill="#34291d" stroke="#ffdfa5" strokeWidth="1.5" />
            <circle cx="-2" cy="-2" r="2" fill="#a99d86" />
          </g>
        ),
      )}
    </g>
  );
}

function Ball({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cy="1" r="9" fill="#182e27" />
      <circle r="8" fill="#fff4d8" />
      <path
        d="M0 -4 4 -1 2 3H-2L-4 -1ZM-7 -4 -5 -4 -6 1 -8 1ZM7 -4 5 -4 6 1 8 1ZM-2 8 -3 6 2 5 3 8ZM-2 -8H3L0 -6Z"
        fill="#30261f"
      />
    </g>
  );
}

function Lift({ x }: { x: number }) {
  return (
    <path
      transform={`translate(${x} 0)`}
      d="M-5 14 0 8 5 14M0 9V24M-5 66 0 72 5 66M0 71V56"
      stroke="#ffde79"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3"
      fill="none"
    />
  );
}

const tips = [
  ['Aim', 'Slide a blue rod up or down.'],
  ['Carry', 'Drag the ball to move both.'],
  ['Pass', 'Tap a teammate. Hold to preview.'],
  ['Shoot', 'Set power, then tap Kick.'],
] as const;

function Diagram({ action }: { action: (typeof tips)[number][0] }) {
  return (
    <svg viewBox="0 0 160 80" aria-hidden="true">
      <path d="M10 0V80M150 0V80M80 0V80M59 40a21 21 0 1 0 42 0a21 21 0 1 0-42 0" fill="none" stroke="#fff4d838" />
      {action === 'Aim' && (
        <>
          <Rod x={47} y={46} />
          <Lift x={28} />
          <path d="M69 39 135 15" stroke="#ffde79" strokeWidth="2.5" strokeDasharray="5 4" />
          <path d="M139 13 126 11 130 22Z" fill="#ffde79" />
          <Ball x={68} y={39} />
        </>
      )}
      {action === 'Carry' && (
        <>
          <Rod x={61} y={40} />
          <Lift x={62} />
          <Lift x={85} />
          <circle cx="85" cy="40" r="13" stroke="#ffde79" fill="none" strokeWidth="1.5" />
          <Ball x={85} y={40} />
        </>
      )}
      {action === 'Pass' && (
        <>
          <Rod x={28} y={29} />
          <Rod x={100} y={18} second={61} />
          <path d="M121 61 44 34M121 61V23" stroke="#ffde79" strokeWidth="2.5" strokeDasharray="5 4" />
          <path d="M42 33 54 31 51 41ZM121 17 115 28H127Z" fill="#ffde79" />
          <circle cx="28" cy="29" r="16" stroke="#ffde79" fill="none" strokeWidth="1.5" />
          <Ball x={121} y={61} />
        </>
      )}
      {action === 'Shoot' && (
        <>
          <path d="M116 0V80M116 11H88V69H116" fill="none" stroke="#fff4d863" />
          <rect x="137" y="17" width="24" height="46" fill="#183d31" stroke="#ffde79" strokeWidth="3" />
          <path d="M137 27H160M137 36H160M137 45H160M137 54H160M145 17V63M153 17V63" stroke="#ffe6a8aa" />
          <Rod x={30} y={40} />
          <path d="M59 40H127" stroke="#ffde79" strokeWidth="3" strokeDasharray="7 4" />
          <path d="M136 40 123 34V46Z" fill="#ffde79" />
          <Ball x={52} y={40} />
        </>
      )}
    </svg>
  );
}

export function ShotHelp({ close }: { close: () => void }) {
  return (
    <Dialog title="How to play" onClose={close} closeOnBackdrop className="daily-help">
      <p className="shot-objective">{possessionLimit} possessions. Aim for the gold net.</p>
      <div className="shot-tips">
        {tips.map(([action, tip]) => (
          <figure key={action}>
            <Diagram action={action} />
            <figcaption>
              <b>{action}</b>
              {tip}
            </figcaption>
          </figure>
        ))}
      </div>
      <p>Lose the ball and you lose a possession. Own goals cost two.</p>
      <p>
        <b>Fewest possessions wins.</b> Tied? Fewer passes on the scoring play, then fewer total kicks.
      </p>
      <details>
        <summary>Keyboard controls</summary>↑ ↓ aim · Shift + ↑ ↓ carry · P selects a teammate · Esc cancels ·
        Space kicks or passes
      </details>
    </Dialog>
  );
}
