import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { chromium } from "playwright-core";

const front = process.env.QA_FRONT_ORIGIN || "https://characterus-front.onrender.com";
const api = process.env.QA_API_ORIGIN || "https://characterus-api.onrender.com";
const evidence = process.env.QA_EVIDENCE_DIR;

test("Render sirve y recarga el login, muestra Swagger y acepta una conexión Socket.IO", { timeout: 120_000 }, async (t) => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(60_000);

  for (const response of [await page.goto(new URL("/login", front).href), await page.reload()]) {
    assert.equal(response.status(), 200);
    assert.equal(new URL(response.url()).pathname, "/login");
  }
  await page.getByRole("heading", { name: "Iniciar sesión", exact: true }).waitFor();
  if (evidence) await page.screenshot({ path: join(evidence, "05-render-login.jpg"), animations: "disabled" });

  const socketUrl = new URL("/socket.io/?EIO=4&transport=websocket", api);
  socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
  await page.evaluate((url) => new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Socket.IO no confirmó la conexión en 15 segundos"));
    }, 15_000);
    socket.onerror = () => {
      clearTimeout(timeout);
      reject(new Error("Falló la conexión WebSocket con Render"));
    };
    socket.onmessage = ({ data }) => {
      if (data.startsWith("0")) socket.send("40");
      if (data.startsWith("40")) {
        clearTimeout(timeout);
        socket.close();
        resolve();
      }
    };
  }), socketUrl.href);

  const docs = await page.goto(new URL("/docs", api).href);
  assert.equal(docs.status(), 200);
  await page.locator(".swagger-ui .opblock").first().waitFor();
  if (evidence) await page.screenshot({ path: join(evidence, "05-render-swagger.jpg"), animations: "disabled" });
});
