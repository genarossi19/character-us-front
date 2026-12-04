import { useGameStore } from "@/store/useGameStore";
import { useRoomStore } from "@/store/useRoomStore";

export default function ImpostorTeammates() {
  const { isImpostor, impostorIds } = useGameStore();
  const { room, currentPlayer, players } = useRoomStore();
  if (!isImpostor || !room?.settings.impostorsKnowEachOther || room.settings.mode === "anonymous") return null;
  const teammates = players.filter((player) => player.socketId !== currentPlayer?.socketId && impostorIds.includes(player.socketId));
  if (!teammates.length) return null;
  return (
    <div className="mt-1 min-w-0 max-w-full space-y-2">
      <p className="text-sm font-semibold text-impostor">
        {teammates.length === 1 ? "Tu compañero impostor" : "Tus compañeros impostores"}
      </p>
      <ul aria-label="Compañeros impostores" className="flex flex-wrap gap-2">
        {teammates.map((player) => (
          <li key={player.socketId} className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-impostor/30 bg-impostor/10 px-2 py-1 text-sm font-medium">
            <img src={player.avatarUrl} alt="" className="size-7 shrink-0 rounded-md object-cover" />
            <span className="min-w-0 break-words">{player.username}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
