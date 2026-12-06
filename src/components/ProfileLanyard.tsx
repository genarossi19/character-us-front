import type { CredentialRank, PlayerStats } from "@/hooks/useProfileStats";
import { RotateCw } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { lazy, Suspense, useEffect, useState, type ComponentType, type CSSProperties } from "react";
import type { LanyardProps } from "./vendor/react-bits/Lanyard";
import { badgeStrapTexture, badgeTexture, getBadgeDesign } from "./profile-badge-art";
import "./profile-lanyard.css";

const Lanyard = lazy<ComponentType<LanyardProps>>(
  () => import("./vendor/react-bits/Lanyard").catch(() => ({ default: UnavailableLanyard })),
);

function UnavailableLanyard({ onUnavailable }: { onUnavailable?: () => void }) {
  useEffect(() => { onUnavailable?.(); }, [onUnavailable]);
  return null;
}

function useBadgePortrait(avatarUrl: string) {
  const [portrait, setPortrait] = useState<{ url: string; data: string }>();

  useEffect(() => {
    if (!avatarUrl) return;
    const controller = new AbortController();
    const reader = new FileReader();
    reader.onload = () => {
      if (!controller.signal.aborted && typeof reader.result === "string") {
        setPortrait({ url: avatarUrl, data: reader.result });
      }
    };
    // SVG textures need embedded image data in both Canvas and the static preview.
    void fetch(avatarUrl, { signal: controller.signal })
      .then((response) => response.ok ? response.blob() : null)
      .then((image) => {
        if (image && /^image\/(webp|png|jpeg|gif|avif)$/.test(image.type) && !controller.signal.aborted) {
          reader.readAsDataURL(image);
        }
      })
      .catch(() => { /* The rank emblem is already visible if the portrait cannot load. */ });

    return () => {
      controller.abort();
      if (reader.readyState === FileReader.LOADING) reader.abort();
    };
  }, [avatarUrl]);

  return portrait?.url === avatarUrl ? portrait.data : undefined;
}

function BadgePreview({ frontImage, backImage, title }: { frontImage: string; backImage: string; title: string }) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className="badge-preview">
      <button
        type="button"
        aria-label="Dar vuelta la credencial"
        aria-pressed={flipped}
        onClick={() => setFlipped((value) => !value)}
      >
        <img src={flipped ? backImage : frontImage} alt={title} />
      </button>
    </div>
  );
}

type ProfileLanyardProps = { username: string; avatarUrl: string; showRankPreview?: boolean; perspective?: "self" | "other" } & (
  { rank: CredentialRank; stats: PlayerStats } | { rank: "neutral"; stats: null }
);

const previewRanks: CredentialRank[] = ["rookie", "winner", "veteran", "impostor", "innocent", "legend"];

export function ProfileLanyard({ username, avatarUrl, rank, stats, showRankPreview = true, perspective = "self" }: ProfileLanyardProps) {
  const reducedMotion = useReducedMotion();
  const [unavailable, setUnavailable] = useState(false);
  const [previewRank, setPreviewRank] = useState("");
  const canPreviewRank = import.meta.env.DEV && showRankPreview;
  const displayedRank = canPreviewRank ? previewRanks.find((option) => option === previewRank) ?? rank : rank;
  const design = getBadgeDesign(displayedRank);
  const detail = perspective === "other" ? design.publicDetail ?? design.detail : design.detail;
  const portrait = useBadgePortrait(avatarUrl);
  const frontImage = badgeTexture(design, username, { portrait });
  const backImage = badgeTexture(design, username, { stats });
  const strapImage = badgeStrapTexture(design);
  const preview = <BadgePreview frontImage={frontImage} backImage={backImage} title={design.title} />;

  return (
    <section aria-labelledby="profile-badge" className="min-w-0 text-center">
      <h2 id="profile-badge" className="sr-only">Credencial de jugador</h2>
      {canPreviewRank && (
        <div className="mx-auto mb-3 max-w-64 rounded-xl border border-dashed border-border bg-card p-3 text-left">
          <label htmlFor="profile-badge-preview" className="mb-1.5 block text-xs font-semibold text-muted-foreground">
            Vista previa de rango (desarrollo)
          </label>
          <select
            id="profile-badge-preview"
            value={previewRank}
            onChange={(event) => setPreviewRank(event.target.value)}
            className="min-h-10 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <option value="">Usar rango de la cuenta</option>
            {previewRanks.map((option) => <option key={option} value={option}>{getBadgeDesign(option).title}</option>)}
          </select>
        </div>
      )}
      <div className="profile-badge-scene" data-legend={design.level === 5 ? "true" : undefined} style={{ "--badge-strap": `url("${strapImage}")`, "--badge-ink": design.ink } as CSSProperties}>
        {reducedMotion || unavailable ? preview : (
          <Suspense fallback={preview}>
            <Lanyard
              frontImage={frontImage}
              backImage={backImage}
              cardColor={design.color}
              strapColor={design.ink}
              strapImage={strapImage}
              strapLength={0.14}
              strapWidth={design.strapWidth}
              size={0.73}
              cornerRadius={design.cornerRadius}
              metal={design.metal}
              finish={design.finish}
              foilStrength={design.foilStrength}
              foilCutoff={0.34}
              damping={0.67}
              breeze={0}
              intro={false}
              onUnavailable={() => setUnavailable(true)}
            />
          </Suspense>
        )}
      </div>
      <div className="mx-auto max-w-64 px-2 pb-2">
        <p className="font-fredoka text-lg font-medium text-foreground">{design.title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>
        <p className="mt-2 inline-flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <RotateCw className="size-3.5" aria-hidden="true" /> Toca la credencial para girarla
        </p>
      </div>
    </section>
  );
}
