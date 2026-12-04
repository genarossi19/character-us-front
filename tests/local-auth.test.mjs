import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";

const { outputText } = ts.transpileModule(readFileSync("src/services/api/auth.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function loadAuth(publicApi) {
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require(name) {
      assert.equal(name, "./client");
      return { publicApi, ApiError, getApiError: (error) => error };
    },
  });
  return exports;
}

const payload = { username: "jugador", email: "jugador@example.com", password: "test-password", confirmPassword: "test-password" };

test("el registro no hace un POST si el backend anterior devuelve 404 en la comprobación", async () => {
  const auth = loadAuth({
    get: async (path) => {
      assert.equal(path, "/auth/signup");
      throw new ApiError(404, "Not Found");
    },
    post: () => assert.fail("El backend anterior guardaría el usuario directamente"),
  });
  await assert.rejects(auth.signupRequest(payload), { status: 503, message: /registro con verificación/ });
});

test("el frontend envía el registro después de comprobar el soporte de OTP", async () => {
  const calls = [];
  const challenge = { code: "EMAIL_VERIFICATION_REQUIRED", verificationToken: "challenge", retryAfterSeconds: 60 };
  const auth = loadAuth({
    get: async (path) => { calls.push(["GET", path]); return { status: 204 }; },
    post: async (path, data) => { calls.push(["POST", path, data]); return { data: challenge }; },
  });
  assert.equal(await auth.signupRequest(payload), challenge);
  assert.deepEqual(calls, [["GET", "/auth/signup"], ["POST", "/auth/signup", payload]]);
});

test("la ausencia de la ruta de recuperación se muestra como indisponibilidad", async () => {
  const auth = loadAuth({ post: async () => { throw new ApiError(404, "Not Found"); } });
  await assert.rejects(auth.forgotPasswordRequest(payload.email, new AbortController().signal), {
    status: 503, message: /recuperación de contraseña/,
  });
});
