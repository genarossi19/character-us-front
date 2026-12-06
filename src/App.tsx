import { useGameAudio } from "./hooks/useGameAudio";
import { useEffect, type ReactNode } from "react";
import { Navigate, Routes, Route, useLocation } from "react-router";
import LoginScreenV2 from "./pages/LoginScreenV2";
import SignupScreenV2 from "./pages/SignupScreenV2";
import HomePage from "./pages/HomePage";
import NotFound from "./pages/NotFound";
import { ThemeProvider } from "./components/theme-provider";
import NavBarLoggued from "./components/NavBarLoggued";
import RoomInactivityWarning from "./components/RoomInactivityWarning";

// V2 pages
import MenuV2 from "./pages/MenuV2";
import PublicRoomsV2 from "./pages/PublicRoomsV2";
import ProfileV2, { ProfileLoading } from "./pages/ProfileV2";
import CreateRoomPageV2 from "./pages/CreateRoomPageV2";
import WaitingRoomV2 from "./pages/WaitingRoomV2";
import QuickJoinScreenV2 from "./pages/QuickJoinScreenV2";
import GameScreenV2 from "./pages/GameScreenV2";
import { useSocketGameEvents } from "./hooks/useSocketGame";
import { useUserStore } from "./store/useUserStore";
import { useSocketRoomEvents } from "./hooks/useSocketRoomEvents";
import { useRoomRecovery } from "./hooks/useRoomRecovery";
import { useRoomSessionStore } from "./store/useRoomSessionStore";
import RoomRecoveryScreen from "./components/RoomRecoveryScreen";
import { onPrivateEmailVerificationRequired } from "./services/api/client";

function SessionBootstrap() {
  const restoreSession = useUserStore((state) => state.restoreSession);
  const renewGoogleSession = useUserStore((state) => state.renewGoogleSession);

  useEffect(() => onPrivateEmailVerificationRequired(() => {
    useUserStore.getState().logout("email-verification");
  }), []);

  useEffect(() => {
    void restoreSession();
    const renew = () => {
      if (!useUserStore.getState().isRestoringSession) void renewGoogleSession().catch(() => {});
    };
    const timer = window.setInterval(renew, 30_000);
    window.addEventListener("focus", renew);
    window.addEventListener("online", renew);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", renew);
      window.removeEventListener("online", renew);
    };
  }, [restoreSession, renewGoogleSession]);

  return null;
}

function AuthenticatedOnlyRoute({ children, pending }: { children: ReactNode; pending?: ReactNode }) {
  const isSessionReady = useUserStore((state) => state.isSessionReady);
  const isLoggedIn = useUserStore((state) => state.isLoggedIn);

  if (!isSessionReady) {
    return pending ?? (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <NavBarLoggued />
        <main className="flex flex-1 items-center justify-center page-gutter pt-16 md:pt-20">
          <p role="status" className="text-lg font-semibold text-muted-foreground">
            Validando tu sesión…
          </p>
        </main>
      </div>
    );
  }

  if (!isLoggedIn) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function App() {
  useGameAudio();
  useSocketGameEvents();
  useSocketRoomEvents();
  const retryRecovery = useRoomRecovery();
  const recoveryStatus = useRoomSessionStore((state) => state.status);
  const emailVerificationRequired = useUserStore((state) => state.emailVerificationRequired);
  const { pathname } = useLocation();

  useEffect(() => {
    if (emailVerificationRequired && pathname === "/login") {
      useUserStore.setState({ emailVerificationRequired: false });
    }
  }, [emailVerificationRequired, pathname]);

  return (
    <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
      <SessionBootstrap />
      {emailVerificationRequired && pathname !== "/login" ? <Navigate to="/login" replace /> :
      recoveryStatus !== "idle" ? <RoomRecoveryScreen onRetry={retryRecovery} /> : <>
      <RoomInactivityWarning />
      <Routes>
        {/* Auth & Landing */}
        <Route path="/signup" element={<SignupScreenV2 />} />
        <Route path="/login" element={<LoginScreenV2 />} />
        <Route index element={<HomePage />} />

        {/* Main flow (V2) */}
        <Route
          path="/menu"
          element={
            <AuthenticatedOnlyRoute>
              <MenuV2 />
            </AuthenticatedOnlyRoute>
          }
        />
        <Route
          path="/public-rooms"
          element={
            <AuthenticatedOnlyRoute>
              <PublicRoomsV2 />
            </AuthenticatedOnlyRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <AuthenticatedOnlyRoute pending={<ProfileLoading />}>
              <ProfileV2 />
            </AuthenticatedOnlyRoute>
          }
        />

        {/* Room flow (V2) */}
        <Route
          path="/create"
          element={
            <AuthenticatedOnlyRoute>
              <CreateRoomPageV2 />
            </AuthenticatedOnlyRoute>
          }
        />
        <Route path="/join/:roomId?" element={<QuickJoinScreenV2 />} />
        <Route path="/lobby" element={<WaitingRoomV2 />} />

        {/* Game (V2) */}
        <Route path="/game" element={<GameScreenV2 />} />

        {/* Catch-all */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </>}
    </ThemeProvider>
  );
}

export default App;
