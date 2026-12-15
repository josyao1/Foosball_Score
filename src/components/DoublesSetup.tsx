import { useState, type ReactNode } from "react";
import { Shuffle, X } from "lucide-react";
import { TournamentSwitch } from "./TournamentSwitch";
import { PlayerJersey } from "./PlayerJersey";
import { members, pair, team, type Pairing } from "../lib/doubles";
import type { Entry } from "../lib/tournaments";

export function Jerseys({ entry }: { entry: Entry }) {
  const shirts = members(entry).map((p) => (
    <PlayerJersey key={p.id} name={p.name} decorative />
  ));
  return entry.members ? (
    <span className="duo-shirts">{shirts}</span>
  ) : (
    shirts[0]
  );
}

type Props = {
  pool: Entry[];
  teams: Entry[];
  method: Pairing;
  children: ReactNode;
  change: (teams: Entry[], method: Pairing) => void;
};
export function DoublesSetup({ pool, teams, method, change, children }: Props) {
  const [first, pick] = useState<Entry | null>(null);
  const free = pool.filter(
    (p) => !teams.some((t) => members(t).some((m) => m.id === p.id)),
  );
  function update(mode: Pairing, manual: Entry[] = []) {
    pick(null);
    const pairs = mode === "Manual" ? manual : pair(pool, mode);
    change(
      pairs.map((t) => teams.find((old) => old.id === t.id) ?? t),
      mode,
    );
  }
  function tap(p: Entry) {
    if (!first || first.id === p.id) {
      pick(first ? null : p);
      return;
    }
    const has = (id: string) =>
      teams.some((t) => members(t).some((m) => m.id === id));
    if (!has(first.id) && !has(p.id))
      return update("Manual", [...teams, team(first, p)]);
    const swap = (m: Entry) =>
      m.id === first.id ? p : m.id === p.id ? first : m;
    update(
      "Manual",
      teams.map((t) => {
        const [a, b] = t.members!;
        return [a, b].some((m) => m.id === first.id || m.id === p.id)
          ? team(swap(a), swap(b), t.penalty)
          : t;
      }),
    );
  }
  const chip = (p: Entry) => (
    <button
      key={p.id}
      className="duo-chip"
      aria-pressed={first?.id === p.id}
      onClick={() => tap(p)}
    >
      <Jerseys entry={p} />
      <span>
        {p.name}
        <small>{Math.round(p.rating)}</small>
      </span>
    </button>
  );
  const unpaired = <>
    <h3>Unpaired · {free.length}</h3>
    <div className="duo-free">{free.map(chip)}</div>
  </>;
  return (
    <div className="duo-builder">
      <section>
        <div className="cup-row">
          <h3>Pairing</h3>
          {method === "Balanced" && (
            <button className="text-button" onClick={() => update(method)}>Rebalance teams</button>
          )}
          {method === "Random" && (
            <button className="text-button" onClick={() => update(method)}>
              <Shuffle size={16} /> Shuffle teams
            </button>
          )}
          {method === "Manual" && teams.length > 0 && (
            <button
              className="text-button"
              onClick={() => update("Manual")}
            >
              Clear pairs
            </button>
          )}
        </div>
        <TournamentSwitch label="Pairing" value={method} options={["Manual","Random","Balanced"] as const}
          render={m=>m==="Balanced"?"Elo balanced":m}
          change={m=>update(m,m==="Manual"?teams:[])}/>
        <p aria-live="polite">
          {first ? "Tap another player to pair or swap with " + first.name + "."
            : method === "Balanced" ? "Highest Team Elo pairs with lowest. Tap two players to swap."
            : "Tap two players to pair or swap them."}
        </p>
        {children}
      </section>
      <section>
        {free.length>0 && unpaired}
        {teams.length>0 && <h3>Teams · {teams.length}</h3>}
        {teams.map((t, i) => (
          <div className="duo-team" key={t.id}>
            <small>
              Seed {i + 1} · {Math.round(t.rating)} combined Team Elo
            </small>
            <div>
              {members(t).map(chip)}
              <button
                aria-label={"Unpair " + t.name}
                onClick={() =>
                  update(
                    "Manual",
                    teams.filter((v) => v !== t),
                  )
                }
              >
                <X size={17} />
              </button>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
