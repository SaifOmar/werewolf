import { BrowserRouter, Routes, Route, Outlet, Navigate } from "react-router-dom";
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
import { connectSocket } from "./store/sockets";
import GlobalPhaseRouter from "./components/GlobalPhaseRouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { useEffect } from "react";



function GameLayout() {
  return <Outlet />;
}

function AppRoutes() {
  useEffect(() => { connectSocket(); }, []);
  return (
    <>
      <GlobalPhaseRouter />
      <Routes>
        <Route path="/" element={<HomePage />} />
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
