import { AccessHeader } from "@/components/AccessHeader";
import { useRoomSessionStore } from "@/store/useRoomSessionStore";
import { Button } from "@/components/ui/button";

export default function RoomRecoveryScreen({ onRetry }: { onRetry: () => void }) {
  const { status, error } = useRoomSessionStore();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <AccessHeader />
      <main className="flex flex-1 items-center justify-center page-gutter pt-16 md:pt-20">
        <div className="max-w-md space-y-4 text-center" role="status">
          <h1 className="text-2xl font-semibold">Recuperando partida</h1>
          <p className="text-muted-foreground">
            {error || "Estamos restableciendo tu lugar en la sala. Los turnos siguen corriendo."}
          </p>
          <p className="text-sm text-muted-foreground">Puedes volver durante los 60 segundos posteriores a la desconexión.</p>
          <Button onClick={onRetry} disabled={status === "recovering"}>
            {status === "recovering" ? "Recuperando..." : "Reintentar conexión"}
          </Button>
        </div>
      </main>
    </div>
  );
}
