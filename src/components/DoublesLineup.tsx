import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { Dialog } from "./Dialog";
import { PlayerJersey } from "./PlayerJersey";
import { members } from "../lib/doubles";
import { roundLabel, type Match, type Tournament } from "../lib/tournaments";

export function DoublesLineup({ t, match, busy, error, close, start }: {
  t: Tournament;
  match: Match;
  busy: boolean;
  error: string;
  close: () => void;
  start: (out?: string) => void;
}) {
  const [out, setOut] = useState<string>();
  const teams = [match.a, match.b].map(id => t.entries.find(e => e.id === id)!);
  const solo = teams.find(e => members(e).some(p => p.id === out));
  const partner = solo && members(solo).find(p => p.id !== out);
  const format = teams.map(e => e === solo ? 1 : 2).join("v");
  const rated = teams[0].penalty === teams[1].penalty;
  return <Dialog title="Game lineup" className="cup-lineup" onClose={close} dismissible={!busy}>
    <small>{roundLabel(match.round)} · Game {match.games.length + 1}</small>
    <p>Tap a player to sit them out for this game only.</p>
    {teams.map((e,i) => <div key={e.id}>
      {i === 1 && <div className="cup-lineup-vs">vs</div>}
      <div className="cup-lineup-pair">
        {members(e).map(p => {
          const absent = out === p.id;
          const Icon = absent ? Minus : Check;
          return <button type="button" key={p.id} disabled={busy} aria-label={p.name + " sitting out"}
            aria-pressed={absent} onClick={() => setOut(absent ? undefined : p.id)}>
            <PlayerJersey name={p.name} decorative/>
            <strong>{p.name}</strong>
            <small><Icon size={13}/>{absent ? "Out" : "Playing"}</small>
          </button>;
        })}
      </div>
    </div>)}
    <p role="status" className="muted">
      {partner && <>{partner.name} covers all four rods. </>}
      {rated ? "Only players at the table earn stats and Elo." : "Handicap game · No league stats or Elo."}
    </p>
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="button primary full" disabled={busy} onClick={() => start(out)}>
      Start {format} game
    </button>
  </Dialog>;
}
