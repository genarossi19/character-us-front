import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { create } from "zustand";
import * as jsxRuntime from "react/jsx-runtime";

// Exercise the real stores, listeners, emitters and component handlers without
// opening sockets or needing an authenticated backend/Supabase connection.
function loadSource(path, dependencies, globals = {}) {
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    Error,
    ...globals,
    require(name) {
      assert.ok(name in dependencies, `Missing dependency: ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}

function fixture(localId = "socket-guest") {
  const { useGameStore: game } = loadSource("src/store/useGameStore.ts", {
    zustand: { create },
  });
  const players = [
    { socketId: "socket-guest", userId: null, username: "Invitado", isAlive: true },
    { socketId: "socket-host", userId: "db-user", username: "Host", isAlive: true },
  ];
  const room = { id: "room-1", players };
  const roomState = { room, players, currentPlayer: players.find((p) => p.socketId === localId) };
  const roomStore = Object.assign((select) => select ? select(roomState) : roomState, {
    getState: () => roomState,
  });
  roomState.updatePlayer = (id, updates) => {
    roomState.players = roomState.players.map((player) => player.socketId === id ? { ...player, ...updates } : player);
    roomState.currentPlayer = roomState.players.find((player) => player.socketId === localId);
  };
  const callbacks = new Map();
  const requests = [];
  const socket = {
    on(event, callback) {
      assert.equal(callbacks.has(event), false, `Duplicate listener: ${event}`);
      callbacks.set(event, callback);
    },
    off(event, callback) {
      assert.equal(callbacks.get(event), callback, `Cleanup identity: ${event}`);
      callbacks.delete(event);
    },
    timeout(ms) {
      return {
        emit(event, payload, respond) {
          requests.push({ event, payload, respond, ms });
        },
      };
    },
  };
  const socketModule = { getSocket: () => socket };
  const delivery = loadSource("src/services/socket/eventDelivery.ts", {
    "./socket": socketModule,
    "@/store/useRoomSessionStore": { isRecoveringRoom: () => false },
  });
  const listeners = loadSource("src/services/socket/listeners/gameListeners.ts", {
    "../eventDelivery": delivery,
  });
  const emitters = loadSource("src/services/socket/emitters/game.ts", {
    "../socket": socketModule,
    "../eventDelivery": delivery,
  });
  let cleanup;
  const hooks = loadSource("src/hooks/useSocketGame.ts", {
    react: { useEffect: (setup) => { cleanup = setup(); }, useCallback: (fn) => fn },
    "@/store/useGameStore": { useGameStore: game },
    "@/store/useRoomStore": { useRoomStore: roomStore },
    "@/services/socket": { ...listeners, ...emitters, isSocketConnected: () => true },
  });
  return {
    game, hooks, requests, roomStore, callbacks,
    mount: () => hooks.useSocketGameEvents(),
    unmount: () => cleanup(),
    receive: (event, data) => callbacks.get(event)(data),
  };
}

test("clues publish immediately to guest and host, upsert by socket ID, then advance", () => {
  const clients = [fixture(), fixture("socket-host")];
  for (const client of clients) {
    client.mount();
    client.receive("phaseChanged", { phase: "word" });
    client.receive("turnChanged", { playerId: "socket-guest" });
    client.receive("wordHintRevealed", {
      playerId: "socket-guest", username: "Invitado", word: "Luna", skipped: false,
    });
    assert.equal(client.game.getState().wordHints[0].word, "Luna");
    assert.equal(client.game.getState().hasSubmittedWord, client === clients[0]);
    client.receive("wordHintRevealed", {
      playerId: "socket-guest", username: "Invitado", word: "Sol", skipped: false,
    });
    assert.equal(client.game.getState().wordHints.length, 1);
    assert.equal(client.game.getState().wordHints[0].word, "Sol");
    client.receive("turnChanged", { playerId: "socket-host" });
    assert.equal(client.game.getState().currentTurnPlayerId, "socket-host");
  }
});

test("skipped clue, last turn, debate preservation and new-round reset", () => {
  const client = fixture();
  client.mount();
  client.receive("phaseChanged", { phase: "word" });
  client.receive("turnChanged", { playerId: "socket-guest" });
  client.receive("wordHintRevealed", {
    playerId: "socket-guest", username: "Invitado", word: "Sin palabra", skipped: true,
  });
  assert.equal(client.game.getState().hasSubmittedWord, true);
  const hints = [...client.game.getState().wordHints, {
    playerId: "socket-host", username: "Host", word: "Espacio", skipped: false, revealed: true,
  }];
  client.receive("allWordsSubmitted", { hints });
  assert.equal(client.game.getState().wordHints.length, 2);
  assert.equal(client.game.getState().currentTurnPlayerId, null);
  client.receive("phaseChanged", { phase: "debate" });
  assert.equal(client.game.getState().wordHints.length, 2);
  client.receive("phaseChanged", { phase: "character" });
  assert.equal(client.game.getState().wordHints.length, 0);
  assert.equal(client.game.getState().hasSubmittedWord, false);
  client.receive("phaseChanged", { phase: "word" });
  client.receive("turnChanged", { playerId: "socket-host" });
  client.receive("phaseChanged", { phase: "voting" });
  assert.equal(client.game.getState().currentTurnPlayerId, null);
});

test("submit waits for ack, trims input, propagates rejection and times out at 5s", async () => {
  const client = fixture();
  client.game.getState().setPhase("word");
  client.game.getState().setCurrentTurnPlayer("socket-guest");
  const { submitWord } = client.hooks.useSocketGame();
  const accepted = submitWord(" Luna ");
  assert.equal(client.requests[0].payload.word, "Luna");
  assert.equal(client.requests[0].ms, 5000);
  assert.equal(client.game.getState().hasSubmittedWord, false);
  client.requests[0].respond(null, { success: true });
  await accepted;
  assert.equal(client.game.getState().hasSubmittedWord, true);
  client.game.getState().setHasSubmittedWord(false);
  const rejected = submitWord("Sol");
  client.requests[1].respond(null, { success: false, code: "INVALID_TURN", message: "No es tu turno" });
  await assert.rejects(rejected, (error) => error.code === "INVALID_TURN");
  assert.equal(client.game.getState().hasSubmittedWord, false);
  const timedOut = submitWord("Sol");
  client.requests[2].respond(new Error("timeout"));
  await assert.rejects(timedOut, /No se pudo confirmar/);
  await assert.rejects(submitWord(" "), /entre 1 y 20/);
  await assert.rejects(submitWord("x".repeat(21)), /entre 1 y 20/);
  assert.equal(client.requests.length, 3);
});

test("StrictMode setup/cleanup removes the exact callbacks before remounting", () => {
  const client = fixture();
  client.mount();
  const count = client.callbacks.size;
  assert.ok(count > 0);
  client.unmount();
  assert.equal(client.callbacks.size, 0);
  client.mount();
  assert.equal(client.callbacks.size, count);
  client.unmount();
});

function componentHarness(client) {
  const slots = [];
  let cursor;
  const state = (initial) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], (value) => { slots[index] = value; }];
  };
  const { default: ClueBoard } = loadSource("src/components/game/ClueBoard.tsx", {
    "react/jsx-runtime": jsxRuntime,
    "lucide-react": { Check: "svg", Clock3: "svg", MessageSquareText: "svg", PencilLine: "svg", UserRoundX: "svg" },
    "@/components/RoomPlayerProfiles": { PlayerProfileButton: ({ children }) => children, PlayerProfileAvatar: "span" },
    "@/store/useGameStore": { useGameStore: () => client.game.getState() },
    "@/store/useRoomStore": { useRoomStore: client.roomStore },
  });
  const { default: WordSubmission } = loadSource("src/components/game/WordSubmission.tsx", {
    "react/jsx-runtime": jsxRuntime,
    react: { useState: state, useRef: (value) => state({ current: value })[0], useCallback: (fn) => fn },
    "motion/react": { motion: { div: "div" } },
    "@/store/useGameStore": { useGameStore: () => client.game.getState() },
    "@/store/useRoomStore": { useRoomStore: client.roomStore },
    "@/hooks/useSocketGame": { useSocketGame: client.hooks.useSocketGame },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "lucide-react": { CheckCircle2: "svg", Clock3: "svg", Send: "svg" },
    "./ClueBoard": { default: ClueBoard },
  });
  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten);
    if (typeof node?.type === "function") return flatten(node.type(node.props));
    if (node?.props) return [node, ...flatten(node.props.children)];
    return node == null ? [] : [node];
  }
  return (props) => { cursor = 0; return flatten(WordSubmission(props)); };
}

test("UI retains rejected input, prevents duplicate sends and shows public clues during word", async () => {
  const client = fixture();
  client.mount();
  client.receive("phaseChanged", { phase: "word" });
  client.receive("turnChanged", { playerId: "socket-guest" });
  const render = componentHarness(client);
  let elements = render();
  elements.find((node) => node.type === "input").props.onChange({ target: { value: "Luna" } });
  elements = render();
  const send = elements.find((node) => node.type === "button").props.onClick;
  const pending = send();
  await send();
  assert.equal(client.requests.length, 1);
  assert.equal(render().find((node) => node.type === "input").props.disabled, true);
  client.requests[0].respond(null, { success: false, code: "INVALID_TURN", message: "No es tu turno" });
  await pending;
  elements = render();
  assert.equal(elements.find((node) => node.type === "input").props.value, "Luna");
  assert.equal(elements.find((node) => node.props?.role === "alert").props.children, "No es tu turno");
  const success = elements.find((node) => node.type === "button").props.onClick();
  client.requests[1].respond(null, { success: true });
  await success;
  client.receive("wordHintRevealed", {
    playerId: "socket-guest", username: "Invitado", word: "Luna", skipped: false,
  });
  client.receive("turnChanged", { playerId: "socket-host" });
  elements = render();
  assert.ok(elements.includes("Luna"));
  assert.ok(elements.includes("Turno de Host"));
  assert.ok(elements.includes("Tiene el turno"));
  assert.ok(!elements.includes("Escribiendo su pista…"));
  assert.ok(render({ isTurnPlayerTyping: true }).includes("Escribiendo su pista…"));
  assert.equal(elements.some((node) => node.type === "input"), false);
});

test("chat waits for confirmation, preserves server rejection and never emits outside debate/voting", async () => {
  const client = fixture();
  const { sendChatMessage } = client.hooks.useSocketGame();
  await assert.rejects(sendChatMessage("hola"), /debate y la votación/);
  assert.equal(client.requests.length, 0);
  client.game.getState().setPhase("debate");
  const accepted = sendChatMessage(" hola ");
  assert.equal(client.requests[0].payload.message, "hola");
  assert.equal(client.requests[0].ms, 5000);
  assert.equal(client.game.getState().chatMessages.length, 0, "no optimistic echo");
  client.requests[0].respond(null, { success: true });
  await accepted;
  client.game.getState().setPhase("voting");
  const rejected = sendChatMessage("otro");
  client.requests[1].respond(null, { success: false, code: "FLOOD_LIMIT", message: "Muy rápido" });
  await assert.rejects(rejected, (error) => error.code === "FLOOD_LIMIT");
  const timedOut = sendChatMessage("otro");
  client.requests[2].respond(new Error("timeout"));
  await assert.rejects(timedOut, /Revisá el chat/);
});

test("activity follows public server events without duplicating clues or revealing private assignments", () => {
  const client = fixture();
  client.mount();
  client.receive("characterAssigned", { character: null, isImpostor: true });
  assert.equal(client.game.getState().chatMessages.length, 0);
  client.receive("phaseChanged", { phase: "word" });
  client.receive("turnChanged", { playerId: "socket-guest", username: "Invitado" });
  const hint = { playerId: "socket-guest", username: "Invitado", word: "Luna", skipped: false };
  client.receive("wordHintRevealed", hint);
  client.receive("wordHintRevealed", hint);
  client.receive("allWordsSubmitted", { hints: [hint] });
  assert.equal(client.game.getState().chatMessages.filter((message) => message.message.includes("Luna")).length, 1);
  client.receive("phaseChanged", { phase: "debate" });
  assert.equal(client.game.getState().chatMessages.length, 1);
  const message = { id: "server-vote", type: "system", message: "Host ha votado", timestamp: 123 };
  client.receive("chatMessage", message);
  client.receive("chatMessage", message);
  assert.equal(client.game.getState().chatMessages.length, 1);
});

test("chat includes only submitted words and structured votes; hidden votes reveal neither player", () => {
  const client = fixture(); client.mount();
  client.receive("turnChanged", { playerId: "socket-guest" });
  client.receive("debateReadyUpdate", { readyPlayers: ["socket-host"], total: 2 });
  client.receive("wordHintRevealed", { playerId: "socket-host", username: "Host", word: "Sin palabra", skipped: true });
  assert.equal(client.game.getState().chatMessages.length, 0);
  client.receive("voteUpdate", { voterId: "socket-host", targetId: "socket-guest", votes: { "socket-host": "socket-guest" }, visible: false });
  client.receive("chatMessage", { id: "server-vote", type: "system", message: "Host ha votado a Invitado. Quedan 1 votantes" });
  const hidden = client.game.getState().chatMessages[0];
  assert.equal(hidden.message, "Ha votado");
  assert.equal(hidden.activity.actor, undefined);
  assert.equal(hidden.activity.target, undefined);
  client.receive("voteUpdate", { voterId: "socket-host", votes: { "socket-host": "socket-guest" }, visible: false });
  assert.equal(client.game.getState().chatMessages.length, 1, "duplicate event does not create another entry");
  client.receive("voteUpdate", { voterId: "socket-guest", targetId: "socket-host", votes: { "socket-guest": "socket-host" }, visible: true });
  const visible = client.game.getState().chatMessages[1];
  assert.equal(visible.activity.actor, "Invitado");
  assert.equal(visible.activity.target, "Host");
  client.receive("wordHintRevealed", { playerId: "socket-guest", username: "Invitado", word: "Luna", skipped: false });
  const word = client.game.getState().chatMessages[2];
  assert.equal(word.activity.actor, "Invitado");
  assert.equal(word.activity.word, "Luna");
  client.receive("playerEliminated", { player: client.roomStore.getState().players[0], wasImpostor: false });
  client.receive("gameEnded", { winner: "innocent", players: client.roomStore.getState().players, rounds: [] });
  assert.equal(client.game.getState().chatMessages.length, 3);
  client.receive("chatMessage", { id: "player-chat", type: "player", message: "Hola" });
  assert.equal(client.game.getState().chatMessages.length, 4);
});

test("final result keeps revealed impostor identities through the lobby reset and normalizes innocent", () => {
  const client = fixture();
  client.mount();
  const finalPlayers = [...client.roomStore.getState().players];
  client.receive("gameEnded", { winner: "innocent", players: finalPlayers, rounds: [], impostorIds: ["socket-host"] });
  client.roomStore.getState().players = [];
  assert.equal(client.game.getState().winner, "innocent");
  assert.equal(client.game.getState().phase, "finished");
  assert.equal(client.game.getState().finalResult.impostorIds[0], "socket-host");
  assert.equal(client.game.getState().finalResult.players.length, 2);
  client.game.getState().resetGame();
  assert.equal(client.game.getState().finalResult, null);
});

function chatHarness(client) {
  const slots = [];
  let cursor = 0;
  const useState = (initial) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], (value) => { slots[index] = typeof value === "function" ? value(slots[index]) : value; }];
  };
  const { default: Chat } = loadSource("src/components/game/DebateChat.tsx", {
    "./ServerDeadline": { default: "span" },
    "react/jsx-runtime": jsxRuntime,
    react: { useState, useRef: (value) => useState({ current: value })[0], useEffect: () => {} },
    "lucide-react": Object.fromEntries(["ArrowDown", "Ghost", "LockKeyhole", "MessageCircle", "Radio", "Send", "Activity"].map((name) => [name, "svg"])),
    "@/store/useGameStore": { useGameStore: () => client.game.getState() },
    "@/store/useRoomStore": { useRoomStore: client.roomStore },
    "@/hooks/useSocketGame": { useSocketGame: client.hooks.useSocketGame },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
  });
  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten);
    if (node?.props) return [node, ...flatten(node.props.children)];
    return node == null ? [] : [node];
  }
  return (props) => { cursor = 0; return flatten(Chat(props)); };
}

test("chat stacks one bubble with avatar per typer in the history and reports typing without draft text", () => {
  const client = fixture();
  client.game.getState().setPhase("debate");
  const changes = [];
  const render = chatHarness(client);
  const props = { typingPlayers: [
    { socketId: "ana", username: "Ana", avatarUrl: "/avatar1.webp", isAlive: true },
    { socketId: "luis", username: "Luis", avatarUrl: "/avatar2.webp", isAlive: true },
  ], onTypingChange: (active) => changes.push(active) };
  const elements = render(props);
  const history = elements.find((node) => node?.props?.role === "log");
  const rows = history.props.children.at(-1);
  assert.deepEqual(Array.from(rows, (row) => row.props.children[0].props.src), ["/avatar1.webp", "/avatar2.webp"]);
  assert.ok(elements.includes("Ana"));
  assert.ok(elements.includes("Luis"));
  assert.equal(elements.filter((node) => node === " está escribiendo…").length, 2);
  const input = elements.find((node) => node.type === "input");
  input.props.onChange({ target: { value: "pista" } });
  input.props.onChange({ target: { value: "" } });
  input.props.onBlur();
  assert.deepEqual(changes, [true, false, false]);
  assert.equal(client.requests.length, 0);
});

test("typing expires, ignores a previous turn and clears on disconnect", () => {
  const client = fixture();
  client.roomStore.getState().room.settings = { playMode: "online" };
  client.roomStore.getState().updatePlayer("socket-host", { isOnline: true });
  client.game.setState({ phase: "word", currentTurnPlayerId: "socket-host", turnIndex: 1 });
  const timeouts = new Map();
  const callbacks = new Map();
  const slots = [];
  let cursor = 0;
  let nextTimer = 0;
  let dispose;
  const useState = (initial) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], (update) => { slots[index] = typeof update === "function" ? update(slots[index]) : update; }];
  };
  const subscribe = (name, callback) => callbacks.set(name, callback);
  const unsubscribe = (name, callback) => {
    assert.equal(callbacks.get(name), callback);
    callbacks.delete(name);
  };
  const { useGameTyping } = loadSource("src/hooks/useGameTyping.ts", {
    react: {
      useState,
      useRef: (value) => useState({ current: value })[0],
      useEffect: (setup) => { dispose ??= setup(); },
    },
    "@/services/socket/eventDelivery": { onServerEvent: (name, callback) => {
      subscribe(name, callback);
      return () => unsubscribe(name, callback);
    } },
    "@/services/socket/socket": { getSocket: () => ({ on: subscribe, off: unsubscribe }) },
    "@/store/useGameStore": { useGameStore: () => client.game.getState() },
    "@/store/useRoomStore": { useRoomStore: client.roomStore },
    "@/store/useRoomSessionStore": { isRecoveringRoom: () => false },
  }, {
    setTimeout: (callback, delay) => { timeouts.set(++nextTimer, { callback, delay }); return nextTimer; },
    clearTimeout: (id) => timeouts.delete(id),
  });
  const render = () => { cursor = 0; return useGameTyping(); };
  const receive = (turnIndex) => callbacks.get("playerTyping")({
    roomId: "room-1", playerId: "socket-host", round: 1, phase: "word", turnIndex, active: true, ttlMs: 2500,
  });
  assert.equal(render().isWordTyping, false);
  receive(0);
  assert.equal(render().isWordTyping, false);
  receive(1);
  assert.equal(render().isWordTyping, true);
  const timer = [...timeouts.values()][0];
  assert.equal(timer.delay, 2500);
  timer.callback();
  assert.equal(render().isWordTyping, false);
  receive(1);
  callbacks.get("disconnect")();
  assert.equal(render().isWordTyping, false);
  assert.equal(timeouts.size, 0);
  dispose();
  assert.equal(callbacks.size, 0);
});

test("results to word preserves assignment and eliminated players beyond totalRounds", () => {
  for (const isImpostor of [false, true]) {
    const client = fixture();
    client.mount();
    const character = isImpostor ? null : { id: "secret", name: "Personaje" };
    client.receive("characterAssigned", { character, isImpostor, impostorIds: isImpostor ? ["socket-guest"] : [] });
    client.game.setState({ currentRound: 12, totalRounds: 5, hasSubmittedWord: true, hasVoted: true,
      votedFor: "socket-host", voterIds: ["socket-guest"], votes: { "socket-guest": "socket-host" },
      readyPlayerIds: ["socket-guest"], readyPlayersTotal: 2,
      wordHints: [{ playerId: "socket-guest", word: "vieja" }] });
    client.receive("playerEliminated", { player: client.roomStore.getState().players[1], wasImpostor: false });
    client.receive("phaseChanged", { phase: "results" });
    assert.equal(client.game.getState().phaseExpiresAt > Date.now(), true);
    client.receive("phaseChanged", { phase: "word" });
    const state = client.game.getState();
    assert.equal(state.character, character);
    assert.equal(state.isImpostor, isImpostor);
    assert.equal(client.roomStore.getState().players[1].isAlive, false);
    assert.equal(state.currentRound, 12, "only roomUpdated changes the round");
    assert.equal(state.wordHints.length, 0);
    assert.equal(state.hasSubmittedWord, false);
    assert.equal(state.hasVoted, false);
    assert.equal(state.votedFor, null);
    assert.equal(Object.keys(state.votes).length, 0);
    assert.equal(state.readyPlayerIds.length, 0);
    assert.equal(state.eliminatedPlayer, null);
    assert.equal(state.currentTurnPlayerId, null);
    client.receive("turnChanged", { playerId: "socket-guest", turnIndex: 0, total: 1 });
    assert.equal(client.game.getState().currentTurnPlayerId, "socket-guest");
    assert.equal(client.game.getState().turnExpiresAt > Date.now(), true);
  }
});

test("chat UI keeps rejected drafts, prevents duplicate submissions and waits for the server echo", async () => {
  const client = fixture();
  client.mount();
  client.game.getState().setPhase("debate");
  const render = chatHarness(client);
  render().find((node) => node.type === "input").props.onChange({ target: { value: "Sospecho del host" } });
  const submit = () => render().find((node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  const pending = submit();
  await submit();
  assert.equal(client.requests.length, 1);
  client.requests[0].respond(null, { success: false, code: "FLOOD_LIMIT", message: "Muy rápido" });
  await pending;
  assert.equal(render().find((node) => node.type === "input").props.value, "Sospecho del host");
  assert.equal(render().find((node) => node.props?.role === "alert").props.children, "Muy rápido");
  const accepted = submit();
  client.receive("chatMessage", { id: "echo", senderId: "socket-guest", senderName: "Invitado", message: "Sospecho del host", type: "player", timestamp: Date.now() });
  client.requests[1].respond(null, { success: true });
  await accepted;
  assert.equal(render().find((node) => node.type === "input").props.value, "");
  assert.equal(client.game.getState().chatMessages.length, 1);
  client.game.getState().setPhase("word");
  assert.equal(render().some((node) => node.type === "form"), false);
  assert.ok(render().includes("Sospecho del host"));
});

test("ghost messages stay hidden for living players and remain available to eliminated players after lobby reset", () => {
  const client = fixture();
  client.game.getState().setPhase("voting");
  client.game.getState().addChatMessage({ id: "ghost", senderId: "other", senderName: "Fantasma", message: "Mensaje privado", type: "ghost", timestamp: Date.now() });
  const render = chatHarness(client);
  assert.equal(render().includes("Mensaje privado"), false);
  client.roomStore.getState().updatePlayer("socket-guest", { isAlive: false });
  assert.ok(render().includes("Mensaje privado"));
  const finalPlayers = [...client.roomStore.getState().players];
  client.game.setState({ phase: "finished", finalResult: { winner: "impostor", players: finalPlayers, rounds: [], impostorIds: ["socket-host"] } });
  client.roomStore.getState().updatePlayer("socket-guest", { isAlive: true });
  assert.ok(render().includes("Mensaje privado"));
});

test("presential turn sends no word, waits for server and rejects chat/written clues", async () => {
  const f = fixture();
  f.roomStore.getState().room.settings = { playMode: "in_person" };
  f.game.setState({ phase: "word", currentTurnPlayerId: "socket-guest", turnIndex: 0 });
  const actions = f.hooks.useSocketGame();
  await assert.rejects(actions.submitWord("pista"), /voz alta/);
  await assert.rejects(actions.sendChatMessage("hola"), /desactivado/);
  assert.equal(f.requests.length, 0);
  const pending = actions.completeTurn();
  assert.equal(f.requests[0].event, "completeTurn");
  assert.deepEqual(JSON.parse(JSON.stringify(f.requests[0].payload)), { roomId: "room-1", round: 1, turnIndex: 0 });
  assert.equal(f.game.getState().currentTurnPlayerId, "socket-guest");
  f.requests[0].respond(null, { success: true }); await pending;
  assert.equal(f.game.getState().hasSubmittedWord, true);
  assert.equal(f.game.getState().currentTurnPlayerId, "socket-guest", "Only turnChanged advances");
  await assert.rejects(actions.completeTurn(), /No puedes/);
});

function oralTurnHarness(client) {
  const slots = [];
  let cursor = 0;
  const useState = (initial) => {
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], (value) => { slots[index] = value; }];
  };
  const { default: OralTurn } = loadSource("src/components/game/OralTurn.tsx", {
    "react/jsx-runtime": jsxRuntime,
    react: { useState, useRef: (value) => useState({ current: value })[0] },
    "lucide-react": { Check: "svg", LoaderCircle: "svg" },
    "@/components/RoomPlayerProfiles": { PlayerProfileButton: ({ children }) => children, PlayerProfileAvatar: "span" },
    "@/store/useGameStore": { useGameStore: () => client.game.getState() },
    "@/store/useRoomStore": { useRoomStore: client.roomStore },
    "@/hooks/useSocketGame": { useSocketGame: client.hooks.useSocketGame },
    "@/components/ui/form-actions": { FormActionButton: "button" },
  });
  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten);
    if (node?.props) return [node, ...flatten(node.props.children)];
    return node == null ? [] : [node];
  }
  return () => { cursor = 0; return flatten(OralTurn()); };
}

test("oral UI confirms before deadline, blocks double click, retains retry and follows server advance", async () => {
  const f = fixture(); f.mount();
  f.roomStore.getState().room.settings = { playMode: "in_person" };
  f.game.setState({ phase: "word", currentTurnPlayerId: "socket-guest", turnIndex: 0, turnExpiresAt: Date.now() + 45_000 });
  const render = oralTurnHarness(f);
  assert.ok(render().includes("Ya dije mi palabra"));
  const button = render().find((node) => node.type === "button");
  button.props.onClick(); button.props.onClick();
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].event, "completeTurn");
  assert.equal(render().find((node) => node.type === "button").props.disabled, true);
  assert.equal(f.game.getState().currentTurnPlayerId, "socket-guest");
  f.requests[0].respond(null, { success: false, code: "RETRY", message: "Intenta otra vez" });
  await new Promise(setImmediate);
  assert.equal(render().find((node) => node.props?.role === "alert").props.children, "Intenta otra vez");
  assert.equal(render().find((node) => node.type === "button").props.disabled, false);
  render().find((node) => node.type === "button").props.onClick();
  f.requests[1].respond(null, { success: true });
  await new Promise(setImmediate);
  assert.equal(render().some((node) => node.type === "button"), false);
  assert.equal(f.game.getState().currentTurnPlayerId, "socket-guest", "Ack alone does not advance");
  f.receive("turnCompleted", { playerId: "socket-guest", username: "Invitado", round: 1, turnIndex: 0, skipped: false });
  f.receive("turnChanged", { playerId: "socket-host", turnIndex: 1, total: 2 });
  assert.equal(f.game.getState().currentTurnPlayerId, "socket-host");
  assert.equal(render().some((node) => node.type === "button"), false);
  assert.ok(f.game.getState().turnExpiresAt > Date.now(), "Next turn gets a fresh deadline from the existing turn contract");
  f.unmount();
});

test("last oral confirmation enters debate immediately on the server phase event", () => {
  const f = fixture(); f.mount();
  f.roomStore.getState().room.settings = { playMode: "in_person" };
  f.game.setState({ phase: "word", currentTurnPlayerId: "socket-guest", turnIndex: 1, turnExpiresAt: Date.now() + 45_000 });
  f.receive("turnCompleted", { playerId: "socket-guest", username: "Invitado", round: 1, turnIndex: 1, skipped: false });
  assert.equal(f.game.getState().phase, "word");
  f.receive("phaseChanged", { phase: "debate" });
  assert.equal(f.game.getState().phase, "debate");
  assert.equal(f.game.getState().currentTurnPlayerId, null);
  assert.equal(f.game.getState().turnExpiresAt, null);
  f.unmount();
});

test("presential turn rejects wrong player, eliminated, wrong mode and permits retry after timeout", async () => {
  const f = fixture();
  const actions = f.hooks.useSocketGame();
  await assert.rejects(actions.completeTurn(), /no es presencial/);
  f.roomStore.getState().room.settings = { playMode: "in_person" };
  f.game.setState({ phase: "word", currentTurnPlayerId: "socket-host", turnIndex: 1 });
  await assert.rejects(actions.completeTurn(), /No puedes/);
  f.game.setState({ currentTurnPlayerId: "socket-guest" });
  f.roomStore.getState().updatePlayer("socket-guest", { isAlive: false });
  await assert.rejects(actions.completeTurn(), /No puedes/);
  f.roomStore.getState().updatePlayer("socket-guest", { isAlive: true });
  const pending = actions.completeTurn();
  assert.equal(f.requests[0].ms, 5000);
  f.requests[0].respond(new Error("timeout"));
  await assert.rejects(pending, (e) => e.code === "ACK_TIMEOUT");
  assert.equal(f.game.getState().hasSubmittedWord, false);
  const retry = actions.completeTurn();
  f.game.setState({ currentRound: 2, turnIndex: 1 });
  f.requests[1].respond(null, { success: true }); await retry;
  assert.equal(f.game.getState().hasSubmittedWord, false, "Late ack cannot complete next round");
});

test("presential public completion is deduplicated, ignores stale rounds and never consumes chat or word hints", () => {
  const f = fixture(); f.mount();
  f.roomStore.getState().room.settings = { playMode: "in_person" };
  f.game.setState({ phase: "word", currentTurnPlayerId: "socket-guest" });
  const data = { playerId: "socket-guest", username: "Invitado", round: 1, turnIndex: 0, skipped: false };
  f.receive("turnCompleted", data); f.receive("turnCompleted", data);
  f.receive("turnCompleted", { ...data, playerId: "other", round: 0 });
  assert.equal(f.game.getState().completedTurns.length, 1);
  assert.equal(f.game.getState().hasSubmittedWord, true);
  f.receive("chatMessage", { id: "private", type: "player", message: "No debe verse" });
  f.receive("wordHintRevealed", { playerId: "other", username: "Otro", word: "secreto", skipped: false });
  assert.equal(f.game.getState().chatMessages.length, 0);
  assert.equal(f.game.getState().wordHints.length, 0);
  f.receive("turnChanged", { playerId: "socket-host", turnIndex: 1, total: 2 });
  assert.equal(f.game.getState().currentTurnPlayerId, "socket-host");
  f.game.getState().setPhase("debate");
  assert.equal(f.game.getState().completedTurns.length, 1);
  f.game.getState().setPhase("word");
  assert.equal(f.game.getState().completedTurns.length, 0);
  f.unmount();
});
