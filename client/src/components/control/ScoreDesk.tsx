import { Pencil, Undo2, Play, Pause, MousePointer2, Zap } from 'lucide-react';
import type { Action, Control } from '../../../../shared/schema';
export function ScoreDesk({
  control,
  disabled,
  onAction,
  onUndo,
  onEdit,
  onMode,
}: {
  control: Control;
  disabled: boolean;
  onAction: (a: Action) => void;
  onUndo: () => void;
  onEdit: () => void;
  onMode: (mode: Control['settings']['mode']) => void;
}) {
  const m = control.draft;
  const manual = control.settings.mode !== 'auto';
  return (
    <section className="panel score-desk">
      <div className="panel-heading">
        <div>
          <Zap size={15} />
          <h2>Score desk</h2>
          {control.overrides.length > 0 && (
            <span className="override-badge">{control.overrides.length} overrides</span>
          )}
        </div>
        <div className="mode-tabs">
          {(['auto', 'manual', 'hybrid'] as const).map((mode) => (
            <button
              key={mode}
              className={control.settings.mode === mode ? 'active' : ''}
              disabled={disabled}
              onClick={() => onMode(mode)}
            >
              {mode === 'auto' ? 'Automatic' : mode === 'hybrid' ? 'Overrides' : 'Manual'}
            </button>
          ))}
        </div>
      </div>
      {!m ? (
        <div className="desk-empty">
          <MousePointer2 size={18} />
          <span>Your match controls will appear here.</span>
        </div>
      ) : !manual ? (
        <div className="auto-message">
          <span className="auto-icon">
            <Zap size={20} />
          </span>
          <div>
            <b>Let the live feed do the scoring.</b>
            <span>Switch to Manual or Overrides to take control.</span>
          </div>
          <button className="button small secondary" onClick={() => onMode('hybrid')}>
            Take control
          </button>
        </div>
      ) : (
        <div className="manual-desk">
          <div className="quick-actions">
            {m.data.kind === 'cricket' ? (
              (['0', '1', '2', '3', '4', '6', 'W', 'Wd', 'Nb'] as const).map((outcome) => (
                <button
                  disabled={disabled}
                  key={outcome}
                  className={`quick-score ball-${outcome}`}
                  onClick={() => onAction({ type: 'ball', outcome })}
                >
                  <b>{outcome === '0' ? '•' : outcome}</b>
                  <span>
                    {outcome === '0'
                      ? 'Dot'
                      : outcome === 'W'
                        ? 'Wicket'
                        : outcome === 'Wd'
                          ? 'Wide'
                          : outcome === 'Nb'
                            ? 'No-ball'
                            : outcome === '4'
                              ? 'Four'
                              : outcome === '6'
                                ? 'Six'
                                : 'Run' + (outcome === '1' ? '' : 's')}
                  </span>
                </button>
              ))
            ) : m.data.kind === 'tennis' || m.data.kind === 'f1' ? (
              <div className="sport-editor-prompt">
                <b>
                  {m.data.kind === 'tennis' ? 'Points, games & sets' : 'Race positions & lap times'}
                </b>
                <span>Use the detailed editor to update this match.</span>
              </div>
            ) : (
              m.teams.map((t, i) => (
                <div className="team-quick" key={i}>
                  <span>{t.short}</span>
                  {(m.sport === 'basketball' ? [-1, 1, 2, 3] : [-1, 1]).map((amount) => (
                    <button
                      key={amount}
                      disabled={disabled}
                      onClick={() => onAction({ type: 'score', team: i as 0 | 1, amount })}
                    >
                      {amount > 0 ? '+' : ''}
                      {amount}
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>
          <div className="desk-bottom">
            <span>Preview only • Publish to send scores live</span>
            <div>
              {(m.data.kind === 'football' || m.data.kind === 'basketball') && (
                <button
                  disabled={disabled}
                  onClick={() =>
                    onAction({ type: 'clock', running: !('running' in m.data && m.data.running) })
                  }
                >
                  {m.data.running ? <Pause size={13} /> : <Play size={13} />}Clock
                </button>
              )}
              <button disabled={!control.undoCount || disabled} onClick={onUndo}>
                <Undo2 size={13} />
                Undo
              </button>
              <button disabled={disabled} onClick={onEdit}>
                <Pencil size={13} />
                Edit details
              </button>
            </div>
          </div>
        </div>
      )}
      {control.settings.mode === 'hybrid' && control.overrides.length > 0 && (
        <div className="override-strip">
          <span>LOCKED GROUPS</span>
          {control.overrides.map((key) => (
            <b key={key}>{key}</b>
          ))}
        </div>
      )}
    </section>
  );
}
