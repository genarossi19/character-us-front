import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormActionButton } from "@/components/ui/form-actions";
import { OtpInput } from "@/components/ui/otp-input";
import { resendEmailVerificationRequest, type EmailVerificationChallenge } from "@/services/api/auth";
import { ApiError } from "@/services/api/client";
import { otpSchema } from "@/services/auth/credentials";
import { useUserStore } from "@/store/useUserStore";

type Props = {
  challenge: EmailVerificationChallenge;
  instructions?: string;
  onVerified: () => void;
  onExit: (error?: ApiError) => void;
  backLabel: string;
};

const secondaryActionClass = "min-h-11 rounded-sm px-1 text-sm font-semibold text-foreground underline decoration-accent underline-offset-4 hover:text-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";

export default function EmailVerificationForm({ challenge, instructions, onVerified, onExit, backLabel }: Props) {
  const verifyEmail = useUserStore((state) => state.verifyEmail);
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState(instructions ?? challenge.message);
  const [error, setError] = useState<{ text: string; field?: "otp" } | null>(null);
  const [pending, setPending] = useState<"verify" | "resend" | null>(null);
  const [now, setNow] = useState(Date.now);
  const [retryUntil, setRetryUntil] = useState(() => now + challenge.retryAfterSeconds * 1000);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const secondsLeft = Math.max(0, Math.ceil((retryUntil - now) / 1000));
  const retryTime = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  useEffect(() => {
    headingRef.current?.focus();
    return () => requestRef.current?.abort();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= retryUntil) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryUntil]);

  function startCooldown(seconds: number) {
    const receivedAt = Date.now();
    setNow(receivedAt);
    setRetryUntil(receivedAt + seconds * 1000);
  }

  async function send(action: "verify" | "resend") {
    if (requestRef.current || (action === "resend" && Date.now() < retryUntil)) return;
    if (action === "verify") {
      const validation = otpSchema.safeParse(otp);
      if (!validation.success) {
        setError({ field: "otp", text: validation.error.issues[0].message });
        return;
      }
    }

    const controller = new AbortController();
    const { signal } = controller;
    requestRef.current = controller;
    setPending(action);
    setError(null);
    try {
      if (action === "verify") {
        await verifyEmail(challenge.verificationToken, otp, signal);
        if (!signal.aborted) onVerified();
      } else {
        const response = await resendEmailVerificationRequest(challenge.verificationToken, signal);
        if (signal.aborted) return;
        setOtp("");
        setMessage(`${response.message} Ingresa el código más reciente.`);
        startCooldown(response.retryAfterSeconds);
      }
    } catch (cause) {
      if (signal.aborted) return;
      if (cause instanceof ApiError && cause.status !== 0) {
        if (cause.code === "INVALID_VERIFICATION_TOKEN" || cause.fieldErrors?.verificationToken?.[0] ||
            (cause.status === 409 && cause.fieldErrors?.email?.[0])) {
          onExit(cause);
          return;
        }
        if (action === "resend" && cause.status === 429 && cause.retryAfterSeconds != null) {
          startCooldown(cause.retryAfterSeconds);
        }
        const otpError = cause.fieldErrors?.otp?.[0];
        setError(otpError || cause.code === "INVALID_OTP"
          ? { field: "otp", text: otpError ?? cause.message }
          : { text: cause.message });
      } else {
        setError({ text: "No pudimos verificar tu correo. Inténtalo nuevamente." });
      }
    } finally {
      requestRef.current = null;
      if (!signal.aborted) setPending(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send("verify");
  }

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="mb-4 text-3xl font-semibold outline-none sm:text-4xl">Verifica tu correo</h1>
      <p id="verification-message" role="status" className="mb-4 rounded-md border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-foreground">{message}</p>
      {error && !error.field && (
        <p role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error.text}</p>
      )}

      <form noValidate aria-busy={pending !== null} aria-describedby="verification-message" onSubmit={handleSubmit} className="grid gap-4">
        <div>
          <label htmlFor="verification-otp" className="mb-1 block text-base font-medium text-muted-foreground">Código de verificación</label>
          <OtpInput
            id="verification-otp"
            value={otp}
            readOnly={pending !== null}
            aria-invalid={error?.field === "otp"}
            aria-describedby={error?.field === "otp" ? "verification-otp-error verification-otp-help" : "verification-otp-help"}
            onValueChange={(value) => {
              setOtp(value);
              if (error?.field === "otp") setError(null);
            }}
          />
          {error?.field === "otp" && <p role="alert" id="verification-otp-error" className="mt-1 text-sm text-danger">{error.text}</p>}
          <p id="verification-otp-help" className="mt-1 text-xs text-muted-foreground">El código vence a los 10 minutos o al agotar cinco intentos.</p>
        </div>
        <FormActionButton type="submit" tone="accent" disabled={pending !== null}>
          {pending === "verify" ? "Verificando…" : "Verificar correo"}
        </FormActionButton>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-x-4">
        <button type="button" className={secondaryActionClass} disabled={pending !== null || secondsLeft > 0} aria-describedby={secondsLeft > 0 ? "verification-resend-timer" : undefined} onClick={() => { void send("resend"); }}>
          {pending === "resend" ? "Reenviando…" : "Reenviar correo"}
        </button>
        <button type="button" className={secondaryActionClass} onClick={() => onExit()}>{backLabel}</button>
      </div>
      {secondsLeft > 0 && <p id="verification-resend-timer" className="text-xs tabular-nums text-muted-foreground">Podrás reenviar el correo en {retryTime}.</p>}
    </>
  );
}
