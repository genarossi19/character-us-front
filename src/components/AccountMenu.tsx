import { useNavigate } from "react-router";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "./ui/dropdown-menu";
import { User, LogOut } from "lucide-react";
import { useUserStore } from "@/store/useUserStore";
import { getDisplayName } from "@/lib/displayName";

const accountTriggerClass = "flex shrink-0 items-center gap-2 rounded-md px-3 py-2";

function AccountMenuSkeleton() {
  return (
    <div className={accountTriggerClass} role="status">
      <span className="sr-only">Cargando menú de cuenta…</span>
      <span aria-hidden="true" className="size-9 shrink-0 rounded-full bg-accent/20 motion-safe:animate-pulse sm:size-10" />
      <span aria-hidden="true" className="hidden h-4 w-28 rounded bg-accent/20 motion-safe:animate-pulse lg:block" />
    </div>
  );
}

export function AccountMenu() {
  const navigate = useNavigate();
  const { user, logout, isLoggedIn, isSessionReady } = useUserStore();
  const displayName = getDisplayName(user);

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  if (!isSessionReady) return <AccountMenuSkeleton />;
  if (!isLoggedIn || !user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Abrir menú de cuenta" className={accountTriggerClass + " cursor-pointer transition hover:bg-accent/20"}>
          <img
            src={user?.avatarUrl || "/avatars/astronaut.webp"}
            alt=""
            className="size-9 shrink-0 rounded-full border-2 border-accent shadow sm:size-10"
          />
          <span className="hidden w-28 truncate text-left text-lg font-semibold text-foreground lg:inline" title={displayName}>
            {displayName}
          </span>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-48 bg-card text-foreground border border-border shadow-md"
      >
        <DropdownMenuLabel className="text-foreground">
          Mi Cuenta
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={() => navigate("/profile")}
          className="group flex items-center gap-2 text-foreground hover:bg-accent hover:text-light transition-colors"
        >
          <User className="h-4 w-4 text-foreground group-hover:text-light" />
          Perfil
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={handleLogout}
          variant="destructive"
          className="group flex items-center gap-2 text-foreground hover:bg-accent hover:text-light transition-colors"
        >
          <LogOut className="h-4 w-4 text-foreground group-hover:text-light" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
