import { AccessHeader } from "@/components/AccessHeader";
import { ProfileAvatarPicker } from "@/components/ProfileAvatarPicker";
import { ProfileBadgeProgress } from "@/components/ProfileBadgeProgress";
import { ProfileLanyard } from "@/components/ProfileLanyard";
import { ProfileStats } from "@/components/ProfileStats";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProfileStats } from "@/hooks/useProfileStats";
import { getDisplayName } from "@/lib/displayName";
import { updateDisplayNameRequest } from "@/services/api/auth";
import { useUserStore, type User } from "@/store/useUserStore";
import { ArrowUpRight, LoaderCircle, LogOut, Mail, Pencil, Save, ShieldCheck } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import "./profile-identity.css";

export function ProfileLoading() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AccessHeader onBack={() => navigate(-1)} showAccount />
      <main className="page-container max-w-5xl space-y-4 pb-8 pt-22 md:pt-26" aria-busy="true">
        <h1 className="font-fredoka text-3xl font-semibold tracking-tight sm:text-4xl">Mi perfil</h1>
        <p role="status" className="sr-only">Cargando tu perfil y tus logros…</p>
        <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
          <div className="flex min-h-24 items-center gap-4 rounded-2xl border border-border bg-card p-4">
            <div className="size-15 rounded-2xl bg-muted" />
            <div className="space-y-2">
              <div className="h-5 w-36 rounded bg-muted" />
              <div className="h-3 w-24 rounded bg-muted" />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(15rem,30%)] md:gap-x-6">
            <div className="space-y-4">
              <div className="h-28 rounded-2xl border border-border bg-card" />
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-card p-4">
                {[0, 1, 2, 3].map(slot => <div key={slot} className="h-16 rounded-lg bg-muted/60" />)}
              </div>
            </div>
            <div className="mx-auto h-64 w-40 rounded-2xl bg-muted/70" />
          </div>
        </div>
      </main>
    </div>
  );
}

export default function ProfileV2() {
  const user = useUserStore((state) => state.user);
  return user ? <PlayerProfile key={user.id} user={user} /> : <ProfileLoading />;
}

function PlayerProfile({ user }: { user: User }) {
  const navigate = useNavigate();
  const setUser = useUserStore((state) => state.setUser);
  const logout = useUserStore((state) => state.logout);
  const profileStats = useProfileStats(user.isGuest ? null : user.id);
  const displayName = getDisplayName(user);
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState("");
  const pencil = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const nameTypography = "font-fredoka text-2xl font-semibold leading-tight tracking-tight md:text-3xl";
  const nameActionStyle = "size-10 shrink-0 hover:bg-accent/15 hover:text-foreground";

  function closeNameEditor() {
    setEditingName(false);
    requestAnimationFrame(() => pencil.current?.focus());
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 60 || saving.current) return;
    const { token } = useUserStore.getState();
    saving.current = true;
    setSavingName(true);
    setNameError("");
    try {
      const savedName = await updateDisplayNameRequest(trimmed);
      const current = useUserStore.getState();
      if (current.token === token && current.user?.id === user.id && !current.user.isGuest) {
        setUser({ ...current.user, name: savedName });
      }
      closeNameEditor();
    } catch (error) {
      setNameError(error instanceof Error ? error.message : "No pudimos guardar tu nombre.");
      nameInput.current?.focus();
    } finally {
      saving.current = false;
      setSavingName(false);
    }
  }

  if (!user.isGuest && !profileStats.stats && !profileStats.failed) return <ProfileLoading />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AccessHeader onBack={() => navigate(-1)} showAccount />
      <main className="page-container max-w-5xl space-y-4 pb-8 pt-22 md:pt-26">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-fredoka text-3xl font-semibold tracking-tight sm:text-4xl">Mi perfil</h1>
          <div className="ms-auto flex items-center gap-2">
            <Button type="button" variant="ghost" className="h-10 px-3 hover:bg-danger/10 hover:text-foreground" onClick={() => {
              logout();
              navigate("/", { replace: true });
            }}>
              <LogOut aria-hidden="true" /> Cerrar sesión
            </Button>
            {!user.isGuest && (
              <Button asChild variant="outline" className="h-10 bg-card hover:bg-accent/15 hover:text-foreground">
                <Link to="/menu">Ir al menú <ArrowUpRight aria-hidden="true" /></Link>
              </Button>
            )}
          </div>
        </div>

        <section aria-labelledby="profile-player" className="profile-identity grid min-w-0 gap-4 rounded-2xl border p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <ProfileAvatarPicker value={user.avatarUrl} onChange={(avatarUrl) => setUser({ ...user, avatarUrl })} />
            <div className="min-w-0 flex-1">
              {editingName ? (
                <>
                  <h2 id="profile-player" className="sr-only">{displayName}</h2>
                  <form onSubmit={saveName} onKeyDown={(event) => {
                    if (event.key === "Escape" && !savingName) closeNameEditor();
                  }} className="flex min-h-10 items-center gap-1">
                    <div className={`relative min-w-0 overflow-hidden ${nameTypography}`}>
                      <span aria-hidden="true" className="invisible block min-w-[2ch] whitespace-pre">{name}</span>
                      <Input ref={nameInput} autoFocus autoComplete="name" enterKeyHint="done" aria-label="Nombre visible" required maxLength={60} value={name}
                        readOnly={savingName} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "profile-name-error" : undefined}
                        onChange={(event) => setName(event.target.value)}
                        className={`absolute inset-0 h-full rounded-none border-0 bg-transparent p-0 text-foreground caret-accent shadow-none focus-visible:ring-0 dark:bg-transparent ${nameTypography}`} />
                    </div>
                    <Button type="submit" variant="ghost" size="icon" aria-label={savingName ? "Guardando nombre" : "Guardar"}
                      title="Guardar nombre" disabled={savingName || !name.trim()} className={nameActionStyle}>
                      {savingName ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
                    </Button>
                  </form>
                  {nameError && <p id="profile-name-error" role="alert" className="text-sm text-foreground">{nameError}</p>}
                  <button type="button" onClick={closeNameEditor} disabled={savingName}
                    className="cursor-pointer rounded-sm py-1 text-xs text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
                    Cancelar
                  </button>
                </>
              ) : (
                <div className="flex min-h-10 items-center gap-1">
                  <h2 id="profile-player" className={`min-w-0 [overflow-wrap:anywhere] ${nameTypography}`}>{displayName}</h2>
                  {!user.isGuest && (
                    <Button ref={pencil} type="button" variant="ghost" size="icon" aria-label="Editar nombre"
                      className={`text-muted-foreground ${nameActionStyle}`}
                      onClick={() => {
                        setName(displayName);
                        setNameError("");
                        setEditingName(true);
                      }}>
                      <Pencil aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
              {displayName !== user.username && <p className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">@{user.username}</p>}
            </div>
          </div>
          <div className="min-w-0 space-y-1.5 border-t border-accent/25 pt-3 sm:max-w-64 sm:border-s sm:border-t-0 sm:ps-4 sm:pt-0">
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="profile-identity-icon size-4 shrink-0" aria-hidden="true" />
              {user.isGuest ? "Invitado" : "Cuenta registrada"}
            </p>
            {user.email && (
              <p className="flex min-w-0 items-start gap-2 text-sm text-foreground [overflow-wrap:anywhere]">
                <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0">{user.email}</span>
              </p>
            )}
          </div>
        </section>

        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(15rem,30%)] md:gap-x-6">
          <div className="min-w-0 space-y-4">
            {profileStats.credential && <ProfileBadgeProgress next={profileStats.credential.next} />}
            {!user.isGuest && <ProfileStats {...profileStats} />}
          </div>
          <div className="min-w-0 md:col-start-2 md:row-start-1">
            {profileStats.stats && profileStats.credential && (
              <ProfileLanyard username={profileStats.stats.username} avatarUrl={user.avatarUrl} rank={profileStats.credential.rank} stats={profileStats.stats} />
            )}
            {user.isGuest && <ProfileLanyard username={user.username} avatarUrl={user.avatarUrl} rank="neutral" stats={null} />}
          </div>
        </div>

        <footer className="border-t border-border px-1 pt-3">
          <p className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">ID de jugador <span className="font-mono">{user.id}</span></p>
        </footer>
      </main>
    </div>
  );
}
