import { useEffect, useRef, useState } from "react";
import { loadGoogleIdentity, renderGoogleButton, supportsGoogleSignInOrigin } from "@/services/auth/googleIdentity";
import { Button } from "@/components/ui/button";

export default function GoogleSignInButton({ onCredential, disabled, mode = "login" }: { onCredential: (credential: string) => void; disabled: boolean; mode?: "login" | "register" }) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  const blocked = useRef(disabled);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
  const supportedOrigin = supportsGoogleSignInOrigin(window.location);
  useEffect(() => { callback.current = onCredential; blocked.current = disabled; }, [onCredential, disabled]);
  useEffect(() => {
    if (!clientId || !supportedOrigin) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    let buttonTimeout: number | undefined;
    const element = container.current;
    const onButtonLoad = (event: Event) => {
      if (!active || !(event.target instanceof HTMLIFrameElement)) return;
      window.clearTimeout(buttonTimeout);
      setReady(true);
    };
    loadGoogleIdentity().then((identity) => {
      if (!active || !element) return;
      element.addEventListener("load", onButtonLoad, true);
      buttonTimeout = window.setTimeout(() => {
        element.removeEventListener("load", onButtonLoad, true);
        setError("No se pudo cargar el botón de Google.");
      }, 15_000);
      cleanup = renderGoogleButton(identity, element, clientId, (credential) => {
        if (!blocked.current) callback.current(credential);
      }, mode === "register" ? "signup_with" : "continue_with");
    }).catch((error: unknown) => {
      if (active) setError(error instanceof Error ? error.message : "Google no está disponible.");
    });
    return () => {
      active = false;
      window.clearTimeout(buttonTimeout);
      element?.removeEventListener("load", onButtonLoad, true);
      cleanup?.();
    };
  }, [clientId, attempt, mode, supportedOrigin]);

  if (!clientId) return <p className="text-center text-sm text-muted-foreground">El acceso con Google aún no está disponible.</p>;
  if (!supportedOrigin) {
    return (
      <p className="text-center text-sm text-muted-foreground">
        Google requiere una dirección HTTPS o localhost. Puedes continuar con tu correo y contraseña.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <div className="relative h-10">
        <div ref={container} inert={disabled || !ready} aria-disabled={disabled || !ready}
          aria-label={mode === "register" ? "Registrarse con Google" : "Continuar con Google"}
          className={`flex h-full w-full justify-center ${!ready ? "invisible" : disabled ? "opacity-50" : ""}`} />
        {!ready && !error && (
          <div role="status" className="absolute inset-0 rounded-md border border-border bg-muted/60 motion-safe:animate-pulse">
            <span className="sr-only">Cargando Google…</span>
          </div>
        )}
      </div>
      {error && <div className="text-center"><p role="alert" className="text-sm text-danger">{error}</p><Button type="button" variant="ghost" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>Reintentar Google</Button></div>}
    </div>
  );
}
