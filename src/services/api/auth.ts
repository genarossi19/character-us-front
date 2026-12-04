import { ApiError, authenticatedApi, cookieAuthApi, getApiError, publicApi } from "./client";

export interface AuthUserResponse {
  id: string;
  username: string;
  name?: string | null;
  email: string;
  gamesPlayed: number;
  gamesWon: number;
  timesImpostor: number;
  timesEliminated: number;
  isGuest: false;
}

export interface AuthResponse {
  user: AuthUserResponse;
  token: string;
  tokenType: "Bearer";
  expiresIn: number;
}

interface CurrentUserResponse {
  user: AuthUserResponse;
}

export interface SignupPayload {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}

interface CodeDeliveryResponse {
  message: string;
  retryAfterSeconds: number;
}

export interface EmailVerificationChallenge extends CodeDeliveryResponse {
  code: "EMAIL_VERIFICATION_REQUIRED";
  verificationToken: string;
}

type AuthPath = "login" | "signup" | "google" | "verify-email" | "resend-email-verification"
  | "forgot-password" | "verify-reset-otp" | "reset-password";

async function requestAuth<TResponse>(
  path: AuthPath,
  body: Record<string, string> | SignupPayload,
  signal?: AbortSignal
): Promise<TResponse> {
  try {
    const client = path === "google" ? cookieAuthApi : publicApi;
    const response = await client.post<TResponse>(`/auth/${path}`, body, signal ? { signal } : undefined);
    return response.data;
  } catch (error) {
    throw getApiError(error);
  }
}

export async function loginRequest(email: string, password: string): Promise<AuthResponse | EmailVerificationChallenge> {
  try {
    return await requestAuth<AuthResponse>("login", { email, password });
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 403 &&
      error.code === "EMAIL_VERIFICATION_REQUIRED" &&
      typeof error.verificationToken === "string" &&
      error.verificationToken &&
      typeof error.retryAfterSeconds === "number" &&
      Number.isFinite(error.retryAfterSeconds)
    ) {
      return {
        code: error.code,
        message: error.message,
        verificationToken: error.verificationToken,
        retryAfterSeconds: error.retryAfterSeconds,
      };
    }
    throw error;
  }
}

export function googleLoginRequest(credential: string): Promise<AuthResponse> {
  return requestAuth<AuthResponse>("google", { credential });
}

export async function refreshGoogleSessionRequest(): Promise<AuthResponse> {
  try {
    const { data } = await cookieAuthApi.post<AuthResponse>("/auth/refresh", {}, { timeout: 8_000 });
    return data;
  } catch (error) {
    throw getApiError(error);
  }
}

export async function logoutGoogleSessionRequest(): Promise<void> {
  await cookieAuthApi.post("/auth/logout", {}, { timeout: 8_000 });
}

export async function signupRequest(payload: SignupPayload): Promise<EmailVerificationChallenge> {
  // Las versiones anteriores crean el usuario directamente al recibir el POST.
  const signupPath = "/auth/signup";
  const unavailable = () => new ApiError(503, "El registro con verificación por correo no está disponible en este servidor.");
  const check = await publicApi.get<void>(signupPath).catch((error: unknown) => {
    const cause = getApiError(error);
    throw cause.status === 404 ? unavailable() : cause;
  });
  if (check.status !== 204) throw unavailable();

  const challenge = await requestAuth<EmailVerificationChallenge>("signup", payload);
  if (
    challenge?.code !== "EMAIL_VERIFICATION_REQUIRED" ||
    typeof challenge.verificationToken !== "string" ||
    !challenge.verificationToken ||
    !Number.isFinite(challenge.retryAfterSeconds)
  ) {
    throw new ApiError(503, "El servidor no confirmó el envío del código. Si tu correo ya figura registrado, intenta iniciar sesión.");
  }
  return challenge;
}

export function verifyEmailRequest(verificationToken: string, otp: string, signal: AbortSignal) {
  return requestAuth<AuthResponse>("verify-email", { verificationToken, otp }, signal);
}

export function resendEmailVerificationRequest(verificationToken: string, signal: AbortSignal) {
  return requestAuth<CodeDeliveryResponse>("resend-email-verification", { verificationToken }, signal);
}

interface VerifyResetOtpResponse {
  resetToken: string;
  expiresIn: number;
}

export async function forgotPasswordRequest(email: string, signal: AbortSignal) {
  try {
    return await requestAuth<CodeDeliveryResponse>("forgot-password", { email }, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new ApiError(503, "La recuperación de contraseña no está disponible en este servidor.");
    }
    throw error;
  }
}

export function verifyResetOtpRequest(email: string, otp: string, signal: AbortSignal) {
  return requestAuth<VerifyResetOtpResponse>("verify-reset-otp", { email, otp }, signal);
}

export async function resetPasswordRequest(
  resetToken: string,
  { password, confirmPassword }: Pick<SignupPayload, "password" | "confirmPassword">,
  signal: AbortSignal
): Promise<void> {
  await requestAuth<void>("reset-password", { resetToken, password, confirmPassword }, signal);
}

export async function getCurrentUserRequest(): Promise<AuthUserResponse> {
  try {
    const response = await authenticatedApi.get<CurrentUserResponse>("/auth/me");
    return response.data.user;
  } catch (error) {
    throw getApiError(error);
  }
}

export async function updateDisplayNameRequest(name: string) {
  try {
    const { data } = await authenticatedApi.patch<{ name: string }>("/auth/me", { name });
    return data.name;
  } catch (error) {
    throw getApiError(error);
  }
}
