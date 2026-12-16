import { useEffect, useState } from "react";
import { allCards, backCardImage, characters } from "../characters";
import type { CardTableMode, SuspectTag } from "../village/types";
import { soundEngine } from "../utils/soundEngine";
import { triggerHaptic } from "../utils/haptics";
import "./NightRitualOverlays.css";

const getCardSrc = (roleName: string): string => {
  const key = roleName.toLowerCase();
  return allCards.find((c) => c.id === key)?.image || backCardImage;
};

const getRoleSummary = (roleName: string): { title: string; ability: string } => {
  const key = roleName.toLowerCase();
  const found = characters.find((c) => c.id === key);
  return {
    title: found?.title || roleName,
    ability: found?.ability || "Perform your secret night action.",
  };
};

const TAG_OPTIONS: Array<{ value: SuspectTag; label: string; cls: string }> = [
  { value: "sus", label: "SUS", cls: "nr-tag--sus" },
  { value: "wolf", label: "WOLF", cls: "nr-tag--wolf" },
  { value: "safe", label: "SAFE", cls: "nr-tag--safe" },
  { value: "joker", label: "JOKER", cls: "nr-tag--joker" },
];

interface CardTableRitualProps {
  mode: CardTableMode;
  groundCards: Array<{ id: string; label: string }>;
  onComplete: (selectedIds: string[]) => void;
  onCancel: () => void;
}

export function CardTableRitual({ mode, groundCards, onComplete, onCancel }: CardTableRitualProps) {
  const [picked, setPicked] = useState<string[]>([]);
  const requiredCount = mode === "seer" ? 2 : 1;

  const heading =
    mode === "seer"
      ? "PICK 2 CENTER CARDS"
      : mode === "drunk"
        ? "BLIND SWAP A CARD"
        : "PEEK A CENTER CARD";

  const subtext =
    mode === "seer"
      ? `${picked.length}/2 selected — tap any two cards on the altar`
      : mode === "drunk"
        ? "Choose one face-down card to take as your new identity"
        : "Tap any face-down card to spy on what's out of play";

  const handleCardTap = (cardId: string) => {
    if (picked.includes(cardId)) {
      soundEngine.playClick();
      setPicked((prev) => prev.filter((id) => id !== cardId));
      return;
    }
    if (picked.length >= requiredCount) return;
    soundEngine.playCardFlip();
    triggerHaptic(16);
    const next = [...picked, cardId];
    setPicked(next);
    if (next.length === requiredCount) {
      window.setTimeout(() => onComplete(next), 240);
    }
  };

  return (
    <div className="nr-overlay" onClick={onCancel}>
      <div className={`nr-table-modal nr-table-modal--${mode}`} onClick={(e) => e.stopPropagation()}>
        <div className="nr-table-head">
          <div>
            <span className="nr-kicker">CENTER CARD TABLE</span>
            <h3 className="nr-title">{heading}</h3>
          </div>
          <button type="button" className="nr-close" onClick={onCancel} aria-label="Close card table">
            ✕
          </button>
        </div>
        <p className="nr-sub">{subtext}</p>
        <div className="nr-fan">
          {groundCards.slice(0, 3).map((card, index) => {
            const pickIndex = picked.indexOf(card.id);
            const isPicked = pickIndex >= 0;
            const tilt = (index - 1) * 7;
            return (
              <button
                key={card.id}
                type="button"
                className={`nr-fan-card${isPicked ? " nr-fan-card--picked" : ""}`}
                style={{ "--tilt": `${tilt}deg` } as React.CSSProperties}
                onClick={() => handleCardTap(card.id)}
              >
                <img src={backCardImage} alt={card.label} className="nr-fan-img" />
                <span className="nr-fan-label">CARD {index + 1}</span>
                {isPicked && <span className="nr-fan-badge">{pickIndex + 1}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface RitualRevealOverlayProps {
  title: string;
  detail: string;
  revealedCards: string[];
  accentColor: number;
  onDismiss: () => void;
}

export function RitualRevealOverlay({
  title,
  detail,
  revealedCards,
  accentColor,
  onDismiss,
}: RitualRevealOverlayProps) {
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setFlipped(true);
      soundEngine.playCardFlip();
    }, 180);
    return () => window.clearTimeout(t);
  }, []);

  const accentHex = `#${accentColor.toString(16).padStart(6, "0")}`;

  return (
    <div className="nr-overlay nr-overlay--reveal" onClick={onDismiss}>
      <div
        className="nr-reveal-modal"
        style={{ "--nr-accent": accentHex } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="nr-kicker">NIGHT REVELATION</span>
        <h3 className="nr-reveal-title">{title}</h3>
        <div className="nr-reveal-cards">
          {revealedCards.map((role, idx) => (
            <div key={`${role}-${idx}`} className={`nr-flip-card${flipped ? " nr-flip-card--flipped" : ""}`}>
              <div className="nr-flip-inner">
                <div className="nr-flip-face nr-flip-face--front">
                  <img src={backCardImage} alt="Hidden card" className="nr-flip-img" />
                </div>
                <div className="nr-flip-face nr-flip-face--back">
                  <img src={getCardSrc(role)} alt={role} className="nr-flip-img" />
                </div>
              </div>
              <span className="nr-flip-caption">{role.toUpperCase()}</span>
            </div>
          ))}
        </div>
        <p className="nr-reveal-detail">{detail}</p>
        <button type="button" className="nr-dismiss-btn" onClick={onDismiss}>
          GOT IT
        </button>
      </div>
    </div>
  );
}

interface RoleCardPeekModalProps {
  roleName: string;
  onClose: () => void;
}

export function RoleCardPeekModal({ roleName, onClose }: RoleCardPeekModalProps) {
  const info = getRoleSummary(roleName);
  return (
    <div className="nr-overlay" onClick={onClose}>
      <div className="nr-peek-modal" onClick={(e) => e.stopPropagation()}>
        <div className="nr-table-head">
          <div>
            <span className="nr-kicker">YOUR SECRET IDENTITY</span>
            <h3 className="nr-title">{roleName.toUpperCase()}</h3>
          </div>
          <button type="button" className="nr-close" onClick={onClose} aria-label="Close card peek">
            ✕
          </button>
        </div>
        <div className="nr-peek-body">
          <img src={getCardSrc(roleName)} alt={roleName} className="nr-peek-img" />
          <div className="nr-peek-copy">
            <span className="nr-peek-subtitle">{info.title}</span>
            <p className="nr-peek-ability">{info.ability}</p>
          </div>
        </div>
        <button type="button" className="nr-dismiss-btn" onClick={onClose}>
          HIDE CARD
        </button>
      </div>
    </div>
  );
}

interface SuspectPinboardProps {
  players: Array<{ id: string; name: string }>;
  localPlayerId: string;
  suspectTags: Record<string, SuspectTag>;
  onSelectTag: (playerId: string, tag: SuspectTag | null) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function SuspectPinboard({
  players,
  localPlayerId,
  suspectTags,
  onSelectTag,
  onClearAll,
  onClose,
}: SuspectPinboardProps) {
  const others = players.filter((p) => p.id !== localPlayerId);
  const taggedCount = Object.keys(suspectTags).length;

  return (
    <div className="nr-pinboard" onClick={(e) => e.stopPropagation()}>
      <div className="nr-pinboard-head">
        <div>
          <span className="nr-kicker">PRIVATE HUNCHES</span>
          <h4 className="nr-pinboard-title">SUSPECT NOTES</h4>
        </div>
        <div className="nr-pinboard-actions">
          {taggedCount > 0 && (
            <button type="button" className="nr-pinboard-clear" onClick={onClearAll}>
              CLEAR
            </button>
          )}
          <button type="button" className="nr-close" onClick={onClose} aria-label="Close suspect notes">
            ✕
          </button>
        </div>
      </div>
      <p className="nr-pinboard-hint">Pick a mark for any villager. Tap again to clear.</p>
      <div className="nr-pinboard-list">
        {others.map((p) => {
          const currentTag = suspectTags[p.id] ?? null;
          return (
            <div key={p.id} className="nr-pinboard-row">
              <span className="nr-pinboard-name">{p.name}</span>
              <div className="nr-tag-picker">
                {TAG_OPTIONS.map((opt) => {
                  const active = currentTag === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`nr-tag nr-tag-btn${active ? ` ${opt.cls} nr-tag-btn--active` : " nr-tag--none"}`}
                      onClick={() => {
                        soundEngine.playClick();
                        triggerHaptic(10);
                        onSelectTag(p.id, active ? null : opt.value);
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
