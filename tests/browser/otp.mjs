import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer as createVite } from "vite";

test("registro y recuperación muestran un casillero por dígito y envían el OTP completo", { timeout: 60_000 }, async (t) => {
  const vite = await createVite({
    server: { host: "127.0.0.1", port: 5218, strictPort: false },
    define: { "import.meta.env.VITE_API_URL": JSON.stringify("/api") },
  });
  t.after(() => vite.close());
  await vite.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const base = vite.resolvedUrls.local[0];
  await page.route((url) => url.pathname.startsWith("/api/"), (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/signup") {
      if (route.request().method() === "GET") return route.fulfill({ status: 204 });
      return route.fulfill({ status: 202, json: {
        code: "EMAIL_VERIFICATION_REQUIRED",
        message: "Ingresa el código.",
        verificationToken: "a".repeat(64),
        retryAfterSeconds: 600,
      } });
    }
    if (path === "/api/auth/forgot-password") {
      return route.fulfill({ status: 202, json: { message: "Ingresa el código.", retryAfterSeconds: 60 } });
    }
    if (path === "/api/auth/verify-email" || path === "/api/auth/verify-reset-otp") {
      return route.fulfill({ status: 400, json: { code: "INVALID_OTP", message: "Código incorrecto." } });
    }
    return route.fulfill({ status: 401, json: {} });
  });

  async function enterCode(input) {
    const slots = input.locator("..").locator("span");
    const expectSlots = async (values) => {
      assert.equal(await slots.count(), 6);
      assert.deepEqual(await slots.allTextContents(), values);
    };
    await input.click();
    await input.pressSequentially("0a12");
    assert.equal(await input.inputValue(), "012");
    await expectSlots(["0", "1", "2", "", "", ""]);
    await input.press("Backspace");
    await expectSlots(["0", "1", "", "", "", ""]);

    await page.evaluate(() => navigator.clipboard.writeText("098-765"));
    await input.press("Control+v");
    await expectSlots(["0", "9", "8", "7", "6", "5"]);
    await input.press("Backspace");
    await input.press("Backspace");
    await expectSlots(["0", "9", "8", "7", "", ""]);
    await input.pressSequentially("65");
    assert.equal(await input.inputValue(), "098765");

    await page.evaluate(() => navigator.clipboard.writeText("sin código"));
    await page.getByRole("button", { name: "Pegar código" }).click();
    await page.getByText("Copia los seis dígitos del correo e inténtalo de nuevo.").waitFor();
    assert.equal(await input.inputValue(), "098765");
    await page.evaluate(() => navigator.clipboard.writeText("012 345"));
    await page.getByRole("button", { name: "Pegar código" }).click();
    await page.waitForFunction(() => document.querySelector('input[name="otp"]')?.value === "012345");
    await expectSlots(["0", "1", "2", "3", "4", "5"]);
  }

  await page.goto(base + "signup", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Usuario", { exact: true }).fill("JugadorOTP");
  await page.getByLabel("Correo electrónico").fill("jugador@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("ClaveDePrueba123");
  await page.getByLabel("Confirmar contraseña", { exact: true }).fill("ClaveDePrueba123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await enterCode(page.getByLabel("Código de verificación"));
  const verifySignup = page.waitForRequest("**/api/auth/verify-email");
  await page.getByRole("button", { name: "Verificar correo" }).click();
  assert.equal((await verifySignup).postDataJSON().otp, "012345");

  await page.goto(base + "login", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "¿Olvidaste tu contraseña?" }).click();
  await page.getByLabel("Correo electrónico").fill("jugador@example.test");
  await page.getByRole("button", { name: "Pedir código" }).click();
  await enterCode(page.getByLabel("Código de recuperación"));
  const verifyRecovery = page.waitForRequest("**/api/auth/verify-reset-otp");
  await page.getByRole("button", { name: "Validar código" }).click();
  assert.equal((await verifyRecovery).postDataJSON().otp, "012345");
});
