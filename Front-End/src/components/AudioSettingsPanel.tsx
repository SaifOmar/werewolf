import { useEffect, useState } from "react";
import { Flame, Music, Sparkles } from "lucide-react";
import { soundEngine, type AudioSettings } from "../utils/soundEngine";
import "./AudioSettingsPanel.css";

interface RowConfig {
  label: string;
  hint: string;
  enabledKey: "sfxEnabled" | "campfireEnabled" | "musicEnabled";
  volumeKey: "sfxVolume" | "campfireVolume" | "musicVolume";
  icon: "sfx" | "fire" | "music";
}

const ROWS: RowConfig[] = [
  { label: "VFX & SFX", hint: "Card flips, howls, chimes, clicks", enabledKey: "sfxEnabled", volumeKey: "sfxVolume", icon: "sfx" },
  { label: "CAMPFIRE", hint: "Village bonfire crackling", enabledKey: "campfireEnabled", volumeKey: "campfireVolume", icon: "fire" },
  { label: "MUSIC", hint: "Gothic night ambience", enabledKey: "musicEnabled", volumeKey: "musicVolume", icon: "music" },
];

export function AudioSettingsControls() {
  const [settings, setSettings] = useState<AudioSettings>(() => soundEngine.getSettings());

  useEffect(() => soundEngine.subscribe(setSettings), []);

  const renderIcon = (kind: RowConfig["icon"]) => {
    if (kind === "fire") return <Flame size={14} strokeWidth={1.8} />;
    if (kind === "music") return <Music size={14} strokeWidth={1.8} />;
    return <Sparkles size={14} strokeWidth={1.8} />;
  };

  return (
    <div className="as-list">
      {ROWS.map((row) => {
        const enabled = settings[row.enabledKey];
        const volume = settings[row.volumeKey];
        return (
          <div key={row.enabledKey} className="as-row">
            <div className="as-row-top">
              <div className="as-row-label-wrap">
                <span className="as-icon">{renderIcon(row.icon)}</span>
                <div>
                  <span className="as-label">{row.label}</span>
                  <span className="as-hint">{row.hint}</span>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                className={`as-switch${enabled ? " as-switch--on" : ""}`}
                onClick={() => {
                  soundEngine.updateSettings({ [row.enabledKey]: !enabled });
                  if (row.enabledKey === "sfxEnabled" && !enabled) {
                    soundEngine.playClick();
                  }
                }}
              >
                <span className="as-switch-thumb" />
              </button>
            </div>
            <div className={`as-slider-row${enabled ? "" : " as-slider-row--disabled"}`}>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                disabled={!enabled}
                aria-label={`${row.label} volume`}
                className="as-slider"
                onChange={(e) => {
                  soundEngine.updateSettings({ [row.volumeKey]: Number(e.target.value) / 100 });
                }}
              />
              <span className="as-pct">{Math.round(volume * 100)}%</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface PopoverProps {
  onClose: () => void;
}

export function AudioSettingsPopover({ onClose }: PopoverProps) {
  return (
    <div className="as-popover" onClick={(e) => e.stopPropagation()}>
      <div className="as-popover-head">
        <span className="as-popover-title">AUDIO SETTINGS</span>
        <button type="button" className="as-popover-close" onClick={onClose} aria-label="Close audio settings">
          ✕
        </button>
      </div>
      <AudioSettingsControls />
    </div>
  );
}
