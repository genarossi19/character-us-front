import { useEffect, useState } from "react";
import { authenticatedApi } from "@/services/api/client";

export interface PlayerStats {
  games_played: number;
  games_won: number;
  impostor_wins: number;
  impostor_losses: number;
  innocent_wins: number;
  innocent_losses: number;
  times_eliminated: number;
}

export type CredentialRank = "rookie" | "winner" | "veteran" | "impostor" | "innocent" | "legend";

export interface PlayerCredential {
  rank: CredentialRank;
  next: {
    rank: CredentialRank;
    metric: "games_played" | "games_won" | "impostor_wins" | "innocent_wins";
    current: number;
    goal: number;
  } | null;
}

interface ProfileResponse {
  user: PlayerStats & { id: string; username: string };
  credential: PlayerCredential;
}

export function useProfileStats(id: string | null) {
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    authenticatedApi.get<ProfileResponse>("/stats/me", { signal: controller.signal, timeout: 8_000 })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (data.user.id !== id || !data.credential) throw new Error("Credencial de perfil no disponible");
        setProfile(data);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, attempt]);

  function retry() {
    setFailed(false);
    setAttempt((current) => current + 1);
  }

  const current = profile?.user.id === id ? profile : null;
  return { stats: current?.user ?? null, credential: current?.credential ?? null, failed, retry };
}
