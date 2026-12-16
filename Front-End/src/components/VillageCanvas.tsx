import { useEffect, useRef, useState, useCallback } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { VILLAGE_EMOTES, type VillageEmote } from "@werewolf/shared";
import { VillageEngine } from "../village/VillageEngine";
import type {
  NightInteractable,
  NightState,
  ResultsRevealState,
  RoleRevealSceneState,
  VillageMode,
  VillagePlayerView,
} from "../village/types";
import { gameActions } from "../store/sockets";
import { useGameStore } from "../store/gameStore";
import { villageEvents } from "../village/villageEvents";
import { triggerHaptic } from "../utils/haptics";
import { soundEngine } from "../utils/soundEngine";
import { AudioSettingsPopover } from "./AudioSettingsPanel";
import "./VillageCanvas.css";

interface Props {
  gameCode: string;
  localPlayerId: string;
  mode: VillageMode;
  players: VillagePlayerView[];
  nightState?: NightState;
  roleState?: RoleRevealSceneState;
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

function VillageCanvas({ gameCode, localPlayerId, mode, players, nightState, roleState, resultsState, onNightInteract }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VillageEngine | null>(null);
  const gameCodeRef = useRef(gameCode);
  const modeRef = useRef(mode);
  const onNightInteractRef = useRef(onNightInteract);
  const sandboxMode = useGameStore((s) => s.sandboxMode);
  const suspectTags = useGameStore((s) => s.suspectTags);
  const sandboxModeRef = useRef(sandboxMode);

  const stickPointerIdRef = useRef<number | null>(null);
  const stickOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickOrigin, setStickOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [allMuted, setAllMuted] = useState(() => soundEngine.isAllMuted());
  const [audioOpen, setAudioOpen] = useState(false);
  const [nearestTarget, setNearestTarget] = useState<NightInteractable | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    gameCodeRef.current = gameCode;
    modeRef.current = mode;
    onNightInteractRef.current = onNightInteract;
    sandboxModeRef.current = sandboxMode;
  }, [gameCode, mode, onNightInteract, sandboxMode]);

  useEffect(() => {
    const unsub = soundEngine.subscribe(() => setAllMuted(soundEngine.isAllMuted()));
    const unlock = () => soundEngine.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      unsub();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    soundEngine.startAmbience(mode === "night" ? "night" : "village");
    return () => {
      soundEngine.stopAmbience();
    };
  }, [mode]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const engine = new VillageEngine({
      container,
      localPlayerId: "",
      mode: modeRef.current,
      players: [],
      onLocalMove: (pos) => {
        if (sandboxModeRef.current || !gameCodeRef.current || modeRef.current === "role" || modeRef.current === "night" || modeRef.current === "vote" || modeRef.current === "results") return;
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
      onInteractableTrigger: (target) => {
        soundEngine.unlock();
        triggerHaptic(18);
        onNightInteractRef.current?.(target);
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
    if (!sandboxMode && gameCode && localPlayerId && (mode === "waiting" || mode === "discussion")) {
      gameActions.villageSyncRequest({ gameCode });
    }
  }, [gameCode, localPlayerId, mode, sandboxMode]);

  useEffect(() => {
    engineRef.current?.setSuspectTags(suspectTags);
  }, [suspectTags]);

  useEffect(() => {
    if (nightState) {
      engineRef.current?.setNightState(nightState);
    }
  }, [nightState]);

  useEffect(() => {
    engineRef.current?.setRoleState(roleState ?? null);
  }, [roleState]);

  useEffect(() => {
    if (resultsState) {
      engineRef.current?.setResultsState(resultsState);
    }
  }, [resultsState]);

  useEffect(() => {
    const isActionMode = mode === "night" || mode === "vote" || mode === "role";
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

  const isActionMode = mode === "night" || mode === "vote" || mode === "role";
  const showMovementControls = mode === "waiting" || mode === "discussion" || (isActionMode && Boolean(nightState?.canMove));
  const showSocialEmotes = mode === "waiting" || mode === "discussion";
  const showContextAction = isActionMode && Boolean(nightState?.canMove);

  useEffect(() => {
    const stage = hostRef.current;
    if (!stage || !showMovementControls) {
      stickPointerIdRef.current = null;
      engineRef.current?.setJoystickVector(0, 0);
      return;
    }

    const isMobileView = (e: PointerEvent) =>
      e.pointerType === "touch" || window.matchMedia("(max-width: 768px), (pointer: coarse)").matches;

    const onDown = (e: PointerEvent) => {
      if (stickPointerIdRef.current !== null) return;
      if (e.pointerType === "touch" && e.isPrimary === false) return;
      if (!isMobileView(e)) return;
      stickPointerIdRef.current = e.pointerId;
      stickOriginRef.current = { x: e.clientX, y: e.clientY };
      setStickOrigin({ x: e.clientX, y: e.clientY });
      setKnobOffset({ x: 0, y: 0 });
    };

    const onMove = (e: PointerEvent) => {
      if (stickPointerIdRef.current !== e.pointerId) return;
      const dx = e.clientX - stickOriginRef.current.x;
      const dy = e.clientY - stickOriginRef.current.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        setKnobOffset({ x: dx, y: dy });
        return;
      }
      const clamped = Math.min(dist, JOYSTICK_MAX_RADIUS);
      const angle = Math.atan2(dy, dx);
      const ox = Math.cos(angle) * clamped;
      const oy = Math.sin(angle) * clamped;
      setKnobOffset({ x: ox, y: oy });
      engineRef.current?.setJoystickVector(ox / JOYSTICK_MAX_RADIUS, oy / JOYSTICK_MAX_RADIUS);
    };

    const onEnd = (e: PointerEvent) => {
      if (stickPointerIdRef.current !== e.pointerId) return;
      stickPointerIdRef.current = null;
      setStickOrigin(null);
      setKnobOffset({ x: 0, y: 0 });
      engineRef.current?.setJoystickVector(0, 0);
    };

    stage.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    return () => {
      stage.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      stickPointerIdRef.current = null;
      setStickOrigin(null);
      setKnobOffset({ x: 0, y: 0 });
      engineRef.current?.setJoystickVector(0, 0);
    };
  }, [showMovementControls]);

  const handleEmote = useCallback((emote: VillageEmote) => {
    if ((!gameCode && !sandboxMode) || cooldown) return;
    soundEngine.playClick();
    triggerHaptic(12);
    if (sandboxMode || window.location.pathname === "/art-preview") {
      villageEvents.emitEmote({ playerId: localPlayerId, emote, sentAt: Date.now() });
    } else {
      gameActions.villageEmote({ gameCode, emote });
    }
    setCooldown(true);
    setEmoteOpen(false);
    if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = setTimeout(() => setCooldown(false), 600);
  }, [gameCode, cooldown, localPlayerId, sandboxMode]);

  return (
    <div className="vc-root">
      <div ref={hostRef} className="vc-stage" />

      {showMovementControls && (
        <div className="vc-controls">
          {stickOrigin && (
            <div
              className="vc-joystick vc-joystick--active"
              style={{ left: stickOrigin.x, top: stickOrigin.y }}
              role="application"
              aria-label="Move joystick"
            >
              <div className="vc-joystick-ring" />
              <div
                className="vc-joystick-knob"
                style={{ transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)` }}
              />
            </div>
          )}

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
                  {nearestTarget
                    ? nearestTarget.actionLabel
                    : mode === "vote"
                      ? "WALK TO ACCUSE"
                      : mode === "role"
                        ? "WALK TO CARD TABLE"
                        : "WALK TO TARGET"}
                </span>
                {nearestTarget && <span className="vc-night-action-key">TAP / E</span>}
              </button>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        className={`vc-sound-btn${allMuted ? " vc-sound-btn--muted" : ""}`}
        onClick={() => {
          soundEngine.playClick();
          setAudioOpen((open) => !open);
        }}
        aria-label="Audio settings"
        title="Audio settings"
      >
        {allMuted ? <VolumeX size={16} strokeWidth={1.8} /> : <Volume2 size={16} strokeWidth={1.8} />}
      </button>

      {audioOpen && <AudioSettingsPopover onClose={() => setAudioOpen(false)} />}

      {showMovementControls && (
        <div className="vc-hint">
          {showContextAction
            ? mode === "vote"
              ? "TAP A SUSPECT OR WALK · E TO VOTE"
              : mode === "role"
                ? "TAP THE GLOWING CARD TABLE OR WALK · E TO DRAW"
                : "TAP ANY GLOWING TARGET OR WALK · E TO ACT"
            : "TAP TO WALK · WASD"}
        </div>
      )}
    </div>
  );
}

export default VillageCanvas;
