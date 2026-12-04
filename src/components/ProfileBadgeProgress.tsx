import { Medal, Trophy } from "lucide-react";
import type { PlayerCredential } from "@/hooks/useProfileStats";
import { getBadgeDesign } from "./profile-badge-art";

const progressUnits = {
  games_played: ["partida jugada", "partidas jugadas"],
  games_won: ["victoria", "victorias"],
  impostor_wins: ["victoria como impostor", "victorias como impostor"],
  innocent_wins: ["victoria como inocente", "victorias como inocente"],
};

export function ProfileBadgeProgress({ next }: Pick<PlayerCredential, "next">) {
  const heading = "profile-badge-progress";
  const description = "profile-badge-progress-description";
  const remaining = next ? next.goal - next.current : 0;

  return (
    <section aria-labelledby={heading} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className={`grid size-10 shrink-0 place-items-center rounded-xl ${next ? "bg-accent/15" : "bg-warning/20"}`}>
          {next ? <Medal className="size-5" aria-hidden="true" /> : <Trophy className="size-5" aria-hidden="true" />}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Progreso de credencial</p>
          <h2 id={heading} className="font-fredoka text-xl font-medium">{next ? `Siguiente logro: ${getBadgeDesign(next.rank).title}` : "Nivel máximo alcanzado"}</h2>
        </div>
      </div>
      {next ? (
        <div className="mt-3 space-y-2">
          <div
            role="progressbar"
            aria-labelledby={heading}
            aria-describedby={description}
            aria-valuemin={0}
            aria-valuemax={next.goal}
            aria-valuenow={next.current}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${(next.current / next.goal) * 100}%` }} />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
            <p id={description} className="text-muted-foreground">
              {remaining === 1
                ? `Te falta 1 ${progressUnits[next.metric][0]}.`
                : `Te faltan ${remaining} ${progressUnits[next.metric][1]}.`}
            </p>
            <p aria-hidden="true" className="font-medium tabular-nums">{next.current} / {next.goal}</p>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Desbloqueaste la credencial Leyenda.</p>
      )}
    </section>
  );
}
