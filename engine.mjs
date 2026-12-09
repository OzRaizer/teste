export const travelers = [
  { id: "shepherd", name: "Pastor" },
  { id: "wolf", name: "Lobo", withArticle: "o lobo" },
  { id: "sheep", name: "Ovelha", withArticle: "a ovelha" },
  { id: "grass", name: "Capim", withArticle: "o capim" }
];

export const modes = {
  adventure: { name: "Aventura", assists: true },
  race: { name: "Contra o tempo", assists: false },
  daily: { name: "Desafio diário", assists: false }
};

const dailyLayouts = [
  { state: 0, destination: 1, name: "A primeira travessia" },
  { state: 4, destination: 1, name: "A ovelha chegou primeiro" },
  { state: 7, destination: 1, name: "O capim ficou para trás" },
  { state: 2, destination: 1, name: "Um lobo do outro lado" },
  { state: 15, destination: 0, name: "A viagem de volta" },
  { state: 11, destination: 0, name: "O chamado da outra margem" },
  { state: 13, destination: 0, name: "De volta à margem oeste" }
];

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function getChallenge(mode, day = utcDay()) {
  if (mode !== "daily") return { state: 0, destination: 1, name: "A travessia" };
  const days = Math.floor(Date.parse(day + "T00:00:00Z") / 86400000);
  const index = ((days % dailyLayouts.length) + dailyLayouts.length) % dailyLayouts.length;
  return dailyLayouts[index];
}

export function shore(state, traveler = 0) {
  return (state >> traveler) & 1;
}

export function conflict(state) {
  const sheep = shore(state, 2);
  if (sheep === shore(state)) return null;
  if (sheep === shore(state, 1)) return "O lobo ficou a sós com a ovelha.";
  if (sheep === shore(state, 3)) return "A ovelha ficou a sós com o capim.";
  return null;
}

export function crossRiver(state, passenger = 0) {
  if (!Number.isInteger(passenger) || passenger < 0 || passenger >= travelers.length) return null;
  if (passenger && shore(state, passenger) !== shore(state)) return null;
  return state ^ (passenger ? 1 | (1 << passenger) : 1);
}

export function isWon(state, destination) {
  return state === (destination ? 15 : 0);
}

export function findRoute(initial, destination) {
  const queue = [{ state: initial, moves: [] }];
  const seen = new Set([initial]);
  for (const entry of queue) {
    if (isWon(entry.state, destination)) return entry.moves;
    for (let passenger = 0; passenger < travelers.length; passenger += 1) {
      const next = crossRiver(entry.state, passenger);
      if (next === null || seen.has(next) || conflict(next)) continue;
      seen.add(next);
      queue.push({ state: next, moves: [...entry.moves, passenger] });
    }
  }
  return null;
}

export function formatTime(ms, precise = false) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const secondPart = String(totalSeconds % 60).padStart(2, "0");
  return minutes + ":" + secondPart + (precise ? "," + Math.floor(ms / 100) % 10 : "");
}

export function resultOrder(a, b) {
  return a.milliseconds - b.milliseconds || a.attempts - b.attempts || a.moves - b.moves;
}
