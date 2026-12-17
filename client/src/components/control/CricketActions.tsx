import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { Cricket, Match, Action } from '../../../../shared/schema';
import { isTest } from '../../../../shared/cricket';

const buttons = {
  '0': 'Dot',
  '1': 'Run',
  '2': 'Runs',
  '3': 'Runs',
  '4': 'Four',
  '6': 'Six',
  W: 'Wicket',
  Wd: 'Wide',
  Nb: 'No-ball',
  B: 'Byes',
  Lb: 'Leg byes',
};
type Outcome = keyof typeof buttons;
export function CricketActions({
  m,
  d,
  disabled,
  send,
}: {
  m: Match;
  d: Cricket;
  disabled: boolean;
  send: (a: Action) => void;
}) {
  const [choice, setChoice] = useState<Outcome | 'innings'>();
  const next = choice === 'innings';
  const byes = choice === 'Lb' || choice === 'B';
  const wicket = choice === 'W';
  const title = !choice ? '' : next ? 'Start next innings' : buttons[choice];
  const [superOver, setSuperOver] = useState(false);
  const close = () => {
    setChoice(undefined);
    setSuperOver(false);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const count = (key: string) => (form.get(key) ? Number(form.get(key)) : null);
    if (!choice) return;
    if (choice === 'innings') {
      send({
        type: 'innings',
        batting: count('team') as 0 | 1,
        target: count('target'),
        maxBalls: count('limit'),
        superOver,
        followOn: form.has('followOn'),
        declared: form.has('declared'),
      });
    } else {
      send({
        type: 'ball',
        outcome: choice,
        additional: count('runs') ?? 0,
        source: (form.get('source') ?? 'bat') as 'bat' | 'byes' | 'leg byes',
        ...(wicket
          ? {
              dismissed: count('dismissed') as 0 | 1,
              credited: form.get('credit') === 'yes',
              incoming: String(form.get('incoming') ?? '').trim(),
            }
          : {}),
      });
    }
    close();
  };
  return (
    <>
      {(Object.keys(buttons) as Outcome[]).map((o) => (
        <button
          key={o}
          disabled={disabled}
          className={'quick-score ball-' + o}
          onClick={() => (/^\d$/.test(o) ? send({ type: 'ball', outcome: o }) : setChoice(o))}
        >
          <b>{o === '0' ? '•' : o}</b>
          <span>{buttons[o]}</span>
        </button>
      ))}
      <button disabled={disabled} className="quick-score" onClick={() => setChoice('innings')}>
        <b>→</b>
        <span>Innings</span>
      </button>
      {choice &&
        createPortal(
          <div className="modal-backdrop">
            <form
              role="dialog"
              aria-label={title}
              className="editor-modal cricket-dialog"
              onSubmit={submit}
            >
              <div className="modal-header">
                <h2>{title}</h2>
                <button type="button" className="icon-button" onClick={close} aria-label="Cancel">
                  <X size={20} />
                </button>
              </div>
              <div className="editor-body">
                <section className="editor-section">
                  <div className="editor-grid">
                    {next ? (
                      <>
                        <label>
                          Batting team
                          <select name="team" defaultValue={1 - d.batting}>
                            {m.teams.map((t, i) => (
                              <option key={i} value={i}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Innings type
                          <select
                            value={superOver ? 'super' : 'regular'}
                            onChange={(e) => setSuperOver(e.target.value === 'super')}
                          >
                            <option value="regular">Regular</option>
                            <option value="super">Super over</option>
                          </select>
                        </label>
                        <label>
                          Target (blank if none)
                          <input
                            name="target"
                            type="number"
                            min="1"
                            required={
                              (!isTest(d) && !superOver && d.innings === 1) ||
                              (isTest(d) && d.innings === 3)
                            }
                          />
                        </label>
                        <label>
                          Ball limit
                          <input
                            name="limit"
                            type="number"
                            min="1"
                            key={String(superOver)}
                            defaultValue={superOver ? 6 : (d.maxBalls ?? '')}
                            readOnly={superOver}
                            required={!isTest(d)}
                          />
                        </label>
                        {isTest(d) && (
                          <>
                            <label>
                              Declaration ends this innings
                              <input type="checkbox" name="declared" />
                            </label>
                            <label>
                              Enforce follow-on
                              <input type="checkbox" name="followOn" />
                            </label>
                          </>
                        )}
                        <p className="span-two helper">
                          Archives the current score and clears active players. Enter the new
                          batters and bowler in Edit details.
                        </p>
                      </>
                    ) : (
                      <>
                        <label>
                          {byes
                            ? 'Runs completed'
                            : wicket
                              ? 'Completed runs before dismissal'
                              : 'Additional runs beyond penalty'}
                          <input
                            type="number"
                            min={byes ? 1 : 0}
                            max="9"
                            name="runs"
                            required
                            defaultValue={byes ? '' : 0}
                          />
                        </label>
                        {(choice === 'Nb' || wicket) && (
                          <label>
                            Run source
                            <select name="source" required>
                              <option value="bat">Bat</option>
                              <option value="byes">Byes</option>
                              <option value="leg byes">Leg byes</option>
                            </select>
                          </label>
                        )}
                        {wicket && (
                          <>
                            <label>
                              Dismissed batter
                              <select name="dismissed" defaultValue="" required>
                                <option value="" disabled>
                                  Choose batter
                                </option>
                                {d.batters.map((b, i) => (
                                  <option key={i} value={i}>
                                    {b.name || 'Batter ' + (i + 1)}
                                    {d.striker === i ? ' (striker)' : ''}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              Credit bowler
                              <select name="credit" defaultValue="" required>
                                <option value="" disabled>
                                  Choose credit
                                </option>
                                <option value="yes">Yes</option>
                                <option value="no">No (e.g. run out)</option>
                              </select>
                            </label>
                            <label>
                              Incoming batter, if known
                              <input name="incoming" maxLength={90} />
                            </label>
                            <p className="span-two helper">
                              For a legal delivery only. Use Edit details for a dismissal on a wide
                              or no-ball, crossing during a run-out, or penalty runs.
                            </p>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </section>
              </div>
              <div className="modal-footer">
                <button className="button secondary" type="button" onClick={close}>
                  Cancel
                </button>
                <button className="button primary" disabled={disabled}>
                  {next ? 'Start innings' : 'Record ball'}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
