import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { chromium, firefox, webkit } from "playwright-core";
import { createServer as createVite } from "vite";

const backend = new URL("../../../character-us-server/", import.meta.url);
const requireBackend = createRequire(new URL("package.json", backend));
const express = requireBackend("express");
const cors = requireBackend("cors");
const bcrypt = requireBackend("bcryptjs");
const { Server } = requireBackend("socket.io");

const host = {
  id: "22222222-2222-4222-8222-222222222222",
  username: "AnfitrionQA",
  email: "anfitrion@example.test",
};
const category = { id: "11111111-1111-4111-8111-111111111111", name: "Categoría QA" };
const character = { id: "33333333-3333-4333-8333-333333333333", name: "Atenea QA", category_id: category.id };
const password = "ClaveParaQA123";
const browserName = process.env.QA_BROWSER || process.env.BROWSER_CHANNEL || "msedge";
const compatibility = process.env.QA_COMPATIBILITY === "1";
const accessibility = process.env.QA_ACCESSIBILITY === "1";
const headed = process.env.QA_HEADED === "1";
const reportA11y = (t, name, details) => t.diagnostic(`QA_A11Y ${JSON.stringify({ name, ...details })}`);

async function allowAnnouncement(milliseconds = 300) {
  if (headed && accessibility) await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function capture(page, name) {
  if (process.env.QA_EVIDENCE_DIR && (!compatibility || name.startsWith("08-")) && (!accessibility || name.startsWith("09-"))) {
    await page.screenshot({ path: join(process.env.QA_EVIDENCE_DIR, name), animations: "disabled" });
  }
}

async function useCachedFont(context) {
  const directory = process.env.QA_FONT_CACHE_DIR;
  if ((!compatibility && !accessibility) || !directory) return;
  await context.route("https://fonts.googleapis.com/css2?**", (route) => route.fulfill({
    path: join(directory, "fredoka.css"), contentType: "text/css; charset=utf-8",
  }));
  await context.route("https://fonts.gstatic.com/s/fredoka/**", (route) => route.fulfill({
    path: join(directory, new URL(route.request().url()).pathname.split("/").at(-1)),
    contentType: "font/woff2", headers: { "access-control-allow-origin": "*" },
  }));
}

async function tabTo(page, target, label) {
  await target.waitFor();
  for (let steps = 0; steps <= 70; steps++) {
    if (await target.evaluate((element) => element === document.activeElement)) return steps;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab no alcanzó ${label}`);
}

async function useControl(page, target, label, key = "Enter", foreground = true) {
  if (!accessibility) return target.click();
  if (headed && foreground) await page.bringToFront();
  const tabs = await tabTo(page, target, label);
  if (foreground) await allowAnnouncement();
  await page.keyboard.press(key);
  return tabs;
}

async function enterText(page, target, value, label, foreground = true) {
  if (!accessibility) return target.fill(value);
  if (headed && foreground) await page.bringToFront();
  const tabs = await tabTo(page, target, label);
  if (foreground) await allowAnnouncement();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(value);
  return tabs;
}

async function mobileChatWithKeyboard(page, phase, t, sendIncoming) {
  const trigger = page.getByRole("button", { name: /^Abrir chat/ });
  const dialog = page.getByRole("dialog", { name: "Chat y actividad de la partida" });
  if (headed) await page.bringToFront();
  const tabs = await tabTo(page, trigger, "Abrir chat");
  const focusVisible = await trigger.evaluate((element) => element.matches(":focus-visible"));
  const scrollX = await page.evaluate(() => window.scrollX);
  await allowAnnouncement();
  await page.keyboard.press("Enter");
  await dialog.waitFor();
  await allowAnnouncement();
  const focusesInside = () => dialog.evaluate((element) => element.contains(document.activeElement));
  const initialFocusInside = await focusesInside();
  let stayedInside = true;
  const focusAfterKeys = [];
  for (const key of ["Tab", "Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    stayedInside &&= await focusesInside();
    focusAfterKeys.push(await page.evaluate(() => ({
      inDocument: document.hasFocus(), element: document.activeElement?.tagName,
      label: document.activeElement?.getAttribute("aria-label"),
    })));
  }
  const log = dialog.getByRole("log", { name: "Mensajes y acciones" });
  const logLive = await log.getAttribute("aria-live");
  let sent = false;
  let received = false;
  if (sendIncoming) {
    const input = dialog.getByRole("textbox", { name: "Mensaje para el chat" });
    await enterText(page, input, "Mensaje teclado QA", "Mensaje para el chat");
    await useControl(page, dialog.getByRole("button", { name: "Enviar mensaje", exact: true }), "Enviar mensaje", "Space");
    await log.getByText("Mensaje teclado QA", { exact: true }).waitFor();
    sent = true;
    await tabTo(page, input, "Mensaje para el chat");
    await sendIncoming();
    await log.getByText("Aviso lector QA", { exact: true }).waitFor();
    received = true;
    await allowAnnouncement(900);
  }
  await capture(page, `09-chat-${phase}-${page.viewportSize().width}.jpg`);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await allowAnnouncement();
  const focusReturned = await trigger.evaluate((element) => element === document.activeElement);
  reportA11y(t, "chat", { phase, width: page.viewportSize().width, tabs, focusVisible, scrollX, initialFocusInside, stayedInside, focusAfterKeys, focusReturned, logLive, sent, received });
}

async function measureChat(page, phase, t) {
  const mobileViewport = page.viewportSize();
  const dialog = page.locator("#game-chat");
  const viewports = [[320, 740], [360, 800], [390, 844], [768, 1024], [1280, 900]];
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    const desktop = width >= 1024;
    await dialog.waitFor({ state: desktop ? "visible" : "hidden" });
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      return document.fonts.ready.then(() => undefined);
    });
    const layout = await page.evaluate(() => {
      const trigger = document.querySelector('button[aria-controls="game-chat"]');
      const icon = trigger.querySelector("svg").getBoundingClientRect();
      const button = trigger.getBoundingClientRect();
      const edge = document.documentElement.clientWidth;
      const visibleWidth = Math.max(0, Math.min(edge, button.right) - Math.max(0, button.left));
      const x = Math.max(0, button.left) + visibleWidth / 2;
      const y = button.top + button.height / 2;
      const hit = visibleWidth > 0 && trigger.contains(document.elementFromPoint(x, y));
      return {
        edge, iconOverflowPx: Math.max(0, Math.round(icon.right - edge)),
        buttonOverflowPx: Math.max(0, Math.round(button.right - edge)),
        buttonVisiblePx: Math.round(visibleWidth),
        horizontalOverflowPx: document.documentElement.scrollWidth - edge,
        tapPoint: hit ? { x, y } : null,
      };
    });
    const captureEdge = browserName === "msedge" && [320, 768, 1280].includes(width) && phase === "pistas";
    if (width === 390 || captureEdge) await capture(page, `08-${browserName}-${phase}-${width}.jpg`);
    let opens = desktop;
    if (layout.tapPoint) {
      await page.touchscreen.tap(layout.tapPoint.x, layout.tapPoint.y);
      opens = await dialog.waitFor({ state: "visible", timeout: 1_200 }).then(() => true, () => false);
      if (opens) {
        await page.getByRole("button", { name: "Cerrar chat" }).click();
        await dialog.waitFor({ state: "hidden" });
      }
    }
    const { tapPoint, ...geometry } = layout;
    t.diagnostic(`QA_COMPAT ${JSON.stringify({ browser: browserName, phase, width, height, ...geometry, opens, access: desktop ? "sidebar" : "tap" })}`);
  }
  await page.setViewportSize(mobileViewport);
}

test("login rechazado y partida en línea con tres sesiones, reconexión, votación y retorno", { timeout: compatibility || accessibility ? 120_000 : 90_000 }, async (t) => {
  process.env.NODE_ENV = "test";
  process.env.ADMIN_EMAIL = "qa@example.test";
  process.env.ADMIN_HASH = "unused";
  process.env.JWT_SECRET = "local-browser-test-only";
  process.env.DB_CONNECTION_STRING = "postgres://test:test@127.0.0.1:1/test";

  const fromBackend = (relativePath) => import(new URL(relativePath, backend));
  const { registerSocketHandlers } = await fromBackend("src/sockets/index.ts");
  const { deleteRoom } = await fromBackend("src/sockets/services/room.service.ts");
  const { default: authRoutes } = await fromBackend("src/api/routes/auth.routes.ts");
  const { default: categoryRoutes } = await fromBackend("src/api/routes/category.routes.ts");
  const { default: User } = await fromBackend("src/db/models/User.ts");
  const { default: Category } = await fromBackend("src/db/models/Category.ts");
  const { default: Character } = await fromBackend("src/db/models/Character.ts");
  const { default: GameHistory } = await fromBackend("src/db/models/GameHistory.ts");
  const { default: GamePlayer } = await fromBackend("src/db/models/GamePlayer.ts");

  const account = User.build({ ...host, password_hash: await bcrypt.hash(password, 4), email_verified_at: new Date() });
  t.mock.method(User, "findOne", async () => account);
  t.mock.method(User, "findByPk", async (id) => id === host.id ? account : null);
  t.mock.method(Category, "findAll", async () => [category]);
  t.mock.method(Character, "findAll", async () => [character]);
  t.mock.method(GameHistory.sequelize, "transaction", async (run) => run({}));
  const saveHistory = t.mock.method(GameHistory, "create", async () => ({ get: () => "qa-history" }));
  const savePlayer = t.mock.method(GamePlayer, "create", async () => ({}));
  const incrementStats = t.mock.method(User, "increment", async () => []);

  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/category", categoryRoutes);
  const http = createServer(app);
  const io = new Server(http, { transports: ["websocket"] });
  registerSocketHandlers(io);
  await new Promise((resolve) => http.listen(0, "127.0.0.1", resolve));

  const socketUrl = `http://127.0.0.1:${http.address().port}`;
  const vite = await createVite({
    server: { host: "127.0.0.1", port: 5282, strictPort: false },
    cacheDir: compatibility ? `node_modules/.vite-qa-${browserName}` : "node_modules/.vite-qa-acceptance",
    define: {
      "import.meta.env.VITE_SOCKET_URL": JSON.stringify(socketUrl),
      "import.meta.env.VITE_API_URL": JSON.stringify(`${socketUrl}/api`),
      "import.meta.env.VITE_GOOGLE_CLIENT_ID": JSON.stringify(""),
    },
  });
  let browser;
  t.after(async () => {
    try {
      await browser?.close();
    } finally {
      await Promise.all([
        vite.close(),
        new Promise((resolve) => {
          io.close(resolve);
          http.closeAllConnections();
        }),
      ]);
    }
  });
  await vite.listen();
  const base = vite.resolvedUrls.local[0];
  const engines = { firefox, webkit };
  const executablePath = process.env.BROWSER_EXECUTABLE_PATH;
  const engine = engines[browserName] || chromium;
  const launchOptions = engines[browserName] ? {} : executablePath ? { executablePath } : { channel: browserName };
  browser = await engine.launch({ ...launchOptions, headless: !headed,
    ...(headed && accessibility && engine === chromium ? { args: ["--force-renderer-accessibility"] } : {}),
  });
  if (compatibility || accessibility) t.diagnostic(`QA_BROWSER ${JSON.stringify({ name: browserName, version: browser.version() })}`);

  const hostContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await useCachedFont(hostContext);
  await hostContext.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => { window.inviteLink = text; } },
    });
  });
  const hostPage = await hostContext.newPage();
  if (compatibility) hostPage.on("pageerror", (error) => t.diagnostic(`QA_PAGE_ERROR ${error.message}`));
  hostPage.setDefaultTimeout(compatibility ? 25_000 : 12_000);
  const navigation = { waitUntil: compatibility ? "commit" : "domcontentloaded" };
  await hostPage.goto(`${base}login`, navigation);
  await enterText(hostPage, hostPage.getByLabel("Correo electrónico"), host.email, "Correo electrónico");
  const passwordField = hostPage.getByLabel("Contraseña", { exact: true });
  const signIn = hostPage.getByRole("button", { name: "Iniciar sesión", exact: true });
  await enterText(hostPage, passwordField, "ContrasenaIncorrecta", "Contraseña");
  await useControl(hostPage, signIn, "Iniciar sesión");
  const loginError = hostPage.getByRole("alert").getByText("El correo o la contraseña no son correctos.");
  await loginError.waitFor();
  assert.equal(new URL(hostPage.url()).pathname, "/login");
  assert.equal(await hostPage.locator("#login-error").evaluate((element) => element === document.activeElement), true);
  if (accessibility) {
    reportA11y(t, "loginError", { focus: true, alert: await loginError.textContent() });
    await capture(hostPage, "09-login-alerta.jpg");
    await allowAnnouncement(900);
  }
  await capture(hostPage, "01-login-rechazado.png");
  await enterText(hostPage, passwordField, password, "Contraseña");
  await useControl(hostPage, signIn, "Iniciar sesión");
  await hostPage.waitForURL("**/menu");

  if (accessibility) {
    await useControl(hostPage, hostPage.getByRole("link", { name: "Crear", exact: true }), "Crear");
    await tabTo(hostPage, hostPage.getByRole("radio", { name: "Privada", exact: true }), "Privada");
    await hostPage.keyboard.down("ArrowLeft");
    try {
      await hostPage.getByRole("radio", { name: "Pública", exact: true, checked: true }).waitFor();
    } finally {
      await hostPage.keyboard.up("ArrowLeft");
    }
  } else await hostPage.goto(`${base}create?privacy=public`, navigation);
  await useControl(hostPage, hostPage.getByRole("button", { name: "Crear partida", exact: true }), "Crear partida");
  await hostPage.waitForURL("**/lobby");
  const session = (page) => page.evaluate(() => {
    const { roomId, playerId } = JSON.parse(sessionStorage.getItem("characterus.room-session"));
    return { roomId, playerId };
  });
  const hostSession = await session(hostPage);
  t.after(() => deleteRoom(hostSession.roomId));
  await useControl(hostPage, hostPage.getByRole("button", { name: "Copiar enlace" }), "Copiar enlace", "Space");
  await hostPage.waitForFunction(() => Boolean(window.inviteLink));
  const invite = new URL(await hostPage.evaluate(() => window.inviteLink), base);
  assert.equal(invite.pathname, `/join/${hostSession.roomId}`);

  async function guest(name, viewport) {
    const context = await browser.newContext({ viewport, hasTouch: compatibility });
    await useCachedFont(context);
    const page = await context.newPage();
    page.setDefaultTimeout(compatibility ? 25_000 : 12_000);
    await page.goto(new URL(invite.pathname, base).href, navigation);
    await enterText(page, page.getByLabel("Tu nombre"), name, "Tu nombre");
    await useControl(page, page.getByRole("button", { name: "Unirme a la sala" }), "Unirme a la sala");
    await page.waitForURL("**/lobby");
    return { page, name };
  }

  const players = [
    { page: hostPage, name: host.username },
    await guest("AnaQA", { width: 390, height: 844 }),
    await guest("LeoQA", compatibility ? { width: 768, height: 1024 } : { width: 1280, height: 900 }),
  ];
  const sessions = await Promise.all(players.map(({ page }) => session(page)));
  assert.equal(new Set(sessions.map(({ playerId }) => playerId)).size, 3);
  assert.ok(sessions.every(({ roomId }) => roomId === hostSession.roomId));

  const start = hostPage.getByRole("button", { name: "Iniciar partida" });
  for (const { page } of players.slice(0, 2)) {
    await useControl(page, page.getByRole("button", { name: "Estoy listo", exact: true }), "Estoy listo", "Space");
  }
  await hostPage.getByRole("log").getByText("AnaQA está listo.").waitFor();
  assert.equal(await start.isDisabled(), true);
  await capture(hostPage, "01-lobby-espera.jpg");
  await useControl(players[2].page, players[2].page.getByRole("button", { name: "Estoy listo", exact: true }), "Estoy listo", "Space");
  await hostPage.getByRole("log").getByText("LeoQA está listo.").waitFor();
  await useControl(hostPage, start, "Iniciar partida");
  if (accessibility) reportA11y(t, "lobby", { players: sessions.length, startBlockedUntilReady: true, keyboardStarted: true });

  const impostorScreen = (page) => page.getByRole("heading", { name: "Eres el impostor", exact: true });
  let impostor;
  for (const player of players) {
    await impostorScreen(player.page).or(player.page.getByRole("heading", { name: character.name })).first().waitFor();
    if (await impostorScreen(player.page).isVisible()) impostor = player;
  }
  assert.ok(impostor);

  const mobile = players[1].page;
  const word = (page) => page.getByLabel("Tu palabra para esta ronda");
  const firstTurn = await Promise.any(players.map(async (player) => {
    await word(player.page).waitFor();
    return player;
  }));
  const gameRoute = new URL(mobile.url()).pathname;
  await mobile.reload({ waitUntil: "domcontentloaded" });
  await mobile.waitForURL(`**${gameRoute}`);
  const turnTitle = firstTurn.page === mobile ? "Tu turno" : `Turno de ${firstTurn.name}`;
  await mobile.getByRole("heading", { name: turnTitle, exact: true }).waitFor();
  await word(firstTurn.page).waitFor();
  assert.deepEqual(await session(mobile), sessions[1]);
  const mobileChat = mobile.getByRole("button", { name: /^Abrir chat/ });
  const chatIcon = await mobileChat.locator("svg").boundingBox();
  assert.ok(chatIcon);
  t.diagnostic(`Viewport móvil: ${mobile.viewportSize().width} px; borde derecho del icono de chat: ${Math.round(chatIcon.x + chatIcon.width)} px.`);
  if (compatibility) {
    const loadedFont = await mobile.evaluate(async () => (await document.fonts.load("400 16px Fredoka", "CharacterUs")).some((font) => font.status === "loaded"));
    t.diagnostic(`QA_FONT ${JSON.stringify({ name: "Fredoka", loaded: loadedFont })}`);
    if (process.env.QA_FONT_CACHE_DIR) assert.equal(loadedFont, true);
    await measureChat(mobile, "pistas", t);
  } else await capture(mobile, "06-reconexion-movil.jpg");
  if (accessibility) {
    reportA11y(t, "recuperacion", { identityRestored: true, turnRestored: true, focus: await mobile.evaluate(() => document.activeElement?.tagName) });
    for (const [width, height] of [[320, 740], [390, 844]]) {
      await mobile.setViewportSize({ width, height });
      await mobileChatWithKeyboard(mobile, "pistas", t);
    }
  }

  for (const clue of ["cielo", "nube", "viento"]) {
    const { field: input, page } = await Promise.any(players.map(async ({ page }) => {
      const field = word(page);
      await field.waitFor();
      return { field, page };
    }));
    await enterText(page, input, clue, "Tu palabra para esta ronda");
    if (accessibility) await page.keyboard.press("Enter");
    else await input.press("Enter");
    await input.waitFor({ state: "hidden" });
  }
  if (compatibility) {
    await mobile.getByRole("button", { name: "Estoy listo para votar" }).waitFor();
    await measureChat(mobile, "debate", t);
  }
  if (accessibility) {
    await mobile.getByRole("button", { name: "Estoy listo para votar" }).waitFor();
    await mobileChatWithKeyboard(mobile, "debate", t, async () => {
      await enterText(hostPage, hostPage.getByRole("textbox", { name: "Mensaje para el chat" }), "Aviso lector QA", "Mensaje para el chat", false);
      await useControl(hostPage, hostPage.getByRole("button", { name: "Enviar mensaje" }), "Enviar mensaje", "Enter", false);
      if (headed) await mobile.bringToFront();
    });
  }
  if (accessibility) {
    for (const { page } of players) await useControl(page, page.getByRole("button", { name: "Estoy listo para votar" }), "Estoy listo para votar");
  } else {
    await Promise.all(players.map(({ page }) => page.getByRole("button", { name: "Estoy listo para votar" }).click()));
  }
  for (const player of players) {
    const target = player === impostor ? players.find((candidate) => candidate !== impostor) : impostor;
    await useControl(player.page, player.page.getByRole("button", { name: new RegExp(`^${target.name} `) }), "Seleccionar jugador");
    await useControl(player.page, player.page.getByRole("button", { name: `Confirmar voto por ${target.name}` }), "Confirmar voto");
  }
  for (const { page } of players) {
    await page.getByRole("heading", { name: "Ganan los inocentes", exact: true }).waitFor();
  }
  await capture(hostPage, "06-resultado.jpg");
  if (accessibility) {
    const result = players[2].page.getByRole("heading", { name: "Ganan los inocentes", exact: true });
    reportA11y(t, "resultado", { appearedFor: players.length, focus: await players[2].page.evaluate(() => document.activeElement?.tagName),
      heading: (await result.ariaSnapshot()).trim(), liveAncestor: await result.evaluate((element) => element.closest('[aria-live], [role="alert"], [role="status"]')?.getAttribute("aria-live") ?? null),
    });
    await capture(players[2].page, "09-resultado.jpg");
    await allowAnnouncement(1_000);
  }
  for (const { page } of players) {
    await useControl(page, page.getByRole("button", { name: "Volver a la sala" }), "Volver a la sala");
    await page.waitForURL("**/lobby");
    assert.equal((await session(page)).roomId, hostSession.roomId);
  }

  assert.equal(saveHistory.mock.callCount(), 1);
  assert.equal(saveHistory.mock.calls[0].arguments[0].winner, "innocent");
  assert.equal(savePlayer.mock.callCount(), 3);
  assert.equal(incrementStats.mock.callCount(), 1);
  assert.equal(incrementStats.mock.calls[0].arguments[0].games_played, 1);
  assert.deepEqual(incrementStats.mock.calls[0].arguments[1].where, { id: host.id });
});
