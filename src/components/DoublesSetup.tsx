import { useState } from "react";
import { Check, Plus, Shuffle, User, Users, X } from "lucide-react";
import { PlayerJersey } from "./PlayerJersey";
import { Dialog } from "./Dialog";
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

export function ChooseFormat({
  choose,
  close,
}: {
  choose: (doubles: boolean) => void;
  close: () => void;
}) {
  return (
    <Dialog title="New tournament" onClose={close} className="cup-choice">
      <div className="duo-choices">
        <button onClick={() => choose(false)}>
          <User />
          <strong>Solos</strong>
          <small>1 vs 1</small>
        </button>
        <button onClick={() => choose(true)}>
          <Users />
          <strong>Doubles</strong>
          <small>2 vs 2</small>
        </button>
      </div>
    </Dialog>
  );
}

type Props = {
  roster: Entry[];
  pool: Entry[];
  teams: Entry[];
  method: Pairing;
  change: (pool: Entry[], teams: Entry[], method: Pairing) => void;
};
export function DoublesSetup({ roster, pool, teams, method, change }: Props) {
  const [first, pick] = useState<Entry | null>(null);
  const free = pool.filter(
    (p) => !teams.some((t) => members(t).some((m) => m.id === p.id)),
  );
  function update(next: Entry[], mode: Pairing, manual: Entry[] = []) {
    pick(null);
    const pairs = mode === "Manual" ? manual : pair(next, mode);
    change(
      next,
      pairs.map((t) => teams.find((old) => old.id === t.id) ?? t),
      mode,
    );
  }
  function select(next: Entry[]) {
    update(
      next,
      method,
      teams.filter((t) =>
        members(t).every((p) => next.some((m) => m.id === p.id)),
      ),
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
      return update(pool, "Manual", [...teams, team(first, p)]);
    const swap = (m: Entry) =>
      m.id === first.id ? p : m.id === p.id ? first : m;
    update(
      pool,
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
  return (
    <div className="duo-builder">
      <section>
        <div className="cup-row">
          <h3>Players · {pool.length}</h3>
          <button
            className="text-button"
            onClick={() => select(pool.length === roster.length ? [] : roster)}
          >
            {pool.length === roster.length ? "Clear selection" : "Select all"}
          </button>
        </div>
        <div className="cup-picks">
          {roster.map((p) => {
            const checked = pool.some((m) => m.id === p.id);
            return (
              <label key={p.id}>
                <input
                  type="checkbox"
                  aria-label={p.name}
                  checked={checked}
                  onChange={() =>
                    select(
                      checked
                        ? pool.filter((m) => m.id !== p.id)
                        : [...pool, p],
                    )
                  }
                />
                <Jerseys entry={p} />
                <span>{p.name}</span>
                <span className="cup-pick-mark">
                  {checked ? <Check size={15} /> : <Plus size={15} />}
                </span>
              </label>
            );
          })}
        </div>
      </section>
      <section>
        <h3>Build teams</h3>
        <div className="duo-method">
          {(["Manual", "Random", "Balanced"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={method === m}
              onClick={() => {
                if (method !== m) update(pool, m, m === "Manual" ? teams : []);
              }}
            >
              {m === "Balanced" ? "Elo balanced" : m}
            </button>
          ))}
        </div>
        {method === "Balanced" && (
          <small>
            Highest Team Elo pairs with lowest, then second highest with second lowest.
          </small>
        )}
        {method === "Balanced" && (
          <button className="text-button" onClick={() => update(pool, method)}>Rebalance teams</button>
        )}
        {method === "Random" && (
          <button className="text-button" onClick={() => update(pool, method)}>
            <Shuffle size={16} /> Shuffle teams
          </button>
        )}
        {method === "Manual" && teams.length > 0 && (
          <button
            className="text-button"
            onClick={() => update(pool, "Manual")}
          >
            Clear pairs
          </button>
        )}
        <p aria-live="polite">
          {first
            ? "Tap another player to pair or swap with " + first.name + "."
            : "Tap two free players to pair them, or two teammates from different teams to swap."}
        </p>
        {!!free.length && (
          <>
            <small>Unpaired · {free.length}</small>
            <div className="duo-free">{free.map(chip)}</div>
          </>
        )}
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
                    pool,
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
        <strong role="status">
          {pool.length < 4
            ? "Select at least four players."
            : pool.length % 2
              ? "Select an even number of players."
              : free.length
                ? "Pair all remaining players."
                : ""}
        </strong>
      </section>
    </div>
  );
}
