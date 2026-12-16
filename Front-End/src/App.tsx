import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation } from "react-router-dom";
// import { VoiceProvider } from "./contexts/VoiceConext";
// import { useSocketRejoin } from "./hooks/useSocketRejoin";
import HomePage from "./pages/HomePage";
import WaitingRoom from "./pages/WaitingRoom";
import RoleReveal from "./pages/RoleReveal";
import NightPhase from "./pages/NightPhase";
import Discussion from "./pages/Discussion";
import Vote from "./pages/Vote";
import Results from "./pages/Results";
import JoinPage from "./pages/JoinPage";
import ArtPreview from "./pages/ArtPreview";
import { connectSocket } from "./store/sockets";
import { useGameStore } from "./store/gameStore";
import GlobalPhaseRouter from "./components/GlobalPhaseRouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { useEffect } from "react";

function StatusOverlays() {
  const gameCode = useGameStore((s) => s.gameCode);
  const connectionStatus = useGameStore((s) => s.connectionStatus);
  const lastError = useGameStore((s) => s.lastError);
  const setLastError = useGameStore((s) => s.setLastError);

  useEffect(() => {
    if (!lastError) return;
    const t = setTimeout(() => setLastError(null), 4000);
    return () => clearTimeout(t);
  }, [lastError, setLastError]);

  return (
    <>
      {gameCode && connectionStatus !== "connected" && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 9998,
            background: "rgba(139, 30, 30, 0.94)",
            color: "#f5e6d3",
            textAlign: "center",
            padding: "8px 14px",
            fontSize: "0.85rem",
            letterSpacing: "0.06em",
          }}
        >
          {connectionStatus === "reconnecting" ? "RECONNECTING TO SERVER..." : "DISCONNECTED FROM SERVER"}
        </div>
      )}
      {lastError && (
        <div
          role="alert"
          onClick={() => setLastError(null)}
          style={{
            position: "fixed",
            top: gameCode && connectionStatus !== "connected" ? 42 : 14,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 9999,
            background: "rgba(26, 16, 16, 0.96)",
            border: "1px solid rgba(201, 168, 76, 0.6)",
            color: "#f5e6d3",
            padding: "10px 18px",
            borderRadius: "8px",
            fontSize: "0.9rem",
            cursor: "pointer",
            maxWidth: "90vw",
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
          }}
        >
          {lastError}
        </div>
      )}
    </>
  );
}

function GameLayout() {
  return <Outlet />;
}

function AppRoutes() {
  const { pathname } = useLocation();
  const isArtPreview = pathname === "/art-preview";
  useEffect(() => {
    if (!isArtPreview) connectSocket();
  }, [isArtPreview]);
  return (
    <>
      {!isArtPreview && <StatusOverlays />}
      {!isArtPreview && <GlobalPhaseRouter />}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/art-preview" element={<ArtPreview />} />
        <Route element={<GameLayout />}>
          <Route path="/waiting/:gameCode" element={<WaitingRoom />} />
          <Route path="/role-reveal/:gameCode" element={<RoleReveal />} />
          <Route path="/night/:gameCode" element={<NightPhase />} />
          <Route path="/discussion/:gameCode" element={<Discussion />} />
          <Route path="/vote/:gameCode" element={<Vote />} />
          <Route path="/results/:gameCode" element={<Results />} />
          <Route path="/join/:gameCode" element={<JoinPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      {/* <VoiceProvider> */}
      <ErrorBoundary><AppRoutes /></ErrorBoundary>
      {/* </VoiceProvider> */}
    </BrowserRouter>
  );
}

export default App;
