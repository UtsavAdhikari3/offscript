import { type Settings } from '../../../../shared/schema';
import {
  SlidersHorizontal,
  Monitor,
  RectangleHorizontal,
  PanelBottom,
  Info,
  Timer,
  Palette,
} from 'lucide-react';
export function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      className="toggle-row"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span>{label}</span>
      <span className={`switch ${checked ? 'on' : ''}`}>
        <i />
      </span>
    </button>
  );
}
export function DisplaySettings({
  settings: s,
  change,
  disabled,
}: {
  settings: Settings;
  change: (patch: Partial<Settings>) => void;
  disabled: boolean;
}) {
  return (
    <section className="panel settings-panel">
      <div className="panel-heading">
        <div>
          <SlidersHorizontal size={16} />
          <h2>Broadcast settings</h2>
        </div>
        <span className="tiny-tag">PREVIEW</span>
      </div>
      <div className="settings-scroll">
        <div className="settings-group">
          <div className="section-label">
            <Monitor size={13} />
            LAYOUT
          </div>
          <div className="layout-options">
            {(
              [
                ['full', 'Full', Monitor],
                ['compact', 'Compact', RectangleHorizontal],
                ['lower-third', 'Lower third', PanelBottom],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                disabled={disabled}
                key={value}
                onClick={() => change({ layout: value })}
                className={s.layout === value ? 'active' : ''}
              >
                <Icon size={25} strokeWidth={1.4} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <Toggle
            label="Transparent background"
            checked={s.transparent}
            onChange={(v) => change({ transparent: v })}
            disabled={disabled}
          />
          <div className="range-label">
            <span>Scoreboard scale</span>
            <b>{Math.round(s.scale * 100)}%</b>
          </div>
          <input
            aria-label="Scoreboard scale"
            type="range"
            min="50"
            max="100"
            defaultValue={s.scale * 100}
            key={s.scale}
            onPointerUp={(e) => change({ scale: Number(e.currentTarget.value) / 100 })}
            onKeyUp={(e) => change({ scale: Number(e.currentTarget.value) / 100 })}
            disabled={disabled}
          />
        </div>
        <div className="settings-group">
          <div className="section-label">
            <Palette size={13} />
            TEAM ACCENTS
          </div>
          <div className="color-fields">
            {s.colors.map((color, i) => (
              <label key={i}>
                <input
                  aria-label={i === 0 ? 'Home team color' : 'Away team color'}
                  type="color"
                  value={color}
                  disabled={disabled}
                  onChange={(e) => {
                    const next = [...s.colors] as [string, string];
                    next[i] = e.target.value;
                    change({ colors: next });
                  }}
                />
                <span>
                  {i === 0 ? 'Home' : 'Away'}
                  <small>{color.toUpperCase()}</small>
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="settings-group">
          <div className="section-label">ON-SCREEN ELEMENTS</div>
          {(
            [
              ['logos', 'Team logos'],
              ['statistics', 'Match statistics'],
              ['players', 'Player statistics'],
              ['events', 'Recent events'],
              ['branding', 'OffScript branding'],
            ] as const
          ).map(([key, label]) => (
            <Toggle
              key={key}
              label={label}
              checked={s[key]}
              disabled={disabled}
              onChange={(value) => change({ [key]: value })}
            />
          ))}
        </div>
        <div className="settings-group">
          <div className="section-label">
            <Timer size={13} />
            STREAM SYNCHRONIZATION
          </div>
          <div className="range-label">
            <span>Broadcast delay</span>
            <b>{s.delay}s</b>
          </div>
          <input
            type="range"
            aria-label="Stream delay"
            min="0"
            max="180"
            defaultValue={s.delay}
            key={s.delay}
            onPointerUp={(e) => change({ delay: Number(e.currentTarget.value) })}
            onKeyUp={(e) => change({ delay: Number(e.currentTarget.value) })}
          />
          <div className="range-endpoints">
            <span>Real time</span>
            <span>180 seconds</span>
          </div>
          <p className="helper">Match your scoreboard to the action on your stream.</p>
        </div>
        <div className="settings-group">
          <div className="section-label">DATA UPDATES</div>
          <Toggle
            label="Automatic updates"
            checked={s.autoUpdate}
            onChange={(v) => change({ autoUpdate: v })}
            disabled={disabled}
          />
          <label className="interval-field">
            Refresh interval
            <select
              aria-label="Refresh interval"
              value={s.interval}
              onChange={(e) => change({ interval: Number(e.target.value) })}
            >
              {[15, 30, 60, 120, 300].map((n) => (
                <option key={n} value={n}>
                  {n} seconds
                </option>
              ))}
            </select>
          </label>
          <p className="helper">Provider limits apply. Upcoming matches refresh less often.</p>
        </div>
      </div>
      <div className="settings-note">
        <Info size={14} />
        <span>Settings go live when you publish.</span>
      </div>
    </section>
  );
}
