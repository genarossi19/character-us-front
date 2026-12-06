import type { PlayerStats, useProfileStats } from "@/hooks/useProfileStats";
import { Button } from "@/components/ui/button";
import { Crosshair, Shield } from "lucide-react";

function winRate(wins: number, games: number) {
  return games > 0 ? Math.round((wins / games) * 100) : null;
}

function StatsSummary({ stats }: { stats: PlayerStats }) {
  const rate = winRate(stats.games_won, stats.games_played);
  const totals = [
    { label: "Partidas jugadas", value: stats.games_played },
    { label: "Victorias", value: stats.games_won },
    { label: "Tasa de victoria", value: rate === null ? "—" : `${rate}%` },
    { label: "Eliminaciones sufridas", value: stats.times_eliminated },
  ];

  const roles = [
    { label: "Impostor", wins: stats.impostor_wins, losses: stats.impostor_losses, icon: Crosshair, style: "bg-danger" },
    { label: "Inocente", wins: stats.innocent_wins, losses: stats.innocent_losses, icon: Shield, style: "bg-accent" },
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
        {totals.map(({ label, value }) => (
          <div key={label} className="flex min-w-0 flex-col items-start gap-1.5 bg-card p-3 sm:px-3.5">
            <dt className="order-last text-xs leading-tight text-muted-foreground">{label}</dt>
            <dd className="font-fredoka text-2xl font-semibold leading-none tabular-nums [overflow-wrap:anywhere] sm:text-3xl">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-sm font-semibold">Por rol</h3>
        <p className="text-xs text-muted-foreground">Derrotas totales <span className="font-medium tabular-nums text-foreground">{stats.games_played - stats.games_won}</span></p>
      </div>
      <div className="mt-1 divide-y divide-border">
        {roles.map(({ label, wins, losses, icon: Icon, style }) => {
          const played = Number(wins) + Number(losses);
          const rate = winRate(wins, played);
          return (
            <div key={label} className="grid min-w-0 gap-x-4 gap-y-1.5 py-2.5 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </h4>
                <p className="text-xs text-muted-foreground">{played} jugadas</p>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted sm:row-start-2" aria-hidden="true">
                <div className={`h-full rounded-full ${style}`} style={{ width: `${rate ?? 0}%` }} />
              </div>
              <p className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground sm:col-start-2 sm:row-start-1 sm:row-span-2 sm:justify-end sm:gap-x-4">
                <span><strong className="font-semibold tabular-nums text-foreground">{wins}</strong> ganadas</span>
                <span><strong className="font-semibold tabular-nums text-foreground">{losses}</strong> perdidas</span>
              </p>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function ProfileStats({ stats, failed, retry }: ReturnType<typeof useProfileStats>) {
  const loading = !failed && !stats;
  return (
    <section aria-labelledby="profile-stats" aria-busy={loading} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 id="profile-stats" className="mb-3 font-fredoka text-2xl font-medium">Estadísticas</h2>
      {failed ? (
        <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm">
          <p role="alert">No pudimos cargar la credencial y las estadísticas.</p>
          <Button type="button" variant="outline" className="mt-3" onClick={retry}>
            Reintentar
          </Button>
        </div>
      ) : stats ? (
        <StatsSummary stats={stats} />
      ) : (
        <div aria-hidden="true" className="motion-safe:animate-pulse">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
            {[0, 1, 2, 3].map((slot) => (
              <div key={slot} className="space-y-2 bg-card p-3 sm:px-3.5">
                <div className="h-7 w-8 rounded bg-muted" />
                <div className="h-7 w-full rounded bg-muted/70" />
              </div>
            ))}
          </div>
          <div className="mt-5 h-4 w-16 rounded bg-muted" />
          <div className="mt-1 divide-y divide-border">
            {[0, 1].map((row) => (
              <div key={row} className="space-y-2 py-2.5">
                <div className="h-4 w-3/5 rounded bg-muted" />
                <div className="h-1.5 w-2/5 rounded-full bg-muted/70" />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
