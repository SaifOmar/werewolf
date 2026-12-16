import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { SANDBOX_ROLES, sandboxController } from "../sandbox/sandboxController";
import { useGameStore } from "../store/gameStore";
import { soundEngine } from "../utils/soundEngine";
import "./SandboxBar.css";

const PHASES: Array<{ id: "waiting" | "role" | "night" | "discussion" | "vote" | "results"; label: string }> = [
  { id: "waiting", label: "WAITING" },
  { id: "role", label: "ROLE" },
  { id: "night", label: "NIGHT" },
  { id: "discussion", label: "DISCUSS" },
  { id: "vote", label: "VOTE" },
  { id: "results", label: "RESULTS" },
];

export default function SandboxBar() {
  const navigate = useNavigate();
  const phase = useGameStore((s) => s.phase);
  const originalRole = useGameStore((s) => s.originalRole);
  const activeRole = useGameStore((s) => s.initialActiveRole);
  const hasPerformedAction = useGameStore((s) => s.hasPerformedAction);
  const [open, setOpen] = useState(false);

  const isMyNightTurn =
    phase === "night" &&
    !hasPerformedAction &&
    Boolean(originalRole) &&
    activeRole?.toLowerCase() === originalRole?.toLowerCase();

  return (
    <div className="sb-root">
      <div className="sb-top-row">
        <button
          type="button"
          className={`sb-toggle${open ? " sb-toggle--open" : ""}`}
          onClick={() => {
            soundEngine.playClick();
            setOpen((v) => !v);
          }}
        >
          <span className="sb-dot" />
          <span>SANDBOX</span>
          <span className="sb-caret">{open ? "▲" : "▼"}</span>
        </button>

        {phase === "night" && !isMyNightTurn && (
          <button
            type="button"
            className="sb-quick-btn"
            onClick={() => {
              soundEngine.playClick();
              sandboxController.skipToMyTurn();
            }}
          >
            {hasPerformedAction ? "TO DAWN →" : "SKIP TO TURN →"}
          </button>
        )}
      </div>

      {open && (
        <div className="sb-panel">
          <div className="sb-section">
            <span className="sb-label">JUMP TO PHASE</span>
            <div className="sb-grid sb-grid--phases">
              {PHASES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`sb-chip${phase === item.id ? " sb-chip--active" : ""}`}
                  onClick={() => {
                    soundEngine.playClick();
                    sandboxController.jumpToPhase(item.id);
                    setOpen(false);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="sb-section">
            <span className="sb-label">TEST NIGHT ROLE (INSTANT WAKE)</span>
            <div className="sb-grid sb-grid--roles">
              {SANDBOX_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  className={`sb-chip${phase === "night" && originalRole?.toLowerCase() === role.toLowerCase() ? " sb-chip--active" : ""}`}
                  onClick={() => {
                    soundEngine.playClick();
                    sandboxController.testNightRole(role);
                    setOpen(false);
                  }}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="sb-footer">
            <button
              type="button"
              className="sb-exit"
              onClick={() => {
                soundEngine.playClick();
                sandboxController.stop();
                navigate("/");
              }}
            >
              EXIT SANDBOX
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
