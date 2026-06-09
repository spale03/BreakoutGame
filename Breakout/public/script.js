//  FP UTIL: pipe – funkcionalna kompozicija
const pipe = (...fns) => (x) => fns.reduce((acc, fn) => fn(acc), x);

//  GENERISANJE JEDINSTVENOG ID-a
const uid = () => Math.random().toString(36).slice(2, 10);

//  ECS FABRIKE (komponente entiteta)
const createEntity = (comps = {}) => ({ id: uid(), ...comps });

const Position = (x, y) => ({ position: { x, y } });
const Velocity = (vx, vy) => ({ velocity: { x: vx, y: vy } });
const Paddle = (w, h) => ({ paddle: { width: w, height: h } });
const Ball = (r) => ({ ball: { radius: r } });
const Brick = (w, h) => ({ brick: { width: w, height: h, destroyed: false } });

//  UTIL FUNKCIJE ZA RAD SA ENTITETIMA
const withProps = (e, patch) => ({ ...e, ...patch });

const replaceEntityById = (entities, id, newE) =>
  entities.map((e) => (e.id === id ? newE : e));

//  KREIRANJE NIVOA — cigle
const W = 800,
  H = 600;

// generiše svih 50 cigli
const makeBricks = () => {
  const rows = 5,
    cols = 10,
    bw = 60,
    bh = 20,
    gapX = 10,
    gapY = 10,
    offX = 60,
    offY = 60;

  const bricks = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bricks.push(
        createEntity({
          ...Position(offX + c * (bw + gapX), offY + r * (bh + gapY)),
          ...Brick(bw, bh),
        })
      );
    }
  }
  return bricks;
};

//  INICIJALNI ENTITETI (paddle, lopta, cigle)
const makeInitialEntities = () => [
  createEntity({ ...Position(W / 2 - 50, H - 40), ...Paddle(100, 16) }),
  createEntity({ ...Position(W / 2, H / 2), ...Velocity(3, 3), ...Ball(10) }),
  ...makeBricks(),
];

//  INICIJALNI STATE igre
const initialState = () => ({
  entities: makeInitialEntities(),
  score: 0,
  lives: 3,
  isRunning: false,
  input: { mouseX: W / 2 },
  modal: {
    type: "welcome",
    title: "Dobrodošli!",
    text: "Pomeri paddle mišem i razbij sve cigle.",
  },
  dims: { w: W, h: H },
});

//  INPUT SYSTEM — pomeranje paddla
const inputSystem = (state) => {
  const paddle = state.entities.find((e) => e.paddle);
  if (!paddle) return state;

  const { width, height } = paddle.paddle;

  const x = Math.max(
    0,
    Math.min(state.dims.w - width, state.input.mouseX - width / 2)
  );

  const newPaddle = withProps(paddle, {
    position: { x, y: paddle.position.y },
    paddle: { width, height },
  });

  return {
    ...state,
    entities: replaceEntityById(state.entities, paddle.id, newPaddle),
  };
};

//  PHYSICS SYSTEM — kretanje lopte + odbijanje
const physicsSystem = (state) => {
  const ball = state.entities.find((e) => e.ball && e.velocity && e.position);
  if (!ball) return state;

  const nextPos = {
    x: ball.position.x + ball.velocity.x,
    y: ball.position.y + ball.velocity.y,
  };

  let nextVel = { ...ball.velocity };

  // udar u leve/desne zidove
  if (
    nextPos.x - ball.ball.radius <= 0 ||
    nextPos.x + ball.ball.radius >= state.dims.w
  ) {
    nextVel = { ...nextVel, x: -nextVel.x };
  }

  // udar u gornji zid
  if (nextPos.y - ball.ball.radius <= 0) {
    nextVel = { ...nextVel, y: -nextVel.y };
  }

  // paddle kolizija + progresivno ubrzanje
  const paddle = state.entities.find((e) => e.paddle);
  if (paddle) {
    const hit =
      nextPos.x >= paddle.position.x &&
      nextPos.x <= paddle.position.x + paddle.paddle.width &&
      nextPos.y + ball.ball.radius >= paddle.position.y &&
      nextPos.y - ball.ball.radius <=
        paddle.position.y + paddle.paddle.height;

    if (hit) {
      const rel =
        (nextPos.x - (paddle.position.x + paddle.paddle.width / 2)) /
        (paddle.paddle.width / 2);

      const currentSpeed = Math.hypot(ball.velocity.x, ball.velocity.y) || 4;
      const newSpeed = currentSpeed * 1.05;
      const angle = rel * (Math.PI / 3);

      nextVel = {
        x: newSpeed * Math.sin(angle),
        y: -newSpeed * Math.cos(angle),
      };

      nextPos.y = paddle.position.y - ball.ball.radius;
    }
  }

  const newBall = withProps(ball, { position: nextPos, velocity: nextVel });

  return {
    ...state,
    entities: replaceEntityById(state.entities, ball.id, newBall),
  };
};

//  BRICK COLLISION SYSTEM — detekcija i poeni
const brickCollisionSystem = (state) => {
  const ball = state.entities.find((e) => e.ball && e.velocity && e.position);
  if (!ball) return state;

  const nextX = ball.position.x + ball.velocity.x;
  const nextY = ball.position.y + ball.velocity.y;

  let scoreDelta = 0;
  let newVel = { ...ball.velocity };
  let brickHit = null;

  const transformed = state.entities.map((e) => {
    if (!(e.brick && !e.brick.destroyed)) return e;

    const hit =
      nextX + ball.ball.radius > e.position.x &&
      nextX - ball.ball.radius < e.position.x + e.brick.width &&
      nextY + ball.ball.radius > e.position.y &&
      nextY - ball.ball.radius < e.position.y + e.brick.height;

    if (!hit) return e;

    if (!brickHit) {
      brickHit = e;
      scoreDelta += 1;

      const overlapX =
        ball.position.x < e.position.x ||
        ball.position.x > e.position.x + e.brick.width;

      const overlapY =
        ball.position.y < e.position.y ||
        ball.position.y > e.position.y + e.brick.height;

      if (overlapX && !overlapY) newVel.x = -newVel.x;
      else newVel.y = -newVel.y;
    }

    return brickHit === e
      ? withProps(e, { brick: { ...e.brick, destroyed: true } })
      : e;
  });

  const newBall = withProps(ball, { velocity: newVel });

  return {
    ...state,
    entities: replaceEntityById(transformed, ball.id, newBall),
    score: state.score + scoreDelta,
  };
};

//  LIFE SYSTEM — gubitak života i reset lopte
const lifeSystem = (state) => {
  const ball = state.entities.find((e) => e.ball && e.position);
  if (!ball) return state;

  // lopta pala ispod ekrana
  if (ball.position.y - ball.ball.radius > state.dims.h) {
    const respBall = withProps(ball, {
      position: { x: state.dims.w / 2, y: state.dims.h / 2 },
      velocity: { x: 3, y: 3 },
    });

    const ents = replaceEntityById(state.entities, ball.id, respBall);
    const newLives = state.lives - 1;

    const loseModal =
      newLives <= 0
        ? { type: "lose", title: "Kraj igre", text: "Ponovo pokušaj!" }
        : state.modal;

    const running = newLives > 0 ? state.isRunning : false;

    return {
      ...state,
      entities: ents,
      lives: newLives,
      isRunning: running,
      modal: loseModal,
    };
  }

  return state;
};

//  WIN SYSTEM — pobeda kada nema cigli
const winSystem = (state) => {
  const remaining = state.entities.filter(
    (e) => e.brick && !e.brick.destroyed
  ).length;

  if (remaining === 0 && state.isRunning) {
    return {
      ...state,
      isRunning: false,
      modal: {
        type: "win",
        title: "Pobeda!",
        text: "Bravo! Sve cigle su razbijene.",
      },
    };
  }

  return state;
};

//  PIPE svih sistema
const systems = pipe(
  inputSystem,
  physicsSystem,
  brickCollisionSystem,
  lifeSystem,
  winSystem
);

//  LEADERBOARD (Mongo API)

let currentPlayer = "Anon";
let scoreSubmitted = false;

const saveScore = async (playerName, score, result) => {
  try {
    await fetch("/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName, score, result }),
    });
  } catch (e) {
    console.error("Save score error:", e);
  }
};

const loadLeaderboard = async () => {
  try {
    const res = await fetch("/api/scores?limit=10");
    const data = await res.json();

    const list = document.getElementById("leaderboardList");
    if (!list) return;

    list.innerHTML = "";
    data.forEach((row) => {
      const li = document.createElement("li");
      li.textContent = `${row.playerName} — ${row.score} (${row.result})`;
      list.appendChild(li);
    });
  } catch (e) {
    console.error("Leaderboard error:", e);
  }
};

//  RENDER funkcija — crtanje entiteta i UI-a
const render = (ctx, state) => {
  const { w, h } = state.dims;

  ctx.clearRect(0, 0, w, h);

  state.entities.forEach((e) => {
    // Paddle
    if (e.paddle) {
      ctx.fillStyle = "#0ff";
      ctx.shadowColor = "#0ff";
      ctx.shadowBlur = 20;
      ctx.fillRect(e.position.x, e.position.y, e.paddle.width, e.paddle.height);
      ctx.shadowBlur = 0;
    }

    // Ball
    if (e.ball) {
      const gradient = ctx.createRadialGradient(
        e.position.x,
        e.position.y,
        e.ball.radius / 2,
        e.position.x,
        e.position.y,
        e.ball.radius
      );
      gradient.addColorStop(0, "#ff0080");
      gradient.addColorStop(1, "#ff0000");
      ctx.fillStyle = gradient;
      ctx.shadowColor = "#ff0080";
      ctx.shadowBlur = 20;

      ctx.beginPath();
      ctx.arc(e.position.x, e.position.y, e.ball.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
    }

    // Brick
    if (e.brick && !e.brick.destroyed) {
      const grad = ctx.createLinearGradient(
        e.position.x,
        e.position.y,
        e.position.x + e.brick.width,
        e.position.y + e.brick.height
      );
      grad.addColorStop(0, "#00ffff");
      grad.addColorStop(1, "#00ff00");
      ctx.fillStyle = grad;

      ctx.shadowColor = "#00ffff";
      ctx.shadowBlur = 15;

      ctx.fillRect(
        e.position.x,
        e.position.y,
        e.brick.width,
        e.brick.height
      );

      ctx.shadowBlur = 0;
    }
  });

  // UI badge-ovi
  document.getElementById("scoreBadge").textContent = `Poeni: ${state.score}`;
  document.getElementById("livesBadge").textContent = `Životi: ${state.lives}`;

  // Modal
  const overlay = document.getElementById("overlay");
  const title = document.getElementById("modalTitle");
  const text = document.getElementById("modalText");
  const primary = document.getElementById("primaryBtn");

  if (state.modal && !state.isRunning) {
    overlay.classList.add("show");
    title.textContent = state.modal.title || "Informacija";
    text.textContent = state.modal.text || "";
    primary.textContent =
      state.modal.type === "win"
        ? "Nova igra"
        : state.modal.type === "lose"
        ? "Pokušaj ponovo"
        : "Započni igru";

    // Učitaj leaderboard dok je modal otvoren (welcome/lose/win)
    loadLeaderboard();

    // Snimi score samo jednom kad je win/lose
    if (
      !scoreSubmitted &&
      (state.modal.type === "win" || state.modal.type === "lose")
    ) {
      scoreSubmitted = true;
      saveScore(currentPlayer, state.score, state.modal.type).then(
        loadLeaderboard
      );
    }
  } else {
    overlay.classList.remove("show");
  }
};

//  CANVAS + GAME LOOP
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d", { alpha: false });

let state = initialState();

// praćenje miša
document.addEventListener("mousemove", (ev) => {
  const rect = canvas.getBoundingClientRect();
  const mouseX = ev.clientX - rect.left;

  state = { ...state, input: { ...state.input, mouseX } };
});

// button za start / restart
const primaryBtn = document.getElementById("primaryBtn");
primaryBtn.addEventListener("click", () => {
  const input = document.getElementById("playerName");
  currentPlayer = input && input.value.trim() ? input.value.trim() : "Anon";

  scoreSubmitted = false; // reset za novu partiju

  state = {
    ...initialState(),
    entities: makeInitialEntities(),
    isRunning: true,
    modal: null,
  };
});

// secondaryBtn — dismiss modal / go back to welcome
const secondaryBtn = document.getElementById("secondaryBtn");
secondaryBtn.addEventListener("click", () => {
  state = {
    ...state,
    isRunning: false,
    modal: {
      type: "welcome",
      title: "Dobrodošli!",
      text: "Pomeri paddle mišem i razbij sve cigle.",
    },
  };
});

// glavni game loop
const loop = () => {
  if (state.isRunning) {
    state = systems(state);
  }
  render(ctx, state);
  window.requestAnimationFrame(loop);
};

loadLeaderboard();
loop();
