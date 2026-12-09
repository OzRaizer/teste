import {
  travelers, modes, utcDay, getChallenge, shore, conflict, crossRiver, isWon,
  findRoute, formatTime, resultOrder
} from "./engine.mjs";

const byId = (id) => document.getElementById(id);
const all = (selector) => [...document.querySelectorAll(selector)];
const views = {
  home: byId("home"), story: byId("story"), game: byId("board-view"), ranking: byId("ranking")
};
const crossButton = byId("cross");
const undoButton = byId("undo");
const hintButton = byId("hint");
const restartButton = byId("restart");
const boat = byId("boat");
const cargo = byId("boat-cargo");
const status = byId("game-status");
const result = byId("result-panel");
const rankMode = byId("ranking-mode");
const nickname = byId("nickname");
const root = document.documentElement;
const mediaMotion = matchMedia("(prefers-reduced-motion: reduce)");

const scoreKey = "enigma-do-rio-scores-v2";
const oldScoreKey = "enigma-do-rio-scores-v1";
const preferenceKey = "enigma-do-rio-settings-v2";
const nameKey = "enigma-do-rio-nickname";
const dayText = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" });
const banks = [byId("left-bank"), byId("right-bank")];
const coast = ["margem oeste", "margem leste"];
const memory = new Map();

let currentView = "home";
let match;
let chapter = 0;
let audio;
let settings = { sound: false, motion: false, contrast: false, ...readStorage(preferenceKey, {}) };

const chapters = [
  {
    title: "Um caminho interrompido",
    text: "O pastor seguia para casa com uma ovelha, um lobo e um feixe de capim. Quando o sol começou a baixar, o rio cortou o caminho. Na margem, só havia um bote pequeno."
  },
  {
    title: "Quem pode ficar com quem?",
    text: "O pastor conhecia seus companheiros. Se o lobo ficasse a sós com a ovelha, ela viraria jantar. E, se a ovelha ficasse com o capim, o feixe desapareceria num instante."
  },
  {
    title: "Há lugar para mais um",
    text: "O bote só leva o pastor e um passageiro. A outra margem está logo ali. Quem você levaria na primeira viagem?"
  }
];
const tokens = travelers.slice(1).map(({ id, name }, index) => {
  const button = document.createElement("button");
  button.className = "token";
  button.type = "button";
  const figure = document.createElement("img");
  figure.src = "assets/" + id + ".webp";
  figure.alt = "";
  figure.width = 72;
  figure.height = 72;
  const label = document.createElement("span");
  label.textContent = name;
  const key = document.createElement("kbd");
  key.textContent = index + 1;
  key.setAttribute("aria-hidden", "true");
  label.append(" ", key);
  button.append(figure, label);
  button.addEventListener("click", () => selectPassenger(index + 1));
  return button;
});

function readStorage(key, fallback) {
  if (memory.has(key)) return memory.get(key);
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    memory.delete(key);
    return true;
  } catch {
    memory.set(key, value);
    return false;
  }
}

function showView(name) {
  currentView = name;
  for (const [key, section] of Object.entries(views)) section.hidden = key !== name;
  const navName = name === "game" ? "home" : name;
  for (const item of all("nav [data-view]")) {
    if (item.dataset.view === navName) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
  if (name === "ranking") renderRanking();
  if (name === "story") renderStory();
  if (name === "game") renderGame();
  views[name].querySelector("h1").focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function renderStory() {
  const current = chapters[chapter];
  byId("chapter-title").textContent = current.title;
  byId("chapter-copy").textContent = current.text;
  document.querySelector(".story-stage").className = "story-stage scene-" + chapter;
  all(".story-pages i").forEach((dot, index) => dot.classList.toggle("active", index === chapter));
  const back = byId("story-back");
  back.disabled = chapter === 0;
  byId("story-next").textContent = chapter === chapters.length - 1 ? "Começar aventura" : "Continuar";
}

function applySettings() {
  root.dataset.motion = settings.motion ? "reduce" : "normal";
  root.dataset.contrast = String(settings.contrast);
  for (const name of ["sound", "motion", "contrast"]) byId(name + "-option").checked = settings[name];
}

function playSound(effect) {
  if (!settings.sound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audio ??= new Audio();
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const notes = effect === "win" ? [440, 554, 659] : effect === "error" ? [196, 164] : [effect === "cross" ? 330 : 494];
    notes.forEach((note, index) => {
      const start = audio.currentTime + index * .085;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = note;
      gain.gain.setValueAtTime(.001, start);
      gain.gain.exponentialRampToValueAtTime(.075, start + .024);
      gain.gain.exponentialRampToValueAtTime(.001, start + .16);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + .17);
    });
  } catch {
    // Audio is optional and never blocks play.
  }
}

function startMatch(mode) {
  if (match?.mode === mode && !match.won) {
    showView("game");
    return;
  }
  const day = utcDay();
  const challenge = getChallenge(mode, day);
  match = {
    mode, challenge, day, state: challenge.state, selected: 0, history: [],
    attempts: 1, active: false, startedAt: performance.now(), won: false, busy: false,
    milliseconds: 0, animationTime: 0, animationStartedAt: 0, saved: false,
    feedback: "", kind: "", error: null
  };
  byId("mode-label").textContent = modes[mode].name;
  byId("game-title").textContent = challenge.name;
  const transitionNote = mode === "daily" ? dayText.format(new Date(day + "T12:00:00Z")) + " · " : "";
  byId("game-intro").textContent = transitionNote + "Leve todos à " + coast[challenge.destination] + ".";
  byId("left-title").toggleAttribute("data-goal", challenge.destination === 0);
  byId("right-title").toggleAttribute("data-goal", challenge.destination === 1);
  byId("time-stat").hidden = mode === "adventure";
  undoButton.hidden = !modes[mode].assists;
  hintButton.hidden = !modes[mode].assists;
  byId("share-status").hidden = true;
  byId("save-status").textContent = "";
  nickname.value = readStorage(nameKey, "");
  showView("game");
}

function feedback(message, kind = "") {
  match.feedback = message;
  match.kind = kind;
  renderGame();
}

function selectPassenger(passenger) {
  if (!match || match.busy || match.error || match.won || shore(match.state, passenger) !== shore(match.state)) return;
  match.selected = passenger === match.selected ? 0 : passenger;
  playSound("select");
  feedback(match.selected ? travelers[passenger].name + " a bordo." : "O segundo assento do bote está vazio.");
}

function renderGame() {
  const { state, selected, won, busy, history, challenge, mode, error } = match;
  const side = shore(state);
  boat.dataset.side = side;
  const label = selected ? " e " + travelers[selected].withArticle : "";
  boat.setAttribute("aria-label", "Bote com o pastor" + label + " na " + coast[side]);
  if (selected) cargo.src = "assets/" + travelers[selected].id + ".webp";
  cargo.hidden = !selected;
  tokens.forEach((token, index) => {
    const traveler = index + 1;
    const location = shore(state, traveler);
    if (token.parentElement !== banks[location]) banks[location].append(token);
    token.setAttribute("aria-label", travelers[traveler].name + " na " + coast[location]);
    token.setAttribute("aria-pressed", String(traveler === selected));
    token.setAttribute("aria-disabled", String(side !== location || busy || won || Boolean(error)));
    token.classList.toggle("in-transit", busy && traveler === selected);
  });
  crossButton.disabled = busy || Boolean(error) || won;
  crossButton.textContent = selected ? "Atravessar com " + travelers[selected].withArticle : "Atravessar sozinho";
  undoButton.disabled = busy || won || history.length === 0;
  hintButton.disabled = busy || Boolean(error) || won;
  restartButton.disabled = busy;
  restartButton.textContent = won ? "Nova partida" : error && !modes[mode].assists ? "Tentar novamente" : "Recomeçar";
  byId("moves").textContent = history.length;
  byId("attempts").textContent = match.attempts;
  status.dataset.kind = match.kind;
  const statusText = match.feedback || "O pastor está na " + coast[side] + ". Destino: " + coast[challenge.destination] + ".";
  if (status.textContent !== statusText) status.textContent = statusText;
  result.hidden = !won;
  byId("save-score").hidden = match.saved;
  updateTimer();
}

function updateTimer() {
  if (currentView !== "game" || !match || match.mode === "adventure") return;
  const text = formatTime(match.won ? match.milliseconds : activeTime(match));
  if (byId("timer").textContent !== text) byId("timer").textContent = text;
}

function activeTime(round) {
  const now = round.busy ? round.animationStartedAt : performance.now();
  return Math.max(0, Math.floor(now - round.startedAt - round.animationTime));
}

function move() {
  if (crossButton.disabled) return;
  const round = match;
  const next = crossRiver(round.state, round.selected);
  if (next === null) return;
  round.history.push(round.state);
  round.state = next;
  round.active = true;
  round.busy = true;
  round.animationStartedAt = performance.now();
  playSound("cross");
  feedback("O bote está atravessando.");
  const finish = () => {
    if (match !== round) return;
    round.animationTime += performance.now() - round.animationStartedAt;
    round.busy = false;
    round.selected = 0;
    round.error = conflict(round.state);
    if (round.error) {
      playSound("error");
      feedback(round.error + (modes[round.mode].assists ? " Desfaça a jogada ou recomece." : "Tente novamente."), "error");
      if (currentView === "game") (modes[round.mode].assists ? undoButton : restartButton).focus();
      return;
    }
    if (isWon(round.state, round.challenge.destination)) {
      round.won = true;
      round.milliseconds = activeTime(round);
      const moves = round.history.length;
      const tries = round.attempts;
      byId("result-summary").textContent = formatTime(round.milliseconds, true) + " · " + moves + (moves === 1 ? " travessia" : " travessias") + " · " + tries + (tries === 1 ? " tentativa" : " tentativas");
      playSound("win");
      feedback("Travessia concluída!", "good");
      if (currentView === "game") byId("result-title").focus();
      return;
    }
    feedback("O pastor chegou à " + coast[shore(round.state)] + ".");
    if (currentView === "game" && document.activeElement === document.body) crossButton.focus();
  };
  if (settings.motion || mediaMotion.matches) finish();
  else window.setTimeout(finish, 450);
}

function undo() {
  if (undoButton.disabled || !modes[match.mode].assists) return;
  if (match.error) match.attempts += 1;
  match.state = match.history.pop();
  match.selected = 0;
  match.error = null;
  feedback("Última travessia desfeita.");
  crossButton.focus();
}

function showHint() {
  if (hintButton.disabled) return;
  const route = findRoute(match.state, match.challenge.destination);
  if (!route?.length) return;
  const passenger = route[0];
  feedback(passenger ? "Dica: leve " + travelers[passenger].withArticle + " na próxima travessia." : "Dica: faça a próxima travessia sozinho.");
}

function restart() {
  if (match.won) {
    startMatch(match.mode);
    return;
  }
  if (match.active) match.attempts += 1;
  match.state = match.challenge.state;
  match.selected = 0;
  match.history = [];
  match.active = false;
  match.error = null;
  feedback("O tabuleiro voltou à posição inicial.");
  crossButton.focus();
}

function nameKeyFor(name) {
  return name.normalize("NFC").trim().toLocaleLowerCase("pt-BR");
}

function isScore(score) {
  return score && typeof score.name === "string" && Number.isInteger(score.milliseconds) && score.milliseconds >= 0
    && Number.isInteger(score.attempts) && score.attempts > 0;
}

function loadScores() {
  const scores = readStorage(scoreKey, null);
  if (Array.isArray(scores)) return scores.filter(isScore);
  const legacy = readStorage(oldScoreKey, []);
  return Array.isArray(legacy)
    ? legacy.filter(isScore).map((entry) => ({ ...entry, mode: "adventure", day: "", moves: 7 }))
    : [];
}

function saveScore(event) {
  event.preventDefault();
  if (!match?.won || match.saved) return;
  const name = nickname.value.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!name || name.length > 32) {
    nickname.setCustomValidity("Informe um nome de 1 a 32 caracteres.");
    nickname.reportValidity();
    return;
  }
  const score = {
    name, mode: match.mode, day: match.mode === "daily" ? match.day : "",
    milliseconds: match.milliseconds, attempts: match.attempts, moves: match.history.length
  };
  const rows = loadScores();
  const index = rows.findIndex((row) => row.mode === score.mode && row.day === score.day && nameKeyFor(row.name) === nameKeyFor(name));
  const improved = index < 0 || resultOrder(score, rows[index]) < 0;
  if (index < 0) rows.push(score);
  else if (improved) rows[index] = score;
  const persisted = writeStorage(scoreKey, rows);
  writeStorage(nameKey, name);
  rankMode.value = match.mode;
  match.saved = true;
  const saveStatus = byId("save-status");
  saveStatus.textContent = persisted
    ? improved ? "Resultado salvo neste navegador." : "Seu melhor resultado já está salvo."
    : "O resultado ficará disponível enquanto esta página estiver aberta.";
  renderGame();
  byId("share").focus();
}

function renderRanking() {
  const mode = rankMode.value;
  const today = utcDay();
  const rows = loadScores().filter((score) => score.mode === mode && (mode !== "daily" || score.day === today))
    .sort((a, b) => resultOrder(a, b) || a.name.localeCompare(b.name, "pt-BR")).slice(0, 50);
  byId("ranking-empty").hidden = rows.length > 0;
  const table = byId("ranking-table");
  table.hidden = rows.length === 0;
  byId("ranking-body").replaceChildren(...rows.map((score, index) => {
    const row = document.createElement("tr");
    for (const value of [index + 1, score.name, formatTime(score.milliseconds, true), score.attempts]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  }));
}

async function shareResult() {
  if (!match?.won) return;
  const tries = match.attempts;
  const resultText = "Resolvi O Enigma do Rio em " + formatTime(match.milliseconds, true)
    + ", com " + tries + (tries === 1 ? " tentativa" : " tentativas") + " no modo " + modes[match.mode].name + ".";
  const url = new URL(".", location.href).href;
  const challengeLink = new URL(url);
  challengeLink.searchParams.set("modo", match.mode);
  const shareStatus = byId("share-status");
  try {
    if (navigator.share) {
      await navigator.share({ title: "O Enigma do Rio", text: resultText, url: challengeLink.href });
      return;
    }
    await navigator.clipboard.writeText(resultText + " " + challengeLink.href);
    shareStatus.textContent = "Resultado e link copiados.";
  } catch (error) {
    if (error.name === "AbortError") return;
    shareStatus.textContent = resultText + " " + challengeLink.href;
  }
  shareStatus.hidden = false;
}

for (const trigger of all("[data-view]")) trigger.addEventListener("click", () => showView(trigger.dataset.view));
for (const trigger of all("[data-mode]")) trigger.addEventListener("click", () => startMatch(trigger.dataset.mode));
for (const name of ["sound", "motion", "contrast"]) {
  const input = byId(name + "-option");
  input.addEventListener("change", () => {
    settings[name] = input.checked;
    writeStorage(preferenceKey, settings);
    applySettings();
    if (name === "sound" && input.checked) playSound("select");
  });
}
byId("open-settings").addEventListener("click", () => byId("settings").showModal());
for (const id of ["open-help", "game-rules"]) byId(id).addEventListener("click", () => byId("help").showModal());
byId("story-back").addEventListener("click", () => {
  chapter -= 1;
  renderStory();
  if (!chapter) byId("story-next").focus();
});
byId("story-next").addEventListener("click", () => {
  if (chapter === chapters.length - 1) startMatch("adventure");
  else {
    chapter += 1;
    renderStory();
  }
});
crossButton.addEventListener("click", move);
undoButton.addEventListener("click", undo);
hintButton.addEventListener("click", showHint);
restartButton.addEventListener("click", restart);
byId("save-score").addEventListener("submit", saveScore);
nickname.addEventListener("input", () => nickname.setCustomValidity(""));
byId("share").addEventListener("click", shareResult);
rankMode.addEventListener("change", renderRanking);
byId("rank-play").addEventListener("click", () => startMatch(rankMode.value));
window.addEventListener("storage", (event) => {
  if (currentView === "ranking" && (event.key === scoreKey || event.key === null)) renderRanking();
});
window.addEventListener("keydown", (event) => {
  if (currentView !== "game" || event.altKey || event.ctrlKey || event.metaKey || event.repeat
      || document.querySelector("dialog[open]") || event.target.matches("input, select, textarea, [contenteditable]")) return;
  if (["1", "2", "3"].includes(event.key)) {
    selectPassenger(Number(event.key));
    event.preventDefault();
  }
});
window.setInterval(updateTimer, 250);
applySettings();
const sharedMode = new URLSearchParams(location.search).get("modo");
if (sharedMode && Object.hasOwn(modes, sharedMode)) startMatch(sharedMode);
