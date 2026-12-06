import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { z } from "zod";
import { FormActionButton } from "@/components/ui/form-actions";
import { Input } from "@/components/ui/input";
import { OtpInput } from "@/components/ui/otp-input";
import { forgotPasswordRequest, resetPasswordRequest, verifyResetOtpRequest } from "@/services/api/auth";
import { ApiError } from "@/services/api/client";
import { emailSchema, newPasswordFields, otpSchema, passwordHelp, passwordMismatch, passwordsMatch } from "@/services/auth/credentials";

const recoverySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("email"), email: emailSchema }),
  z.object({
    action: z.literal("otp"),
    email: emailSchema,
    otp: otpSchema,
  }),
  z.object({ action: z.literal("password"), ...newPasswordFields }).refine(passwordsMatch, passwordMismatch),
]);

type Step =
  | { name: "email" }
  | { name: "otp"; message: string }
  | { name: "password"; resetToken: string; expiresAt: number };

type Field = "email" | "otp" | "password" | "confirmPassword";
type FieldErrors = Record<string, string[] | undefined>;

export type RecoveryRetry = { email: string; until: number };

type Props = {
  initialEmail: string;
  retry: RecoveryRetry | null;
  onCodeRequested: (retry: RecoveryRetry) => void;
  onCancel: () => void;
  onRecovered: (email: string) => void;
};

const inputs = {
  email: { label: "Correo electrónico", autoComplete: "email" },
  otp: { label: "Código de recuperación" },
  password: { label: "Nueva contraseña", autoComplete: "new-password" },
  confirmPassword: { label: "Confirmar contraseña", autoComplete: "new-password" },
};
const steps = {
  email: { title: "Recuperar contraseña", submit: "Pedir código", fields: ["email"] },
  otp: { title: "Ingresa el código", submit: "Validar código", fields: ["otp"] },
  password: { title: "Crea una contraseña nueva", submit: "Guardar contraseña", fields: ["password", "confirmPassword"] },
} satisfies Record<Step["name"], { title: string; submit: string; fields: Field[] }>;

const backButtonClass = "min-h-11 rounded-sm px-1 text-sm font-semibold text-foreground underline decoration-accent underline-offset-4 hover:text-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
const expiredMessage = "La autorización ya no es válida. Solicita un nuevo código.";

export default function PasswordRecoveryForm({ initialEmail, retry, onCodeRequested, onCancel, onRecovered }: Props) {
  const [step, setStep] = useState<Step>({ name: "email" });
  const [values, setValues] = useState<Record<Field, string>>({ email: initialEmail, otp: "", password: "", confirmPassword: "" });
  const [visible, setVisible] = useState({ password: false, confirmPassword: false });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(Date.now);
  const requestRef = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const retryUntil = retry?.email === values.email.trim().toLowerCase() ? retry.until : 0;
  const retrySeconds = Math.max(0, Math.ceil((retryUntil - now) / 1000));
  const current = steps[step.name];

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step.name]);

  useEffect(() => {
    if (!retryUntil) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= retryUntil) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryUntil]);

  function restart(message: string) {
    setValues(({ email }) => ({ email, otp: "", password: "", confirmPassword: "" }));
    setVisible({ password: false, confirmPassword: false });
    setStep({ name: "email" });
    setErrorMessage(message);
  }

  async function submit(action: Step["name"]) {
    if (requestRef.current || (action === "email" && retryUntil > Date.now())) return;
    if (step.name === "password" && Date.now() >= step.expiresAt) {
      restart(expiredMessage);
      return;
    }

    const validation = recoverySchema.safeParse({ ...values, action });
    setErrorMessage(null);
    if (!validation.success) {
      setFieldErrors(z.flattenError(validation.error).fieldErrors);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    const { data } = validation;
    requestRef.current = controller;
    setFieldErrors({});
    setPending(true);
    try {
      if (data.action === "otp") {
        const { resetToken, expiresIn } = await verifyResetOtpRequest(data.email, data.otp, signal);
        if (signal.aborted) return;

        setValues((previous) => ({ ...previous, otp: "" }));
        setStep({ name: "password", resetToken, expiresAt: Date.now() + expiresIn * 1000 });
      } else if (data.action === "email") {
        const { message, retryAfterSeconds } = await forgotPasswordRequest(data.email, signal);
        if (signal.aborted) return;

        const receivedAt = Date.now();
        onCodeRequested({ email: data.email, until: receivedAt + retryAfterSeconds * 1000 });
        setNow(receivedAt);
        setValues((previous) => ({ ...previous, email: data.email, otp: "" }));
        setStep({ name: "otp", message });
      } else if (step.name === "password") {
        await resetPasswordRequest(step.resetToken, data, signal);
        if (!signal.aborted) onRecovered(values.email);
      }
    } catch (error) {
      if (signal.aborted) return;
      if (!(error instanceof ApiError)) {
        setErrorMessage("No pudimos continuar con la recuperación. Inténtalo nuevamente.");
        return;
      }

      const errors = error.fieldErrors ?? {};
      setFieldErrors(errors);
      if (error.status === 503) {
        setErrorMessage("La recuperación de contraseña no está disponible en este momento. Inténtalo más tarde.");
      } else if (error.code === "INVALID_RESET_TOKEN" || errors.resetToken?.[0]) {
        restart(errors.resetToken?.[0] ?? expiredMessage);
      } else if (error.code === "INVALID_OTP") {
        setFieldErrors({ ...errors, otp: errors.otp ?? [error.message] });
      } else if (step.name === "otp" && errors.email?.[0]) {
        setStep({ name: "email" });
      } else if (!current.fields.some((field) => errors[field]?.[0])) {
        setErrorMessage(error.status === 0 ? "No pudimos conectar con el servidor. Inténtalo nuevamente." : error.message);
      }
    } finally {
      requestRef.current = null;
      if (!signal.aborted) setPending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(step.name);
  }

  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="mb-4 text-3xl font-semibold outline-none sm:text-4xl">{current.title}</h1>
      {step.name === "otp" && (
        <p className="mb-4 text-sm text-muted-foreground" role="status">{step.message}</p>
      )}
      {errorMessage && (
        <p role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{errorMessage}</p>
      )}

      <form noValidate onSubmit={handleSubmit} aria-busy={pending} className="grid gap-4">
        {current.fields.map((field) => {
          const id = `recovery-${field}`;
          const error = fieldErrors[field]?.[0];
          const secret = field === "password" || field === "confirmPassword";
          const input = inputs[field];
          const helpId = field === "password" || field === "otp" ? `${id}-help` : undefined;
          const describedBy = [error && `${id}-error`, helpId].filter(Boolean).join(" ") || undefined;
          function updateField(value: string) {
            setValues((previous) => ({ ...previous, [field]: value }));
            setFieldErrors((previous) => ({ ...previous, [field]: undefined }));
            setErrorMessage(null);
          }
          return (
            <div key={field}>
              <label htmlFor={id} className="mb-1 block text-base font-medium text-muted-foreground">{input.label}</label>
              <div className="relative">
                {field === "otp" ? (
                  <OtpInput
                    id={id}
                    value={values.otp}
                    readOnly={pending}
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    onValueChange={updateField}
                  />
                ) : <Input
                  id={id}
                  name={field}
                  type={field === "email" ? "email" : secret && !visible[field] ? "password" : "text"}
                  autoComplete={inputs[field].autoComplete}
                  value={values[field]}
                  readOnly={pending}
                  aria-invalid={Boolean(error)}
                  aria-describedby={describedBy}
                  className={secret ? "pr-12" : undefined}
                  onChange={(event) => updateField(event.target.value)}
                />}
                {secret && (
                  <button
                    type="button"
                    aria-label={`${visible[field] ? "Ocultar" : "Mostrar"} ${input.label.toLowerCase()}`}
                    aria-pressed={visible[field]}
                    aria-controls={id}
                    onClick={() => setVisible((previous) => ({ ...previous, [field]: !previous[field] }))}
                    className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/10 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {visible[field] ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
                  </button>
                )}
              </div>
              {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-danger">{error}</p>}
              {helpId && (
                <p id={helpId} className="mt-1 text-xs text-muted-foreground">
                  {field === "otp" ? "El código vence a los 10 minutos o al agotar cinco intentos." : passwordHelp}
                </p>
              )}
            </div>
          );
        })}
        <FormActionButton tone="accent" type="submit" disabled={pending || (step.name === "email" && retrySeconds > 0)}>
          {pending ? "Espera un momento…" : current.submit}
        </FormActionButton>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-x-4">
        {step.name === "otp" && (
          <button type="button" className={backButtonClass} disabled={pending || retrySeconds > 0} onClick={() => { void submit("email"); }}>
            Reenviar código
          </button>
        )}
        <button type="button" className={backButtonClass} onClick={onCancel}>Volver a iniciar sesión</button>
      </div>
      {step.name !== "password" && retrySeconds > 0 && (
        <p className="text-xs text-muted-foreground">Podrás pedir otro código en {retrySeconds} s.</p>
      )}
    </>
  );
}
