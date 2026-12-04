import { Gamepad2, Sparkles } from "lucide-react";

export function GameDataLoading({ title, description }: { title: string; description: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center page-gutter pt-20 md:h-dvh md:min-h-0 md:overflow-hidden md:pt-24">
      <section
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-accent/25 bg-card px-6 py-10 text-center shadow-xl animate-bounce-in motion-reduce:animate-none"
        role="status"
      >
        <div className="absolute inset-x-10 top-1/2 h-24 -translate-y-1/2 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative mx-auto mb-7 h-40 w-40" aria-hidden="true">
          <div className="absolute inset-0 rounded-full border-2 border-dashed border-accent/50 motion-reduce:animate-none animate-[spin_10s_linear_infinite]" />
          <div className="absolute inset-4 rounded-full border border-primary/30 motion-reduce:animate-none animate-[spin_7s_linear_infinite_reverse]" />
          <img
            src="/avatars/astronaut.webp"
            alt=""
            className="absolute left-1 top-12 h-12 w-12 rounded-full border-2 border-card object-cover shadow-md motion-reduce:animate-none animate-bounce"
          />
          <img
            src="/avatars/medico.webp"
            alt=""
            className="absolute right-0 top-5 h-14 w-14 rounded-full border-2 border-card object-cover shadow-md motion-reduce:animate-none animate-bounce [animation-delay:-0.5s]"
          />
          <img
            src="/avatars/soldado.webp"
            alt=""
            className="absolute bottom-0 left-14 h-12 w-12 rounded-full border-2 border-card object-cover shadow-md motion-reduce:animate-none animate-bounce [animation-delay:-1s]"
          />
          <div className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-secondary shadow-lg motion-reduce:animate-none animate-pulse">
            <Gamepad2 className="h-8 w-8 text-light" />
          </div>
        </div>
        <div className="relative space-y-2">
          <p className="flex items-center justify-center gap-2 text-xl font-bold text-foreground">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
            {title}
          </p>
          <p className="text-muted-foreground">
            {description}
          </p>
          <div className="flex justify-center gap-1 pt-2" aria-hidden="true">
            {[0, 1, 2].map((dot) => (
              <span
                key={dot}
                className="h-2.5 w-2.5 rounded-full bg-primary motion-reduce:animate-none animate-bounce"
                style={{ animationDelay: `${dot * 150}ms` }}
              />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
