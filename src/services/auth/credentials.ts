import { z } from "zod";

export const otpSchema = z.string().regex(/^[0-9]{6}$/, "El código debe tener 6 dígitos.");

export const emailSchema = z.string()
  .trim()
  .max(254, "El correo electrónico puede tener hasta 254 caracteres.")
  .email("Ingresa un correo electrónico válido.")
  .toLowerCase();

export const newPasswordFields = {
  password: z.string()
    .refine((value) => Array.from(value).length >= 8, "La contraseña debe tener al menos 8 caracteres.")
    .refine((value) => new TextEncoder().encode(value).length <= 72, "La contraseña puede ocupar hasta 72 bytes en UTF-8.")
    .refine((value) => {
      for (const character of value) {
        const code = character.codePointAt(0)!;
        if (code < 32 || code === 127 || (code >= 0xd800 && code <= 0xdfff)) return false;
      }
      return true;
    }, "La contraseña contiene caracteres no válidos."),
  confirmPassword: z.string(),
};

export function passwordsMatch({ password, confirmPassword }: { password: string; confirmPassword: string }) {
  return password === confirmPassword;
}

export const passwordMismatch = {
  error: "Las contraseñas no coinciden.",
  path: ["confirmPassword"],
};

export const passwordHelp = "Usa al menos 8 caracteres y hasta 72 bytes en UTF-8.";
