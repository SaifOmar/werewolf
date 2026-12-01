import { useState, useEffect, useRef } from "react";
import { allCards, backCardImage } from "../../characters";
import "./InsomaniacAction.css";

// ===== TYPES =====

interface InsomniacResult {
  originalRole: string;
  currentRole: string;
  hasChanged: boolean;
  message?: string;
}

interface Props {
  onAction: (action: Record<string, unknown>) => void;
  locked?: boolean;
  actionResult?: InsomniacResult | null;
  autoSubmitted?: boolean;
}

// ===== HELPERS =====

function getFullCardImage(roleName: string | undefined): string {
  if (!roleName) return backCardImage;
  const card = allCards.find((c) => c.name && c.name.toLowerCase() === roleName.toLowerCase());
  return card?.image || backCardImage;
}

// ===== PHASES =====
type Phase = "asleep" | "submitted" | "reveal" | "done";

// ===== COMPONENT =====

function isValidResult(r: unknown): r is InsomniacResult {
  if (!r || typeof r !== "object") return false;
  const obj = r as Record<string, unknown>;
  return typeof obj.currentRole === "string" && typeof obj.hasChanged === "boolean";
}

function InsomniacAction({ onAction, locked = false, actionResult, autoSubmitted }: Props) {
  const validResult = isValidResult(actionResult) ? actionResult : null;
  const isRejoin = !!validResult;

  const [phase, setPhase] = useState<Phase>(isRejoin ? "done" : autoSubmitted ? "submitted" : "asleep");
  const result = validResult;
  const hasProcessedResult = useRef(isRejoin);

  useEffect(() => {
    if (!actionResult || hasProcessedResult.current) return;
    if (!isValidResult(actionResult)) return;

    const t0 = setTimeout(() => {
      setPhase("reveal");
    }, 0);

    const timer = setTimeout(() => {
      hasProcessedResult.current = true;
      setPhase("done");
    }, 1200);
    return () => {
      clearTimeout(t0);
      clearTimeout(timer);
    };
  }, [actionResult]);

  const handleWakeUp = () => {
    if (phase !== "asleep") return;
    setPhase("submitted");
    onAction({ type: "insomniac" });
  };

  const currentRole = result?.currentRole || "Insomniac";
  const hasChanged = result?.hasChanged || false;
  const cardImage = result ? getFullCardImage(result.currentRole) : getFullCardImage("insomniac");
  const showFace = phase === "reveal" || phase === "done";

  return (
    <div className="in-action">
      {/* Card */}
      <div className="in-card-area">
        <div className={`in-card ${showFace ? "in-card--revealed" : ""} ${phase === "reveal" ? "in-card--flipping" : ""}`}>
          <div className="in-card-inner">
            <div className="in-card-face in-card-face--back">
              <img src={backCardImage} alt="Card back" draggable={false} />
            </div>
            <div className="in-card-face in-card-face--front">
              <img src={cardImage} alt={currentRole} draggable={false} />
            </div>
          </div>
        </div>

        {/* {showFace && !hasChanged && <div className="in-glow in-glow--green" />}
        {showFace && hasChanged && <div className="in-glow in-glow--red" />} */}
      </div>

      {/* Status */}
      <div className="in-status">
        {phase === "asleep" &&
          (locked ? (
            <span className="in-status-text in-status-text--pulse">WAITING FOR YOUR TURN...</span>
          ) : (
            <>
              <p className="in-flavor">You stir awake one last time...</p>
              <button className="in-btn" onClick={handleWakeUp}>
                <span className="in-btn-icon">👁</span>
                <span className="in-btn-text">WAKE UP</span>
              </button>
            </>
          ))}
        {phase === "submitted" && <span className="in-status-text in-status-text--pulse">{autoSubmitted ? "WAITING TO WAKE..." : "CHECKING..."}</span>}
        {phase === "reveal" && !hasChanged && <span className="in-status-text in-status-text--green">STILL INSOMNIAC</span>}
        {phase === "reveal" && hasChanged && <span className="in-status-text in-status-text--red">ROLE CHANGED!</span>}
        {phase === "done" && !hasChanged && (
          <div className="in-done">
            <span className="in-done-title in-done-title--green">STILL INSOMNIAC</span>
            <span className="in-done-sub">Your role was not swapped</span>
          </div>
        )}
        {phase === "done" && hasChanged && (
          <div className="in-done">
            <span className="in-done-title in-done-title--red">YOU ARE NOW {currentRole.toUpperCase()}</span>
            <span className="in-done-sub">Someone swapped your role during the night</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default InsomniacAction;
