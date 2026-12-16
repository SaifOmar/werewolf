import { useEffect } from "react";
import { useGameStore } from "../store/gameStore";
import { sandboxController } from "../sandbox/sandboxController";
import SandboxBar from "../components/SandboxBar";
import WaitingRoom from "./WaitingRoom";
import RoleReveal from "./RoleReveal";
import NightPhase from "./NightPhase";
import Discussion from "./Discussion";
import Vote from "./Vote";
import Results from "./Results";

function ArtPreview() {
  const phase = useGameStore((s) => s.phase);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const allReady = params.get("ready") !== "partial";
    const initialPhase = params.get("phase") === "night" ? "night" : "waiting";
    const role = params.get("role") || undefined;

    sandboxController.start({ allReady, initialPhase, role });
    return () => {
      sandboxController.stop();
    };
  }, []);

  return (
    <>
      <SandboxBar />
      {phase === "role" ? (
        <RoleReveal />
      ) : phase === "night" ? (
        <NightPhase />
      ) : phase === "discussion" ? (
        <Discussion />
      ) : phase === "vote" ? (
        <Vote />
      ) : phase === "results" ? (
        <Results />
      ) : (
        <WaitingRoom />
      )}
    </>
  );
}

export default ArtPreview;
