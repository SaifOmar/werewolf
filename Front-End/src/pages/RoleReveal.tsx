import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Team } from "@werewolf/shared";
import VillageCanvas from "../components/VillageCanvas";
import LeaveConfirmModal from "../components/LeaveConfirmModal";
import { useGameStore } from "../store/gameStore";
import { gameActions } from "../store/sockets";
import { sandboxController } from "../sandbox/sandboxController";
import { soundEngine } from "../utils/soundEngine";
import { triggerHaptic } from "../utils/haptics";
import { allCards, backCardImage, characters } from "../characters";
import { getRoleAccentColor } from "../village/nightInteractables";
import type {
  NightInteractable,
  NightState,
  RoleRevealSceneState,
  RoleRevealStyle,
  VillagePlayerView,
} from "../village/types";
import "./RoleReveal.css";

const ROLE_STYLE_STORAGE_KEY = "werewolf_role_reveal_style";

const CARD_TABLE_INTERACTABLE: NightInteractable = {
  id: "role:draw",
  kind: "table",
  x: 600,
  y: 330,
  radius: 108,
  color: 0xe8c84a,
  label: "CARD TABLE",
  actionLabel: "DRAW FATE",
};

const STYLE_OPTIONS: Array<{ id: RoleRevealStyle; label: string }> = [
  { id: "deal", label: "DEAL" },
  { id: "walk", label: "WALK TO TABLE" },
  { id: "spotlight", label: "SPOTLIGHT" },
];

const EMBER_SEEDS = [
  { x: 10, delay: 0, dur: 2.9, size: 4 },
  { x: 22, delay: 0.8, dur: 3.4, size: 3 },
  { x: 35, delay: 1.4, dur: 2.6, size: 5 },
  { x: 48, delay: 0.3, dur: 3.1, size: 3.5 },
  { x: 61, delay: 1.9, dur: 2.8, size: 4.5 },
  { x: 74, delay: 0.6, dur: 3.6, size: 3 },
  { x: 86, delay: 1.2, dur: 2.7, size: 4 },
  { x: 93, delay: 2.1, dur: 3.2, size: 3.5 },
  { x: 16, delay: 2.4, dur: 3.0, size: 3 },
  { x: 80, delay: 1.7, dur: 2.5, size: 4.5 },
];

function readStoredStyle(): RoleRevealStyle {
  try {
    const raw = localStorage.getItem(ROLE_STYLE_STORAGE_KEY);
    if (raw === "deal" || raw === "walk" || raw === "spotlight") return raw;
  } catch {
    void 0;
  }
  return "deal";
}

function toCssHex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

function getRoleDetails(roleName: string, fallbackTeam: string, fallbackDescription: string) {
  const key = roleName.toLowerCase();
  const card = allCards.find((c) => c.id === key);
  const char = characters.find((c) => c.id === key);
  const team = char?.team || fallbackTeam;
  const teamLower = String(team).toLowerCase();
  const teamTone: "villain" | "neutral" | "village" =
    team === Team.Villain || teamLower.includes("villain") || teamLower.includes("werewolf")
      ? "villain"
      : team === Team.Neutral || teamLower.includes("neutral")
        ? "neutral"
        : "village";
  const teamLabel =
    teamTone === "villain" ? "WEREWOLF PACK" : teamTone === "neutral" ? "WILD CARD" : "VILLAGE";
  return {
    name: char?.name || roleName,
    title: char?.title || "",
    ability: char?.ability || fallbackDescription,
    image: char?.square || card?.image || "",
    teamTone,
    teamLabel,
  };
}

function TarotInkFiligree() {
  return (
    <svg
      className="rr-tarot-filigree"
      viewBox="0 0 260 390"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect
        x="6"
        y="6"
        width="248"
        height="378"
        rx="10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity="0.58"
      />
      <path
        d="M 18 6 L 6 18 M 242 6 L 254 18 M 18 384 L 6 372 M 242 384 L 254 372"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.85"
      />
      <polygon points="130,2 136,8 130,14 124,8" fill="currentColor" opacity="0.85" />
      <polygon points="130,376 136,382 130,388 124,382" fill="currentColor" opacity="0.85" />
      <polygon points="6,195 11,190 16,195 11,200" fill="currentColor" opacity="0.7" />
      <polygon points="254,195 249,190 244,195 249,200" fill="currentColor" opacity="0.7" />
    </svg>
  );
}

function ArcaneRuneWheel({ active }: { active: boolean }) {
  return (
    <svg
      className={`rr-arcane-wheel${active ? " rr-arcane-wheel--active" : ""}`}
      viewBox="0 0 420 420"
      aria-hidden="true"
    >
      <circle cx="210" cy="210" r="196" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="8 6" opacity="0.55" />
      <circle cx="210" cy="210" r="172" fill="none" stroke="currentColor" strokeWidth="2.2" opacity="0.72" />
      <circle cx="210" cy="210" r="154" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.4" />
      <polygon
        points="210,18 222,42 198,42"
        fill="currentColor"
        opacity="0.75"
      />
      <polygon
        points="210,402 222,378 198,378"
        fill="currentColor"
        opacity="0.75"
      />
      <polygon
        points="18,210 42,198 42,222"
        fill="currentColor"
        opacity="0.75"
      />
      <polygon
        points="402,210 378,198 378,222"
        fill="currentColor"
        opacity="0.75"
      />
      <path
        d="M 210 54 L 320 100 L 366 210 L 320 320 L 210 366 L 100 320 L 54 210 L 100 100 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.34"
      />
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.78">
        <path d="M 104 92 L 104 114 M 104 96 L 114 102 L 104 108" />
        <path d="M 310 92 L 320 112 M 320 92 L 310 112 M 315 88 L 315 116" />
        <path d="M 102 308 L 114 308 L 102 324 L 114 324" />
        <path d="M 315 304 L 323 314 L 315 324 L 307 314 Z" />
      </g>
    </svg>
  );
}

function RoleReveal() {
  const { gameCode: routeGameCode } = useParams();
  const navigate = useNavigate();

  const storeGameCode = useGameStore((s) => s.gameCode);
  const gameCode = routeGameCode || storeGameCode || "";
  const playerId = useGameStore((s) => s.playerId) || "";
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const storeRoleName = useGameStore((s) => s.roleName);
  const storeRoleTeam = useGameStore((s) => s.roleTeam);
  const storeRoleDescription = useGameStore((s) => s.roleDescription);
  const hasConfirmedRoleStore = useGameStore((s) => s.hasConfirmedRole);
  const roleRevealEndsAt = useGameStore((s) => s.roleRevealEndsAt);
  const storePlayers = useGameStore((s) => s.players);
  const setHasConfirmedRole = useGameStore((s) => s.setHasConfirmedRole);

  const [style, setStyle] = useState<RoleRevealStyle>(readStoredStyle);
  const [peeking, setPeeking] = useState(false);
  const [peekBurstKey, setPeekBurstKey] = useState(0);
  const [hasPeekedLocal, setHasPeekedLocal] = useState(false);
  const [localConfirmed, setLocalConfirmed] = useState(false);
  const [drawnInWalk, setDrawnInWalk] = useState(false);
  const [dealAnimKey, setDealAnimKey] = useState(0);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showSlackers, setShowSlackers] = useState(false);
  const [showPhaseInfo, setShowPhaseInfo] = useState(false);
  const [countdown, setCountdown] = useState(() =>
    roleRevealEndsAt ? Math.max(0, Math.floor((roleRevealEndsAt - Date.now()) / 1000)) : 30,
  );
  const lastStingerAtRef = useRef(0);
  const peekingRef = useRef(false);

  const confirmed = hasConfirmedRoleStore || localConfirmed;
  const hasPeeked = hasPeekedLocal || confirmed;
  const hasDrawn = style !== "walk" || drawnInWalk || confirmed;

  const roleDetails = useMemo(
    () =>
      storeRoleName
        ? getRoleDetails(storeRoleName, storeRoleTeam || "", storeRoleDescription || "")
        : null,
    [storeRoleName, storeRoleTeam, storeRoleDescription],
  );

  useEffect(() => {
    if (!roleRevealEndsAt) return;
    const id = setInterval(() => {
      setCountdown(Math.max(0, Math.floor((roleRevealEndsAt - Date.now()) / 1000)));
    }, 500);
    return () => clearInterval(id);
  }, [roleRevealEndsAt]);

  const startPeek = useCallback(() => {
    if (peekingRef.current) return;
    peekingRef.current = true;
    setPeeking(true);
    setHasPeekedLocal(true);
    setPeekBurstKey((k) => k + 1);
    soundEngine.playCardFlip();
    const now = performance.now();
    if (now - lastStingerAtRef.current > 1100) {
      lastStingerAtRef.current = now;
      soundEngine.playRoleReveal(roleDetails?.teamTone ?? "village");
    }
    triggerHaptic([16, 26, 24]);
  }, [roleDetails?.teamTone]);

  const stopPeek = useCallback(() => {
    if (!peekingRef.current) return;
    peekingRef.current = false;
    setPeeking(false);
    soundEngine.playCardSeal();
  }, []);

  const canPeekCard =
    Boolean(storeRoleName) && (hasDrawn || confirmed) && !showSlackers && !showPhaseInfo && !showLeaveConfirm;

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopPeek();
    };
    window.addEventListener("blur", stopPeek);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", stopPeek);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stopPeek]);

  useEffect(() => {
    if (!canPeekCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, button, [contenteditable]")) return;
      e.preventDefault();
      startPeek();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      stopPeek();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [canPeekCard, startPeek, stopPeek]);

  const handleStyleChange = useCallback(
    (next: RoleRevealStyle) => {
      if (next === style) return;
      soundEngine.playClick();
      triggerHaptic(10);
      peekingRef.current = false;
      setStyle(next);
      setPeeking(false);
      try {
        localStorage.setItem(ROLE_STYLE_STORAGE_KEY, next);
      } catch {
        void 0;
      }
      if (next === "walk") {
        if (!confirmed) setDrawnInWalk(false);
      } else {
        setDealAnimKey((k) => k + 1);
      }
    },
    [style, confirmed],
  );

  const handleWalkInteract = useCallback((target: NightInteractable) => {
    if (target.id !== "role:draw") return;
    soundEngine.playCardFlip();
    triggerHaptic([14, 28, 16]);
    setDrawnInWalk(true);
    setDealAnimKey((k) => k + 1);
  }, []);

  const handleConfirm = useCallback(() => {
    if (confirmed) return;
    soundEngine.playVote();
    triggerHaptic([14, 30, 18]);
    peekingRef.current = false;
    setPeeking(false);
    setLocalConfirmed(true);
    setHasConfirmedRole(true);
    if (sandboxMode) {
      sandboxController.confirmRoleReveal();
      return;
    }
    gameActions.confirmRoleReveal({ gameCode, playerId });
  }, [confirmed, gameCode, playerId, setHasConfirmedRole, sandboxMode]);

  const villagePlayers = useMemo<VillagePlayerView[]>(
    () =>
      storePlayers.map((p) => ({
        id: p.id,
        name: p.name,
        isReady: p.id === playerId ? p.hasConfirmedRole || confirmed : p.hasConfirmedRole,
        isHost: p.isHost,
        isConnected: p.isConnected,
      })),
    [storePlayers, playerId, confirmed],
  );

  const accentColor = useMemo(
    () => (storeRoleName ? getRoleAccentColor(storeRoleName) : 0xe8c84a),
    [storeRoleName],
  );

  const roleNightState = useMemo<NightState>(() => {
    const canWalkToTable = Boolean(storeRoleName) && style === "walk" && !hasDrawn && !confirmed;
    return {
      isAwake: true,
      canMove: canWalkToTable,
      interactables: canWalkToTable ? [CARD_TABLE_INTERACTABLE] : [],
      cue: null,
    };
  }, [storeRoleName, style, hasDrawn, confirmed]);

  const roleSceneState = useMemo<RoleRevealSceneState>(
    () => ({
      style,
      accentColor,
      teamTone: roleDetails?.teamTone ?? "village",
      hasDrawn,
      confirmed,
      peeking,
    }),
    [style, accentColor, roleDetails?.teamTone, hasDrawn, confirmed, peeking],
  );

  const playerStatuses = useMemo(
    () =>
      villagePlayers.map((p) => ({
        id: p.id,
        name: p.name,
        confirmed: p.isReady,
      })),
    [villagePlayers],
  );

  const readyCount = playerStatuses.filter((p) => p.confirmed).length;
  const totalCount = playerStatuses.length;
  const notReady = playerStatuses.filter((p) => !p.confirmed);
  const allReady = totalCount > 0 && readyCount === totalCount;

  const accentHex = toCssHex(accentColor);
  const showCardStage = Boolean(roleDetails) && ((hasDrawn && !confirmed) || (confirmed && peeking));
  const stageModeClass = confirmed
    ? "rr-stage--peek"
    : style === "spotlight"
      ? "rr-stage--spotlight"
      : "rr-stage--center";

  return (
    <div
      className={`rr-page rr-page--village${peeking ? " rr-page--peeking" : ""}`}
      style={{ ["--rr-accent" as string]: accentHex }}
    >
      <VillageCanvas
        gameCode={gameCode}
        localPlayerId={playerId}
        mode="role"
        players={villagePlayers}
        nightState={roleNightState}
        roleState={roleSceneState}
        onNightInteract={handleWalkInteract}
      />
      <div className="rr-vignette rr-vignette--village" />
      <div className={`rr-eclipse-overlay${peeking ? " rr-eclipse-overlay--active" : ""}`} />
      <div className={`rr-letterbox rr-letterbox--top${peeking ? " rr-letterbox--active" : ""}`} />
      <div className={`rr-letterbox rr-letterbox--bottom${peeking ? " rr-letterbox--active" : ""}`} />

      <div className={`rr-hud${sandboxMode ? " rr-hud--sandbox" : ""}${peeking ? " rr-hud--dim" : ""}`}>
        <div className="rr-hud-bar">
          <span className="rr-hud-title">ROLE REVEAL</span>
          <div className={`rr-status-line ${allReady ? "rr-status-line--all-ready" : ""}`}>
            <span className="rr-status-label">READY</span>
            <span className="rr-status-count">
              <span className="rr-status-ready">{readyCount}</span>
              <span className="rr-status-separator">/</span>
              <span className="rr-status-total">{totalCount}</span>
            </span>
          </div>
          {roleRevealEndsAt && <span className="rr-hud-timer">{countdown}s</span>}
          {notReady.length > 0 && (
            <button
              type="button"
              className="rr-info-btn rr-info-btn--slackers"
              onClick={() => setShowSlackers(true)}
              aria-label="Show unready players"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </button>
          )}
          <button
            type="button"
            className="rr-info-btn rr-info-btn--hint"
            onClick={() => setShowPhaseInfo(true)}
            aria-label="Phase info"
          >
            !
          </button>
        </div>

        <div className="rr-style-switcher" role="tablist" aria-label="Role reveal style">
          {STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={style === opt.id}
              className={`rr-style-tab${style === opt.id ? " rr-style-tab--active" : ""}`}
              onClick={() => handleStyleChange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {!roleDetails && (
          <div className="rr-objective-pill">DEALING FATES AROUND THE FIRE...</div>
        )}

        {roleDetails && style === "walk" && !hasDrawn && !confirmed && (
          <div className="rr-objective-pill rr-objective-pill--gold">
            Walk to or tap the glowing CARD TABLE to draw your fate
          </div>
        )}
      </div>

      {showCardStage && roleDetails && (
        <div className={`rr-stage ${stageModeClass}`}>
          <div
            key={`${style}-${dealAnimKey}`}
            className={`rr-stage-inner${
              !confirmed && style === "deal"
                ? " rr-stage-inner--deal"
                : !confirmed && style === "spotlight"
                  ? " rr-stage-inner--spotlight"
                  : " rr-stage-inner--draw"
            }`}
          >
            <div className={`rr-card-altar${peeking ? " rr-card-altar--peeking" : ""}`}>
              <ArcaneRuneWheel active={peeking} />
              {peeking && <div key={peekBurstKey} className="rr-reveal-flash" />}

              <div className={`rr-embers${peeking ? " rr-embers--intense" : ""}`} aria-hidden="true">
                {EMBER_SEEDS.map((e, idx) => (
                  <span
                    key={idx}
                    className="rr-ember"
                    style={{
                      left: `${e.x}%`,
                      width: `${e.size}px`,
                      height: `${e.size}px`,
                      animationDelay: `${e.delay}s`,
                      animationDuration: `${e.dur}s`,
                    }}
                  />
                ))}
              </div>

              <div
                className={`rr-tarot-card${peeking ? " rr-tarot-card--peeking" : ""}`}
                role="button"
                tabIndex={0}
                aria-label="Hold to peek at your role card"
                aria-pressed={peeking}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  startPeek();
                }}
                onPointerUp={stopPeek}
                onPointerCancel={stopPeek}
                onLostPointerCapture={stopPeek}
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className={`rr-card-inner ${peeking ? "rr-card-inner--flipped" : ""}`}>
                  <div className="rr-card-face rr-card-face--front rr-tarot-frame rr-tarot-frame--sealed">
                    <TarotInkFiligree />
                    <div className="rr-tarot-top-crest">
                      <span className="rr-crest-line" />
                      <span>FATE SEALED</span>
                      <span className="rr-crest-line" />
                    </div>
                    <div className="rr-tarot-art-well rr-tarot-art-well--sealed">
                      <img
                        src={backCardImage}
                        alt="Sealed role card"
                        className="rr-tarot-img"
                        draggable={false}
                      />
                    </div>
                    <div className="rr-wax-seal" aria-hidden="true">
                      <svg viewBox="0 0 40 40" className="rr-wax-seal-icon">
                        <path
                          d="M24.5 9.5a11 11 0 1 0 6.5 19.6A9 9 0 1 1 24.5 9.5Z"
                          fill="currentColor"
                        />
                      </svg>
                    </div>
                    <div className="rr-tarot-hold-bar">
                      <span className="rr-tarot-hold-dot" />
                      <span>HOLD TO BREAK SEAL</span>
                    </div>
                  </div>

                  <div
                    className={`rr-card-face rr-card-face--back rr-tarot-frame rr-tarot-frame--revealed rr-tarot-frame--${roleDetails.teamTone}`}
                  >
                    <TarotInkFiligree />
                    {peeking && <div key={peekBurstKey} className="rr-foil-sweep" />}
                    <div className={`rr-tarot-team-ribbon rr-tarot-team-ribbon--${roleDetails.teamTone}`}>
                      {roleDetails.teamLabel}
                    </div>
                    <div className="rr-tarot-art-well rr-tarot-art-well--arch">
                      <img
                        src={roleDetails.image}
                        alt={roleDetails.name}
                        className="rr-tarot-img"
                        draggable={false}
                      />
                    </div>
                    <div className="rr-tarot-footer">
                      <div className="rr-tarot-role-name">{roleDetails.name}</div>
                      {roleDetails.title && (
                        <div className="rr-tarot-role-title">{roleDetails.title}</div>
                      )}
                      <div className="rr-tarot-divider">
                        <span />
                        <i />
                        <span />
                      </div>
                      {roleDetails.ability && (
                        <p className="rr-tarot-role-ability">{roleDetails.ability}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {!confirmed && (
              <div className="rr-stage-actions">
                {!hasPeeked ? (
                  <div className="rr-peek-hint">HOLD CARD OR SPACE TO REVEAL FATE</div>
                ) : (
                  <button
                    type="button"
                    className="rr-confirm-btn rr-confirm-btn--village"
                    onClick={handleConfirm}
                  >
                    I'M READY
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {confirmed && roleDetails && (
        <div className="rr-waiting-dock">
          <div className="rr-waiting-pill">
            {allReady
              ? "ALL VILLAGERS READY · NIGHT FALLS..."
              : `FATE SEALED · WAITING (${countdown}s)`}
          </div>
          <button
            type="button"
            className={`rr-peek-chip${peeking ? " rr-peek-chip--active" : ""}`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              startPeek();
            }}
            onPointerUp={stopPeek}
            onPointerCancel={stopPeek}
            onLostPointerCapture={stopPeek}
            onContextMenu={(e) => e.preventDefault()}
          >
            HOLD TO PEEK
          </button>
        </div>
      )}

      <button type="button" className="rr-leave-btn" onClick={() => setShowLeaveConfirm(true)}>
        LEAVE
      </button>

      {showLeaveConfirm && (
        <LeaveConfirmModal
          onCancel={() => setShowLeaveConfirm(false)}
          onConfirm={() => {
            if (sandboxMode) {
              sandboxController.stop();
            } else {
              gameActions.leaveGame({ gameCode, playerId });
              useGameStore.getState().reset();
            }
            navigate("/");
          }}
        />
      )}

      {showSlackers && (
        <div className="rr-modal-overlay" onClick={() => setShowSlackers(false)}>
          <div className="rr-modal" onClick={(e) => e.stopPropagation()}>
            <div className="rr-modal-header">
              <span className="rr-modal-icon">💀</span>
              <h2 className="rr-modal-title">STILL DECIDING</h2>
              <p className="rr-modal-subtitle">Waiting for these players to confirm their role</p>
            </div>
            <div className="rr-modal-list">
              {notReady.map((p) => (
                <div key={p.id} className="rr-modal-player">
                  <span className="rr-modal-dot" />
                  <span className="rr-modal-name">{p.name}</span>
                </div>
              ))}
            </div>
            <button type="button" className="rr-modal-close" onClick={() => setShowSlackers(false)}>
              DISMISS
            </button>
          </div>
        </div>
      )}

      {showPhaseInfo && (
        <div className="rr-modal-overlay" onClick={() => setShowPhaseInfo(false)}>
          <div className="rr-phase-modal" onClick={(e) => e.stopPropagation()}>
            <div className="rr-phase-header">
              <h2 className="rr-phase-title">ROLE REVEAL</h2>
              <button
                type="button"
                className="rr-phase-close"
                onClick={() => setShowPhaseInfo(false)}
              >
                ✕
              </button>
            </div>
            <div className="rr-phase-body">
              <p className="rr-phase-flavor">
                Around the village campfire, everyone secretly discovers who they are before night falls.
              </p>

              <div className="rr-phase-item">
                <div>
                  <span className="rr-phase-item-title">HOLD TO BREAK SEAL</span>
                  <p className="rr-phase-item-desc">
                    Press and hold your sealed card (or hold Space) to peek at your identity. Release to snap it face-down instantly.
                  </p>
                </div>
              </div>

              <div className="rr-phase-item">
                <div>
                  <span className="rr-phase-item-title">CONFIRM READY</span>
                  <p className="rr-phase-item-desc">
                    After peeking, tap "I'M READY" to light up your spot in the campfire circle. Night begins once everyone confirms.
                  </p>
                </div>
              </div>

              <div className="rr-phase-item">
                <div>
                  <span className="rr-phase-item-title">KEEP IT SECRET</span>
                  <p className="rr-phase-item-desc">
                    Don't tell anyone your role. The lying, bluffing, and accusing comes later during discussion.
                  </p>
                </div>
              </div>
            </div>
            <div className="rr-phase-footer">
              <button
                type="button"
                className="rr-phase-dismiss"
                onClick={() => setShowPhaseInfo(false)}
              >
                GOT IT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RoleReveal;
