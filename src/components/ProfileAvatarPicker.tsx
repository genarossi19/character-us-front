import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import { AVATAR_OPTIONS } from "@/constants/avatars";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function ProfileAvatarPicker({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const currentAvatar = AVATAR_OPTIONS.find(({ url }) => url === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={currentAvatar ? `Cambiar avatar. Actual: ${currentAvatar.name}` : "Cambiar avatar"}
          title="Cambiar avatar"
          className="profile-identity-avatar group relative size-15 shrink-0 cursor-pointer rounded-2xl border p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:size-17"
        >
          <img src={value} alt="" className="size-full object-contain motion-safe:transition-transform motion-safe:group-hover:scale-105" />
          <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-md border border-border bg-card text-foreground shadow-sm">
            <Pencil className="size-3" aria-hidden="true" />
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={9}
        collisionPadding={12}
        aria-labelledby="profile-avatar-picker"
        className="z-[60] w-[min(18rem,var(--radix-popover-content-available-width))] rounded-xl bg-card text-foreground motion-reduce:animate-none"
      >
        <h3 id="profile-avatar-picker" className="mb-2 font-fredoka text-lg font-medium">Cambiar avatar</h3>
        <div className="grid grid-cols-4 gap-2">
          {AVATAR_OPTIONS.map(({ id, name, url }) => (
            <button
              key={id}
              type="button"
              aria-label={name}
              aria-pressed={value === url}
              onClick={() => {
                onChange(url);
                setOpen(false);
              }}
              className="relative grid aspect-square min-w-0 cursor-pointer place-items-center rounded-xl border border-border bg-muted/35 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-accent aria-pressed:bg-accent/15"
            >
              <img src={url} alt="" className="aspect-square w-[86%] object-contain" />
              {value === url && (
                <span className="absolute end-1 top-1 grid size-4 place-items-center rounded-full bg-accent text-slate-950">
                  <Check className="size-3" aria-hidden="true" />
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Se reserva al crear una sala.</p>
      </PopoverContent>
    </Popover>
  );
}
