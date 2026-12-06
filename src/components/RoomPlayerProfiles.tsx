import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { ArrowLeft, ChevronRight, Eye, Users, X } from "lucide-react";
import { ProfileLanyard } from "@/components/ProfileLanyard";
import { ProfileStats } from "@/components/ProfileStats";
import { Button } from "@/components/ui/button";
import { useProfileStats } from "@/hooks/useProfileStats";
import { cn } from "@/lib/utils";
import { useUserStore } from "@/store/useUserStore";
import type { Player } from "@/types/game";

type ProfilePlayer = Pick<Player, "socketId" | "userId" | "username" | "avatarUrl" | "isGuest">;
type ProfileView = { player: ProfilePlayer; fromList: boolean } | "list" | null;

const ProfileControls = createContext<{
  openPlayer: (player: ProfilePlayer, trigger: HTMLButtonElement) => void;
  openList: (trigger: HTMLButtonElement) => void;
} | null>(null);

const profileButtonClass = "group/profile cursor-pointer focus-visible:outline-2 focus-visible:outline-ring";

export function PlayerProfileAvatar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center rounded-lg", className)}>
      {children}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center rounded-[inherit] bg-black/55 text-white opacity-0 group-hover/profile:opacity-100 group-focus-visible/profile:opacity-100 motion-safe:transition-opacity motion-safe:duration-200">
        <Eye className="size-1/2 max-h-8 max-w-8 motion-safe:scale-75 motion-safe:group-hover/profile:scale-100 motion-safe:group-focus-visible/profile:scale-100 motion-safe:transition-transform motion-safe:duration-200" />
      </span>
    </span>
  );
}

export function PlayerProfileButton({ player, children, className }: { player: ProfilePlayer; children: ReactNode; className?: string }) {
  const controls = useContext(ProfileControls);
  if (!controls) return children;
  return (
    <button type="button" aria-haspopup="dialog" aria-label={`Ver perfil de ${player.username}`}
      className={cn(profileButtonClass, "rounded-lg", className)}
      onClick={(event) => controls.openPlayer(player, event.currentTarget)}>
      {children}
    </button>
  );
}

export function RoomPlayersButton() {
  const controls = useContext(ProfileControls);
  if (!controls) return null;
  return (
    <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0" aria-label="Ver jugadores"
      aria-haspopup="dialog" title="Jugadores" data-room-player-list
      onClick={(event) => controls.openList(event.currentTarget)}>
      <Users aria-hidden="true" />
    </Button>
  );
}

function PublicPlayerDetails({ player }: { player: ProfilePlayer }) {
  const accountId = player.isGuest ? null : player.userId;
  const ownProfile = useUserStore((state) => !!accountId && state.user?.id === accountId);
  const profile = useProfileStats(accountId, "public");
  const name = profile.stats?.name || profile.stats?.username || player.username;
  const username = profile.stats?.username ?? player.username;
  const loading = !!accountId && !profile.failed && !profile.stats;
  const detailsColumn = accountId && "md:col-start-1";

  return (
    <div className={cn("grid items-start gap-3", accountId && "md:grid-cols-[minmax(0,1fr)_minmax(14rem,37%)] md:grid-rows-[auto_1fr] md:gap-4")}>
      {loading && <p role="status" className="sr-only">Cargando estadísticas y credencial…</p>}
      <div className={cn("flex items-center gap-3 rounded-xl border border-accent/20 bg-accent/5 px-3 py-2.5", detailsColumn)}>
        <img src={player.avatarUrl || "/avatars/astronaut.webp"} alt="" className="size-10 shrink-0 rounded-lg bg-accent/10 object-contain" />
        <div className="min-w-0">
          <p className="break-words text-lg font-semibold leading-tight">{name}</p>
          {name !== username && <p className="break-words text-sm text-muted-foreground">@{username}</p>}
          <p className="text-sm text-muted-foreground">{accountId ? "Cuenta registrada" : "Invitado"}</p>
        </div>
      </div>
      {!accountId ? (
        <p className="text-sm text-muted-foreground">Las estadísticas y la credencial están disponibles para cuentas registradas.</p>
      ) : (
        <div className={cn("min-w-0", detailsColumn)}>
          <ProfileStats {...profile} />
        </div>
      )}
      {accountId && (
        <div className="profile-badge-panel min-w-0 rounded-2xl border border-accent/20 bg-accent/[0.045] px-2 pb-2 md:col-start-2 md:row-start-1 md:row-span-2 md:self-stretch" aria-busy={loading}>
          {profile.stats && profile.credential
            ? <ProfileLanyard showRankPreview={false} perspective={ownProfile ? "self" : "other"} username={name} avatarUrl={player.avatarUrl} rank={profile.credential.rank} stats={profile.stats} />
            : loading ? (
              <div aria-hidden="true" className="motion-safe:animate-pulse">
                <div className="profile-badge-scene flex flex-col items-center">
                  <div className="h-10 w-4 rounded-b bg-muted" />
                  <div className="mt-1 h-50 w-36 rounded-xl bg-muted/70" />
                </div>
                <div className="mx-auto mb-2 h-5 w-24 rounded bg-muted" />
                <div className="mx-auto mb-2 h-4 w-40 rounded bg-muted/70" />
              </div>
            ) : (
              <div className="profile-badge-scene grid place-items-center text-sm text-muted-foreground">Credencial no disponible</div>
            )}
        </div>
      )}
    </div>
  );
}

export function RoomPlayerProfiles({ players, children }: { players: Player[]; children: ReactNode }) {
  const [view, setView] = useState<ProfileView>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const selected = view && view !== "list" ? view.player : null;

  useEffect(() => {
    if (view) title.current?.focus();
  }, [view]);

  function openPlayer(player: ProfilePlayer, button: HTMLButtonElement) {
    trigger.current = button;
    setView({ player, fromList: false });
  }

  function openList(button: HTMLButtonElement) {
    trigger.current = button;
    setView("list");
  }

  return (
    <ProfileControls.Provider value={{ openPlayer, openList }}>
      {children}
      <Dialog.Root open={view !== null} onOpenChange={(open) => { if (!open) setView(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-sm" />
          <Dialog.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const button = trigger.current?.isConnected ? trigger.current : document.querySelector<HTMLButtonElement>("[data-room-player-list]");
              button?.focus();
            }}
            className={cn("fixed inset-x-3 top-1/2 z-[71] mx-auto max-h-[calc(100dvh-1.5rem)] -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-4 text-foreground shadow-xl sm:p-6", selected ? "max-w-4xl" : "max-w-[44rem]")}>
            <div className="mb-3 flex items-center gap-2">
              {view && view !== "list" && view.fromList && (
                <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Volver a jugadores" onClick={() => setView("list")}>
                  <ArrowLeft aria-hidden="true" />
                </Button>
              )}
              <Dialog.Title ref={title} tabIndex={-1} className="flex-1 text-2xl font-semibold outline-none">
                {selected ? "Perfil del jugador" : "Jugadores"}
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Cerrar perfiles"><X aria-hidden="true" /></Button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">Consulta los perfiles públicos en esta sala.</Dialog.Description>
            {selected && <PublicPlayerDetails key={selected.socketId} player={selected} />}
            {view === "list" && (
              <ul className="grid gap-2 sm:grid-cols-2">
                {players.map((player) => (
                  <li key={player.socketId}>
                    <button type="button" onClick={() => setView({ player, fromList: true })}
                      aria-label={`Ver perfil de ${player.username}`}
                      className={cn(profileButtonClass, "flex w-full items-center gap-3 rounded-xl border border-border bg-background p-3 text-left")}>
                      <PlayerProfileAvatar className="size-10">
                        <img src={player.avatarUrl || "/avatars/astronaut.webp"} alt="" className="size-full object-contain" />
                      </PlayerProfileAvatar>
                      <span className="min-w-0 flex-1 break-words font-medium">{player.username}</span>
                      {player.isGuest && <span className="text-xs text-muted-foreground">Invitado</span>}
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </ProfileControls.Provider>
  );
}
