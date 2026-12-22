"use strict";
const el = (id) => document.getElementById(id);
const make = (tag, text) =>
  Object.assign(document.createElement(tag), { textContent: text });
const games = el("games"),
  seek = el("seek"),
  board = el("board");
const squares = Array.from(
  { length: 36 },
  (_, i) => "abcdef"[i % 6] + (1 + Math.floor(i / 6)),
);
// Pick each hat once so replaying or seeking keeps it on the same piece.
const startingHats = squares.map(() => {
  const direction = Math.random() < 0.5 ? -1 : 1;
  const tilt = Math.floor(Math.random() * 11) - 5;
  return `scaleX(${direction}) rotate(${tilt}deg)`;
});
let timer,
  records = [],
  previousGame,
  previousPly;
function stop() {
  clearInterval(timer);
  timer = null;
  el("play").textContent = "Play";
}
function render(n) {
  const g = records[games.selectedIndex];
  if (!g) return;
  const pieces = [..."RNQKNRPPPPPP............pppppprnqknr"];
  const hats = startingHats.slice();
  seek.max = g.moves.length;
  seek.value = n;
  n = Number(seek.value);
  const last = g.moves[n - 1] || "";
  for (const move of g.moves.slice(0, n)) {
    const a = squares.indexOf(move.slice(0, 2)),
      b = squares.indexOf(move.slice(2, 4));
    pieces[b] = move.length === 5 ? (pieces[a] === "P" ? "Q" : "q") : pieces[a];
    pieces[a] = ".";
    hats[b] = hats[a];
  }
  board.replaceChildren();
  const labels = [];
  for (let rank = 5; rank >= 0; rank--)
    for (let file = 0; file < 6; file++) {
      const i = rank * 6 + file,
        s = squares[i],
        p = pieces[i];
      const cell = make("div", "");
      const piece = make(
        "span",
        p === "." ? "" : "♟♞♜♛♚"["PNRQK".indexOf(p.toUpperCase())] + "\uFE0E",
      );
      if (p.toUpperCase() === "P") piece.classList.add("pawn");
      if (p.toUpperCase() === "N") piece.classList.add("knight");
      if (p !== ".") piece.style.setProperty("--hat-transform", hats[i]);
      cell.append(piece);
      if (
        g === previousGame &&
        n === previousPly + 1 &&
        last.slice(2, 4) === s &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        const from = squares.indexOf(last.slice(0, 2));
        const dx = ((from % 6) - file) * 100,
          dy = (rank - Math.floor(from / 6)) * 100;
        piece.animate(
          [
            { transform: "translate(" + dx + "%," + dy + "%)" },
            { transform: "none" },
          ],
          { duration: 245, easing: "ease-out" },
        );
      }
      if ((file + rank) % 2 === 0) cell.classList.add("dark");
      if (p !== "." && p === p.toUpperCase()) cell.classList.add("light-piece");
      if (["b2", "e2", "b5", "e5"].includes(s)) cell.classList.add("gate");
      if (last.includes(s)) cell.classList.add("last");
      if (p !== ".") labels.push(s + " " + p);
      if (file === 0 || rank === 0) cell.append(make("small", s));
      board.append(cell);
    }
  previousGame = g;
  previousPly = n;
  board.setAttribute("aria-label", labels.join(", "));
  const result = ["White wins", "Black wins"][g.winner] || "Draw";
  el("caption").textContent =
    n +
    " / " +
    g.moves.length +
    " · " +
    (last || "Start") +
    " · " +
    (n === g.moves.length
      ? result + " (" + g.reason + ")"
      : (n % 2 ? "Black" : "White") + " to move");
  el("prev").disabled = !n;
  el("next").disabled = n === g.moves.length;
  if (n === g.moves.length) stop();
}
function select(i) {
  stop();
  games.selectedIndex = i;
  render(0);
}
function addGame(g, title) {
  games.add(new Option(title, records.length));
  records.push(g);
}
games.onchange = () => select(games.selectedIndex);
seek.oninput = () => {
  stop();
  render(+seek.value);
};
el("prev").onclick = () => {
  stop();
  render(+seek.value - 1);
};
el("next").onclick = () => {
  stop();
  render(+seek.value + 1);
};
el("play").onclick = () => {
  if (!records.length) return;
  if (timer) return stop();
  if (seek.value === seek.max) render(0);
  el("play").textContent = "Pause";
  timer = setInterval(() => render(+seek.value + 1), 650);
};
fetch("examples.json")
  .then((r) => r.json())
  .then((data) => {
    for (const g of data)
      addGame(
        g,
        "Fairy-Stockfish · " +
          (g.reason === "gate" ? "Gate race" : "Checkmate"),
      );
    select(0);
  })
  .catch(() => (el("caption").textContent = "Example games unavailable."));

const endpoint =
  document.querySelector('meta[name="model-submission-endpoint"]')?.content ||
  "https://sjoybqjjvhafnsobouzl.supabase.co/functions/v1/model-submissions";
const message = el("message"),
  upload = el("upload");
let config,
  savedName = "",
  closedForUploads = false,
  busy = false,
  refreshTimer;
async function api(action, body, file) {
  const query = new URLSearchParams({ action, exercise: "twin-gates" });
  if (file) query.set("id", body.id);
  const response = await fetch(endpoint + "?" + query, {
    credentials: "include",
    method: body ? "POST" : "GET",
    headers: file
      ? {
          "X-Model-File": file.name,
          "Content-Type": "application/octet-stream",
        }
      : body
        ? { "Content-Type": "application/json" }
        : {},
    body: file || JSON.stringify(body),
    signal: AbortSignal.timeout(file ? 140000 : 30000),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Arena unavailable");
  return data;
}
const nickname = el("nickname");
function displayName(value) {
  const name = (value || "").trim();
  return name.toLowerCase() === "anonymous" ? "" : name;
}
function canSubmit() {
  return Boolean(
    config &&
      !closedForUploads &&
      savedName &&
      nickname.value.trim() === savedName,
  );
}
function updateControls() {
  upload.querySelector("button").disabled = busy || !canSubmit();
  el("nameForm").querySelector("button").disabled =
    busy ||
    !config ||
    !displayName(nickname.value) ||
    nickname.value.trim() === savedName;
}
nickname.addEventListener("input", updateControls);
function draw(data) {
  config = data.arena ? data.config : null;
  if (!config)
    throw Error(
      "Arena pending deployment. You can train locally and watch the examples.",
    );
  const wasEditing = nickname.value !== savedName;
  savedName = displayName(data.name);
  if (!wasEditing || nickname.value.trim() === savedName)
    nickname.value = savedName;
  const attempts = el("attempts"),
    players = el("players"),
    matches = el("matches");
  attempts.replaceChildren();
  players.replaceChildren();
  matches.replaceChildren();
  const qualifying = Object.values(data.qualifiers || {}).includes("pending");
  for (const [i, s] of data.submissions.entries()) {
    const row = make("div", "");
    row.className = "model-attempt attempt";
    const identity = make("div", "");
    identity.className = "run-identity";
    const title = make("span", "Run " + (data.submissions.length - i));
    title.className = "run-title";
    const date = make("span", new Date(s.created_at).toLocaleString());
    date.className = "run-date";
    identity.append(title, date);
    const overview = make("div", "");
    overview.className = "run-overview";
    if (s.metrics) {
      const score = make("span", Math.round(s.metrics.elo) + " Elo");
      score.className = "run-score";
      overview.append(score);
    }
    const badge = make("span", s.error_category || s.status);
    badge.className = "run-status status-" + s.status;
    overview.append(badge);
    if (s.selected) {
      const published = make("span", "Published");
      published.className = "run-published";
      overview.append(published);
    }
    row.append(identity, overview);
    if (s.status === "completed") {
      const status = data.qualifiers?.[s.id];
      const challenge = data.incumbent && data.incumbent !== s.id;
      const label = {
        pending: "Qualifier in progress",
        failed: "Did not qualify",
        expired: "Qualifier interrupted",
      }[status];
      const button = make(
        "button",
        label ||
          (s.selected
            ? "Unpublish"
            : challenge
              ? "Challenge previous model"
              : "Publish"),
      );
      button.disabled = Boolean(
        status || ((!savedName || data.closed || qualifying) && !s.selected),
      );
      button.onclick = () =>
        run(() => api("publish", { id: s.selected ? null : s.id }));
      overview.append(button);
    }
    attempts.append(row);
  }
  if (!attempts.childElementCount) {
    const empty = make(
      "p",
      "Your runs will appear here after you upload a model.",
    );
    empty.className = "model-empty";
    attempts.append(empty);
  }
  for (const [i, p] of data.leaderboard.entries()) {
    const tr = document.createElement("tr"),
      m = p.metrics,
      count = m.wins + m.draws + m.losses;
    if (p.is_current) tr.className = "own";
    for (const v of [
      i + 1,
      p.name + (p.is_current ? " (you)" : ""),
      Math.round(p.score) + (count < 40 ? " *" : ""),
      count,
      [m.wins, m.draws, m.losses].join("–"),
    ])
      tr.append(make("td", v));
    players.append(tr);
  }
  if (!data.leaderboard.length) {
    const cell = make("td", "No published players yet.");
    cell.colSpan = 5;
    players.insertRow().append(cell);
  }
  if (!data.arena.length) matches.textContent = "No matches yet.";
  for (const g of data.arena) {
    const title =
      (g.round ? new Date(g.round).toLocaleString() + " · " : "") +
      (g.qualifier ? (g.passed ? "Qualified · " : "Did not qualify · ") : "") +
      g.white +
      " vs " +
      g.black +
      " · " +
      (["1–0", "0–1"][g.winner] || "½–½") +
      " · " +
      g.reason;
    const button = make("button", title);
    button.onclick = () => {
      let i = records.findIndex((x) => x.key === g.key);
      if (i < 0) {
        i = records.length;
        addGame(g, title);
      }
      select(i);
      el("viewer").scrollIntoView({ block: "center" });
    };
    matches.append(button);
  }
}
async function run(action) {
  if (busy) return;
  busy = true;
  clearTimeout(refreshTimer);
  const buttons = document.querySelectorAll(
    "#lab form button,#attempts button:enabled",
  );
  buttons.forEach((b) => (b.disabled = true));
  try {
    if (action) {
      message.textContent = "Saving…";
      await action();
    }
    const data = await api("dashboard");
    draw(data);
    closedForUploads = !!data.closed;
    message.textContent =
      (data.closed
        ? "Submissions closed. "
        : !savedName
          ? "Save a display name to submit your model. "
          : "") +
      (data.pending
        ? "Matches in progress. Standings refresh automatically."
        : "Private attempts · " + data.submissions.length);
  } catch (e) {
    message.textContent = "Arena unavailable or request failed. " + e.message;
  } finally {
    busy = false;
    buttons.forEach((b) => (b.disabled = !config));
    updateControls();
    refreshTimer = setTimeout(() => run(), config ? 15000 : 60000);
  }
}
el("nameForm").onsubmit = (e) => {
  e.preventDefault();
  const name = displayName(nickname.value);
  if (name && name !== savedName) run(() => api("name", { name }));
};
upload.onsubmit = (e) => {
  e.preventDefault();
  if (!canSubmit()) return;
  run(async () => {
    const files = [el("source").files[0], el("weights").files[0]];
    if (files[0].name !== "model.py" || files[1].name !== "weights.safetensors")
      throw Error("Check both filenames.");
    if (
      files[0].size > config.model_max_bytes ||
      files[1].size > config.weights_max_bytes
    )
      throw Error("File exceeds the upload limit.");
    const { id } = await api("create", {});
    try {
      for (const file of files) {
        message.textContent = "Uploading " + file.name;
        await api("upload", { id }, file);
      }
      await api("queue", { id });
    } catch (e) {
      await api("abort", { id }).catch(() => {});
      throw e;
    }
    upload.reset();
  });
};
run();
