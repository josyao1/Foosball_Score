import { useState } from "react";
const key = (gameId: string) => `tabletalk.notify-slack:${gameId}`;
function read(gameId: string) {
  const sandbox = import.meta.env.VITE_TOURNAMENT_SANDBOX === "yes";
  let send = !sandbox;
  try {
    const value = sessionStorage.getItem(key(gameId));
    send = value === null ? !sandbox : value === "on";
  } catch {
    /* Keep the normal default if storage is unavailable. */
  }
  return { gameId, send };
}
/** Live defaults on, sandbox defaults off. Reloads retain the per-game choice. */
export function useGameSlackChoice(gameId: string) {
  const [choice, setChoice] = useState(() => read(gameId));
  if (choice.gameId !== gameId) setChoice(read(gameId));
  const setSend = (send: boolean) => {
    setChoice({ gameId, send });
    try {
      sessionStorage.setItem(key(gameId), send ? "on" : "off");
    } catch {
      /* The current page still retains the choice. */
    }
  };
  return [choice.send, setSend] as const;
}

// The tournament preference seeds the existing per-game choice on this device.
const tournamentKey = (id: string) => "tabletalk.tournament-slack:" + id;
export function tournamentSlackDefault(id: string) {
  try {
    const saved = localStorage.getItem(tournamentKey(id));
    if (saved !== null) return saved === "on";
  } catch {
    /* Use the standard default. */
  }
  return import.meta.env.VITE_TOURNAMENT_SANDBOX !== "yes";
}
export function saveTournamentSlackDefault(id: string, send: boolean) {
  try {
    localStorage.setItem(tournamentKey(id), send ? "on" : "off");
  } catch {
    /* Per-game controls remain available. */
  }
}
export function initializeTournamentSlack(gameId: string, id: string) {
  try {
    sessionStorage.setItem(
      key(gameId),
      tournamentSlackDefault(id) ? "on" : "off",
    );
  } catch {
    /* Use the standard default. */
  }
}
