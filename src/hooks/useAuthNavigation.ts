import { useLayoutEffect } from "react";
import { useLocation, useNavigate } from "react-router";

type AuthPath = "/login" | "/signup";

export function useAuthNavigation() {
  const navigate = useNavigate();
  const { pathname, state } = useLocation();

  useLayoutEffect(() => {
    if (!state?.focusAuthHeading) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [pathname, state]);

  return (path: AuthPath) => {
    if (window.location.pathname !== path) navigate(path, { state: { focusAuthHeading: true } });
  };
}
