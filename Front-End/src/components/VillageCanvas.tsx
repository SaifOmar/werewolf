import { useEffect, useRef, useState, useCallback, type PointerEvent as ReactPointerEvent } from "react";
import { VILLAGE_EMOTES, type VillageEmote } from "@werewolf/shared";
import { VillageEngine } from "../village/VillageEngine";
import type { NightInteractable, NightState, ResultsRevealState, VillageMode, VillagePlayerView } from "../village/types";
import { gameActions } from "../store/sockets";
import { villageEvents } from "../village/villageEvents";
import { triggerHaptic } from "../utils/haptics";
import "./VillageCanvas.css";

interface Props {
  gameCode: string;
  localPlayerId: string;
  mode: VillageMode;
  players: VillagePlayerView[];
  nightState?: NightState;
  resultsState?: ResultsRevealState;
  onNightInteract?: (target: NightInteractable) => void;
}

const EMOTE_META: Record<VillageEmote, { glyph: string; label: string }> = {
  wave: { glyph: "✋", label: "Wave" },
  sus: { glyph: "👀", label: "Sus" },
  howl: { glyph: "🐺", label: "Howl" },
  point: { glyph: "👉", label: "Accuse" },
  alert: { glyph: "❗", label: "Alert" },
  sweat: { glyph: "💧", label: "Sweat" },
};

const JOYSTICK_MAX_RADIUS = 38;

function VillageCanvas({ gameCode, localPlayerId, mode, players, nightState, resultsState, onNightInteract }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VillageEngine | null>(null);
  const gameCodeRef = useRef(gameCode);
  const modeRef = useRef(mode);

  const stickPointerIdRef = useRef<number | null>(null);
  const stickOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [nearestTarget, setNearestTarget] = useState<NightInteractable | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    gameCodeRef.current = gameCode;
    modeRef.current = mode;
  }, [gameCode, mode]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const engine = new VillageEngine({
      container,
      localPlayerId: "",
      mode: modeRef.current,
      players: [],
      onLocalMove: (pos) => {
        if (!gameCodeRef.current || modeRef.current === "night" || modeRef.current === "vote" || modeRef.current === "results") return;
        gameActions.villageMove({
          gameCode: gameCodeRef.current,
          x: pos.x,
          y: pos.y,
          facing: pos.facing,
          moving: pos.moving,
        });
      },
      onProximityChange: (target) => {
        setNearestTarget(target);
      },
    });
    engineRef.current = engine;
    void engine.init();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setPlayers(players);
  }, [players]);

  useEffect(() => {
    engineRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    engineRef.current?.setLocalPlayerId(localPlayerId);
    if (gameCode && localPlayerId && (mode === "waiting" || mode === "discussion")) {
      gameActions.villageSyncRequest({ gameCode });
    }
  }, [gameCode, localPlayerId, mode]);

  useEffect(() => {
    if (nightState) {
      engineRef.current?.setNightState(nightState);
    }
  }, [nightState]);

  useEffect(() => {
    if (resultsState) {
      engineRef.current?.setResultsState(resultsState);
    }
  }, [resultsState]);

  useEffect(() => {
    const isActionMode = mode === "night" || mode === "vote";
    if (!isActionMode || !nightState?.canMove || !nearestTarget || !onNightInteract) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "e" || e.key === "E" || e.key === " ") {
        e.preventDefault();
        triggerHaptic(18);
        onNightInteract(nearestTarget);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, nightState?.canMove, nearestTarget, onNightInteract]);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
    };
  }, []);

  const updateStick = useCallback((clientX: number, clientY: number) => {
    const dx = clientX - stickOriginRef.current.x;
    const dy = clientY - stickOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
    const angle = Math.atan2(dy, dx);
    const ox = dist > 0.001 ? Math.cos(angle) * clamped : 0;
    const oy = dist > 0.001 ? Math.sin(angle) * clamped : 0;
    setKnobOffset({ x: ox, y: oy });
    engineRef.current?.setJoystickVector(ox / JOYSTICK_MAX_RADIUS, oy / JOYSTICK_MAX_RADIUS);
  }, []);

  const handleStickDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPointerIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    stickOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    setStickActive(true);
    updateStick(e.clientX, e.clientY);
  }, [updateStick]);

  const handleStickMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  }, [updateStick]);

  const releaseStick = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    stickPointerIdRef.current = null;
    setStickActive(false);
    setKnobOffset({ x: 0, y: 0 });
    engineRef.current?.setJoystickVector(0, 0);
  }, []);

  const handleEmote = useCallback((emote: VillageEmote) => {
    if (!gameCode || cooldown) return;
    triggerHaptic(12);
    if (window.location.pathname === "/art-preview") {
      villageEvents.emitEmote({ playerId: localPlayerId, emote, sentAt: Date.now() });
    } else {
      gameActions.villageEmote({ gameCode, emote });
    }
    setCooldown(true);
    setEmoteOpen(false);
    if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = setTimeout(() => setCooldown(false), 600);
  }, [gameCode, cooldown, localPlayerId]);

  const isActionMode = mode === "night" || mode === "vote";
  const showMovementControls = mode === "waiting" || mode === "discussion" || (isActionMode && Boolean(nightState?.canMove));
  const showSocialEmotes = mode === "waiting" || mode === "discussion";
  const showContextAction = isActionMode && Boolean(nightState?.canMove);

  return (
    <div className="vc-root">
      <div ref={hostRef} className="vc-stage" />

      {showMovementControls && (
        <div className="vc-controls">
          <div
            className={`vc-joystick${stickActive ? " vc-joystick--active" : ""}`}
            onPointerDown={handleStickDown}
            onPointerMove={handleStickMove}
            onPointerUp={releaseStick}
            onPointerCancel={releaseStick}
            role="application"
            aria-label="Move joystick"
          >
            <div className="vc-joystick-ring" />
            <div
              className="vc-joystick-knob"
              style={{ transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)` }}
            />
          </div>

          {showSocialEmotes && (
            <div className="vc-emote-area">
              {emoteOpen && (
                <div className="vc-emote-tray" role="menu" aria-label="Emotes">
                  {VILLAGE_EMOTES.map((emote) => (
                    <button
                      key={emote}
                      type="button"
                      className="vc-emote-option"
                      disabled={cooldown}
                      onClick={() => handleEmote(emote)}
                      title={EMOTE_META[emote].label}
                    >
                      <span className="vc-emote-glyph">{EMOTE_META[emote].glyph}</span>
                      <span className="vc-emote-label">{EMOTE_META[emote].label}</span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className={`vc-emote-toggle${emoteOpen ? " vc-emote-toggle--open" : ""}`}
                onClick={() => setEmoteOpen((open) => !open)}
                aria-label="Toggle emotes"
                aria-expanded={emoteOpen}
              >
                <span>✨</span>
                <span className="vc-emote-toggle-text">EMOTE</span>
              </button>
            </div>
          )}

          {showContextAction && (
            <div className="vc-night-action-area">
              <button
                type="button"
                className={`vc-night-action-btn${nearestTarget ? " vc-night-action-btn--ready" : ""}`}
                disabled={!nearestTarget}
                onClick={() => {
                  if (nearestTarget && onNightInteract) {
                    triggerHaptic(18);
                    onNightInteract(nearestTarget);
                  }
                }}
              >
                <span className="vc-night-action-label">
                  {nearestTarget ? nearestTarget.actionLabel : mode === "vote" ? "WALK TO ACCUSE" : "WALK TO TARGET"}
                </span>
                {nearestTarget && <span className="vc-night-action-key">TAP / E</span>}
              </button>
            </div>
          )}
        </div>
      )}

      {showMovementControls && (
        <div className="vc-hint">
          {showContextAction
            ? mode === "vote"
              ? "WALK TO A SUSPECT OR NO WEREWOLF · TAP / E TO VOTE"
              : "MOVE TO GLOWING TARGET · TAP / E TO ACT"
            : "TAP TO WALK · WASD / JOYSTICK"}
        </div>
      )}
    </div>
  );
}

export default VillageCanvas;
