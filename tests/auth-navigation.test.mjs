import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

test("login and signup navigate directly and focus the new heading without snapshots", () => {
  const exports = {};
  const navigations = [];
  const focused = [];
  const scrolls = [];
  const location = { pathname: "/login", state: null };
  const window = { location, scrollTo: options => scrolls.push(options) };
  let effect;
  const document = {
    querySelector: () => ({ focus: () => focused.push(window.location.pathname) }),
    startViewTransition: () => assert.fail("Auth navigation should not capture snapshots"),
  };
  const dependencies = {
    react: { useLayoutEffect: callback => { effect = callback; } },
    "react-router": {
      useLocation: () => location,
      useNavigate: () => (path, options) => {
        navigations.push(path);
        Object.assign(location, { pathname: path, state: options.state });
      },
    },
  };
  const { outputText } = ts.transpileModule(readFileSync("src/hooks/useAuthNavigation.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, { exports, document, window, require: name => dependencies[name] });
  const navigate = exports.useAuthNavigation();
  effect();
  navigate("/signup");
  navigate("/signup");
  exports.useAuthNavigation();
  effect();
  navigate("/login");
  exports.useAuthNavigation();
  effect();
  assert.deepEqual(navigations, ["/signup", "/login"]);
  assert.deepEqual(focused, navigations);
  assert.equal(scrolls.length, 2);
});
