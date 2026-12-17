import { useState, type ReactNode } from 'react';
import { X, Save } from 'lucide-react';
import { matchSchema, type Match } from '../../../../shared/schema';
import { overs, parseOvers } from '../../../../shared/scoring';
import { formatLimit } from '../../../../shared/cricket';
type FieldProps = {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  min?: number;
  max?: number;
};
function Field({ label, value, onChange, type = 'text', min, max }: FieldProps) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        type={type}
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="editor-section">
      <h3>{title}</h3>
      <div className="editor-grid">{children}</div>
    </section>
  );
}
export function ManualEditor({
  match,
  onClose,
  onSave,
  busy,
}: {
  match: Match;
  onClose: () => void;
  onSave: (m: Match) => Promise<boolean | undefined>;
  busy: boolean;
}) {
  const [m, setM] = useState(() => structuredClone(match));
  const [error, setError] = useState('');
  const d = m.data;
  const update = (fn: (next: Match) => void) =>
    setM((old) => {
      const next = structuredClone(old);
      fn(next);
      return next;
    });
  const data = (key: string, value: unknown) =>
    update((next) => {
      (next.data as any)[key] = value;
    });
  const pair = (key: string, index: number, value: unknown) =>
    update((next) => {
      (next.data as any)[key][index] = value;
    });
  const num = (label: string, value: number, set: (n: number) => void, max = 100000) => (
    <Field
      label={label}
      value={value}
      type="number"
      min={0}
      max={max}
      onChange={(v) => set(Number(v))}
    />
  );
  const save = async () => {
    const result = matchSchema.safeParse(m);
    if (!result.success) {
      setError(result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
      return;
    }
    const next = result.data.data;
    if (next.kind === 'cricket' && match.data.kind === 'cricket') {
      const old = match.data;
      const changed = (
        [
          'runs',
          'balls',
          'wickets',
          'batting',
          'innings',
          'maxBalls',
          'target',
          'format',
          'recent',
          'superOver',
        ] as const
      ).some((k) => JSON.stringify(old[k]) !== JSON.stringify(next[k]));
      if (changed) {
        next.crr =
          next.rrr =
          next.lead =
          next.overRuns =
          next.overConceded =
          next.deliveryId =
            undefined;
        next.cards = next.cards?.filter((c) => c.innings < next.innings);
      }
      next.recent = next.recent.filter(Boolean);
      if (next.bowler !== old.bowler) {
        next.overConceded = undefined;
        next.nextBowler = false;
      }
      if (next.superOver) next.maxBalls = 6;
      if (next.maxBalls != null && next.maxBalls < next.balls[next.batting]) {
        setError('The ball limit is below the current legal ball count.');
        return;
      }
    }
    if (await onSave(result.data)) onClose();
  };
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="editor-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
      >
        <div className="modal-header">
          <div>
            <div className="eyebrow">MANUAL SCORE DESK</div>
            <h2 id="editor-title">Edit match details</h2>
          </div>
          <button className="icon-button" aria-label="Close editor" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="editor-body">
          <Section title="Match information">
            <Field
              label="Competition name"
              value={m.competition}
              onChange={(v) => update((n) => (n.competition = v))}
            />
            <Field label="Venue" value={m.venue} onChange={(v) => update((n) => (n.venue = v))} />
            {m.teams.map((t, i) => (
              <Field
                key={i}
                label={
                  d.kind === 'tennis'
                    ? `Player ${i + 1} name`
                    : i === 0
                      ? 'Home team name'
                      : 'Away team name'
                }
                value={t.name}
                onChange={(v) =>
                  update((n) => {
                    n.teams[i].name = v;
                    n.teams[i].short = v.slice(0, 3).toUpperCase();
                    n.name = n.teams.map((t) => t.name).join(' vs ');
                  })
                }
              />
            ))}
            <label>
              Match status
              <select
                aria-label="Match status"
                value={m.status}
                onChange={(e) => update((n) => (n.status = e.target.value as Match['status']))}
              >
                <option value="upcoming">Upcoming</option>
                <option value="live">Live</option>
                <option value="completed">Completed</option>
              </select>
            </label>
            <Field
              label="Status / match result"
              value={m.statusText}
              onChange={(v) => update((n) => (n.statusText = v))}
            />
          </Section>
          {d.kind === 'cricket' && (
            <>
              <Section title="Innings & score">
                <label>
                  Match format
                  <input
                    list="formats"
                    aria-label="Match format"
                    value={d.format}
                    onChange={(e) => {
                      data('format', e.target.value);
                      data('maxBalls', formatLimit(e.target.value));
                    }}
                  />
                  <datalist id="formats">
                    {['T10', 'T20', 'ODI', 'Test'].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </datalist>
                </label>
                {num('Current innings', d.innings, (v) => data('innings', v), 100)}
                {!d.known && (
                  <label>
                    Confirm batting team and totals
                    <select value="unknown" onChange={() => data('known', true)}>
                      <option value="unknown">Unavailable</option>
                      <option value="confirm">Use entered totals</option>
                    </select>
                  </label>
                )}
                <label>
                  Batting team
                  <select
                    aria-label="Batting team"
                    value={d.batting}
                    onChange={(e) => data('batting', Number(e.target.value))}
                  >
                    {m.teams.map((t, i) => (
                      <option key={i} value={i}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Field
                  label="Target (blank if none)"
                  value={d.target ?? ''}
                  type="number"
                  min={0}
                  onChange={(v) => data('target', v === '' ? null : Number(v))}
                />
                <Field
                  label="Innings ball limit (blank for Test)"
                  value={d.maxBalls ?? ''}
                  type="number"
                  min={0}
                  onChange={(v) => data('maxBalls', v === '' ? null : Number(v))}
                />
                <Field
                  label="Extras"
                  type="number"
                  min={0}
                  value={d.extrasUnknown ? '' : d.extras}
                  onChange={(v) => {
                    data('extrasUnknown', v === '');
                    data('extras', Number(v));
                  }}
                />
                {m.teams.map((t, i) => (
                  <div className="team-edit-fields" key={i}>
                    <h4>{t.name}</h4>
                    {num(`${i === 0 ? 'Home' : 'Away'} runs`, d.runs[i], (v) => {
                      pair('runs', i, v);
                      update((n) => {
                        n.teams[i].score = v;
                        delete n.teams[i].scoreText;
                      });
                    })}
                    {num(
                      `${i === 0 ? 'Home' : 'Away'} wickets`,
                      d.wickets[i],
                      (v) => pair('wickets', i, v),
                      10,
                    )}
                    {num(`${i === 0 ? 'Home' : 'Away'} legal balls`, d.balls[i], (v) =>
                      pair('balls', i, v),
                    )}
                    <small>{overs(d.balls[i])} overs</small>
                  </div>
                ))}
              </Section>
              <Section title="Match conditions">
                {(
                  [
                    ['phase', 'Phase / break'],
                    ['session', 'Day and session'],
                    ['toss', 'Toss'],
                    ['lastWicket', 'Last wicket'],
                    ['matchNumber', 'Match number'],
                    ['powerplay', 'Powerplay'],
                  ] as const
                ).map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    value={d[key] ?? ''}
                    onChange={(v) => data(key, v)}
                  />
                ))}
                {(
                  [
                    ['revised', 'DLS revised target'],
                    ['reduced', 'Reduced overs'],
                    ['superOver', 'Super over'],
                    ['followOn', 'Follow-on'],
                    ['declared', 'Declared'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <select
                      value={String(!!d[key])}
                      onChange={(e) => data(key, e.target.value === 'true')}
                    >
                      <option value="false">No</option>
                      <option value="true">Yes</option>
                    </select>
                  </label>
                ))}
              </Section>
              <Section title="Players & deliveries">
                {d.batters.map((b, i) => (
                  <div className="team-edit-fields" key={i}>
                    <Field
                      label={`Batter ${i + 1} name`}
                      value={b.name}
                      onChange={(v) => pair('batters', i, { ...b, name: v })}
                    />
                    {num(`Batter ${i + 1} runs`, b.runs, (v) =>
                      pair('batters', i, { ...b, runs: v }),
                    )}
                    {num(`Batter ${i + 1} balls`, b.balls, (v) =>
                      pair('batters', i, { ...b, balls: v }),
                    )}
                    {(['fours', 'sixes'] as const).map((key) => (
                      <Field
                        key={key}
                        label={'Batter ' + (i + 1) + ' ' + key}
                        type="number"
                        min={0}
                        value={b[key] ?? ''}
                        onChange={(v) =>
                          pair('batters', i, { ...b, [key]: v === '' ? undefined : Number(v) })
                        }
                      />
                    ))}
                  </div>
                ))}
                <label>
                  Striker
                  <select
                    aria-label="Striker"
                    value={d.striker ?? ''}
                    onChange={(e) => data('striker', Number(e.target.value))}
                  >
                    <option value="" disabled>
                      Choose striker
                    </option>
                    <option value={0}>Batter 1</option>
                    <option value={1}>Batter 2</option>
                  </select>
                </label>
                <Field
                  label="Bowler name"
                  value={d.bowler}
                  onChange={(v) => {
                    data('bowler', v);
                    data('bowling', undefined);
                    data('bowlerFigures', '');
                  }}
                />
                {(['balls', 'maidens', 'conceded', 'wickets'] as const).map((key) => (
                  <Field
                    key={key}
                    label={'Bowler ' + (key === 'balls' ? 'legal balls' : key)}
                    type="number"
                    min={0}
                    value={d.bowling?.[key] ?? ''}
                    onChange={(v) => {
                      data('bowlerFigures', '');
                      data('bowling', { ...d.bowling, [key]: v === '' ? undefined : Number(v) });
                    }}
                  />
                ))}
                <Field
                  label="Bowling figures"
                  value={d.bowlerFigures}
                  onChange={(v) => {
                    data('bowlerFigures', v);
                    data('bowling', undefined);
                  }}
                />
                <Field
                  label="Partnership runs"
                  value={d.partnership ?? ''}
                  type="number"
                  onChange={(v) => data('partnership', v === '' ? null : Number(v))}
                />
                <Field
                  label="Recent balls (comma separated)"
                  value={d.recent.join(',')}
                  onChange={(v) =>
                    data(
                      'recent',
                      v
                        .split(',')
                        .map((s) => s.trim())
                        .slice(-24),
                    )
                  }
                />
                <p className="span-two helper">
                  Use 0, 1, 4, W, Wd, Nb+4, B2, Lb1 or 1+W. Enter bowling figures as text only if
                  separate statistics are unavailable. After each over, enter the next bowler and
                  their figures.
                </p>
              </Section>
            </>
          )}
          {d.kind === 'football' && (
            <Section title="Football score & statistics">
              {m.teams.map((t, i) => (
                <div className="team-edit-fields" key={i}>
                  <h4>{t.name}</h4>
                  {num(`${i === 0 ? 'Home' : 'Away'} goals`, t.score, (v) =>
                    update((n) => {
                      n.teams[i].score = v;
                      delete n.teams[i].scoreText;
                    }),
                  )}
                  {num(`${i === 0 ? 'Home' : 'Away'} yellow cards`, d.yellow[i], (v) =>
                    pair('yellow', i, v),
                  )}
                  {num(`${i === 0 ? 'Home' : 'Away'} red cards`, d.red[i], (v) =>
                    pair('red', i, v),
                  )}
                </div>
              ))}
              {num('Match minute', Math.floor(d.seconds / 60), (v) => {
                data('seconds', v * 60);
                data('clockAt', Date.now());
              })}
              <label>
                Match phase
                <select
                  aria-label="Match phase"
                  value={d.phase}
                  onChange={(e) => data('phase', e.target.value)}
                >
                  {[
                    'First half',
                    'Halftime',
                    'Second half',
                    'Extra time',
                    'Penalties',
                    'Full time',
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {(['possession', 'shots', 'onTarget', 'corners'] as const).map((key) => (
                <Field
                  key={key}
                  label={`${key} (home,away; blank if unknown)`}
                  value={d[key]?.join(',') ?? ''}
                  onChange={(v) => data(key, v === '' ? null : v.split(',').map(Number))}
                />
              ))}
            </Section>
          )}
          {d.kind === 'basketball' && (
            <Section title="Basketball score & clock">
              {m.teams.map((t, i) => (
                <div className="team-edit-fields" key={i}>
                  {num(`${i === 0 ? 'Home' : 'Away'} points`, t.score, (v) =>
                    update((n) => {
                      n.teams[i].score = v;
                      delete n.teams[i].scoreText;
                    }),
                  )}
                  <Field
                    label={`${i === 0 ? 'Home' : 'Away'} period scores (comma separated)`}
                    value={d.periods[i].join(',')}
                    onChange={(v) => pair('periods', i, v ? v.split(',').map(Number) : [])}
                  />
                </div>
              ))}
              {num('Quarter', d.quarter, (v) => data('quarter', v), 20)}
              {num('Clock seconds remaining', d.seconds, (v) => {
                data('seconds', v);
                data('clockAt', Date.now());
              })}
              <Field
                label="Leading player stats (comma separated)"
                value={d.leaders.join(',')}
                onChange={(v) => data('leaders', v ? v.split(',') : [])}
              />
            </Section>
          )}
          {d.kind === 'tennis' && (
            <Section title="Tennis score">
              {m.teams.map((t, i) => (
                <div className="team-edit-fields" key={i}>
                  <h4>{t.name}</h4>
                  <Field
                    label={`Player ${i + 1} points`}
                    value={d.points[i]}
                    onChange={(v) => pair('points', i, v)}
                  />
                  {num(`Player ${i + 1} games`, d.games[i], (v) => pair('games', i, v))}
                  {num(`Player ${i + 1} sets`, d.sets[i], (v) => pair('sets', i, v))}
                  <Field
                    label={`Player ${i + 1} set scores`}
                    value={d.setScores[i].join(',')}
                    onChange={(v) => pair('setScores', i, v ? v.split(',').map(Number) : [])}
                  />
                </div>
              ))}
              <label>
                Serving player
                <select
                  aria-label="Serving player"
                  value={d.serving ?? ''}
                  onChange={(e) =>
                    data('serving', e.target.value === '' ? null : Number(e.target.value))
                  }
                >
                  <option value="">Unknown</option>
                  {m.teams.map((t, i) => (
                    <option value={i} key={i}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tiebreak
                <select
                  aria-label="Tiebreak"
                  value={String(d.tiebreak)}
                  onChange={(e) => data('tiebreak', e.target.value === 'true')}
                >
                  <option value="false">No</option>
                  <option value="true">Yes</option>
                </select>
              </label>
              <Field
                label="Match duration"
                value={d.duration}
                onChange={(v) => data('duration', v)}
              />
            </Section>
          )}
          {(d.kind === 'f1' ||
            d.kind === 'american-football' ||
            d.kind === 'hockey' ||
            d.kind === 'baseball') && (
            <Section title="Score & sport details">
              {d.kind !== 'f1' &&
                m.teams.map((t, i) => (
                  <div key={i}>
                    {num(`${i === 0 ? 'Home' : 'Away'} score`, t.score, (v) =>
                      update((n) => {
                        n.teams[i].score = v;
                        delete n.teams[i].scoreText;
                      }),
                    )}
                  </div>
                ))}
              <Field
                label="Period / inning / race session"
                value={d.period}
                onChange={(v) => data('period', v)}
              />
              <Field label="Clock / lap" value={d.clock} onChange={(v) => data('clock', v)} />
              <Field
                label="Situation / detail"
                value={d.detail}
                onChange={(v) => data('detail', v)}
              />
              {d.kind === 'f1' && (
                <label className="span-two">
                  Race order: one driver per line (name | time or gap)
                  <textarea
                    aria-label="Race order"
                    rows={10}
                    value={d.standings.map((r) => `${r.name} | ${r.value}`).join('\n')}
                    onChange={(e) =>
                      data(
                        'standings',
                        e.target.value
                          .split('\n')
                          .slice(0, 30)
                          .map((line, i) => ({
                            position: i + 1,
                            name: line.split('|')[0].trim(),
                            value: line.split('|')[1]?.trim() ?? '',
                          })),
                      )
                    }
                  />
                </label>
              )}
            </Section>
          )}
          <Section title="Match events">
            <label className="span-two">
              One event per line
              <textarea
                aria-label="Match events"
                rows={4}
                value={m.events.join('\n')}
                onChange={(e) =>
                  update((n) => (n.events = e.target.value.split('\n').filter(Boolean).slice(-50)))
                }
              />
            </label>
          </Section>
        </div>
        <div className="modal-footer">
          <span className={error ? 'error-text' : 'helper'}>
            {error || 'Saved changes stay in preview until you publish.'}
          </span>
          <button className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={busy} onClick={save}>
            <Save size={16} />
            Save to preview
          </button>
        </div>
      </section>
    </div>
  );
}
