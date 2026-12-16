import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { Radio, Trophy } from 'lucide-react';
import type { Broadcast, Match, Settings } from '../../../../shared/schema';
import { clockSeconds, clockText, overs, rate } from '../../../../shared/scoring';
import { Brand } from '../shared/Brand';
function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}
export function teamScore(m: Match, index: number) {
  if (
    m.provider === 'espn' &&
    m.sport !== 'tennis' &&
    m.sport !== 'f1' &&
    m.teams[index].scoreText === undefined
  )
    return '—';
  if (m.data.kind === 'cricket') {
    if (m.provider === 'espn' && m.teams[index].scoreText)
      return m.teams[index].scoreText!.split(' (')[0];
    return `${m.data.runs[index]}/${m.data.wickets[index]}`;
  }
  if (m.data.kind === 'tennis') return String(m.data.sets[index]);
  return String(m.teams[index].score);
}
function TeamMark({ team, logos }: { team: Match['teams'][0]; logos: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="team-mark" style={{ '--team-color': team.color } as CSSProperties}>
      {logos && team.logo && !failed ? (
        <img src={team.logo} onError={() => setFailed(true)} alt="" />
      ) : (
        <span>{team.short.slice(0, 3).toUpperCase()}</span>
      )}
    </div>
  );
}
export function CricketScoreboard({ match, settings }: { match: Match; settings: Settings }) {
  const d = match.data;
  if (d.kind !== 'cricket') return null;
  const t = d.batting;
  const needed = d.target !== null ? Math.max(0, d.target - d.runs[t]) : null;
  const left = d.maxBalls !== null ? Math.max(0, d.maxBalls - d.balls[t]) : null;
  return (
    <>
      {settings.statistics && d.known && (
        <div className="broadcast-stats">
          <Stat label="Current run rate" value={rate(d.runs[t], d.balls[t])} />
          <Stat
            label="Innings"
            value={`${d.innings}${d.innings === 1 ? 'st' : d.innings === 2 ? 'nd' : d.innings === 3 ? 'rd' : 'th'}`}
          />
          {d.target !== null && <Stat label="Target" value={d.target} />}
          <Stat
            label={needed !== null ? 'Runs required' : 'Partnership'}
            value={needed ?? d.partnership ?? '—'}
          />
          {left !== null && <Stat label="Balls remaining" value={left} />}
          <Stat
            label="Required rate"
            value={needed !== null && left !== null ? rate(needed, left) : '—'}
          />
        </div>
      )}
      <div className="cricket-bottom">
        {settings.players && d.batters.some((b) => b.name) && (
          <div className="batters">
            <div className="table-head">
              <span>AT THE CREASE</span>
              <span>R</span>
              <span>B</span>
              <span>SR</span>
            </div>
            {d.batters
              .filter((b) => b.name)
              .map((b, i) => (
                <div className="batter-row" key={i}>
                  <span>
                    {b.name}
                    {i === d.striker && <i className="striker" />}
                  </span>
                  <b>{b.runs}</b>
                  <span>{b.balls}</span>
                  <span>{b.balls ? ((b.runs / b.balls) * 100).toFixed(1) : '—'}</span>
                </div>
              ))}
          </div>
        )}
        <div className="delivery-panel">
          {settings.players && d.bowler && (
            <div className="bowler-line">
              <span>BOWLING</span>
              <b>{d.bowler}</b>
              <strong>{d.bowlerFigures}</strong>
            </div>
          )}
          {settings.events && d.recent.length > 0 && (
            <>
              <div className="eyebrow">RECENT DELIVERIES</div>
              <div className="deliveries">
                {d.recent.slice(-8).map((b, i) => (
                  <span key={i} className={`ball ball-${b}`}>
                    {b === '0' ? '•' : b}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="broadcast-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
export function FootballScoreboard({
  match,
  settings,
  now,
}: {
  match: Match;
  settings: Settings;
  now: number;
}) {
  const d = match.data;
  if (d.kind !== 'football') return null;
  return (
    <>
      <div className="sport-clock">
        {clockText(clockSeconds(d, false, now))}
        <span>{d.phase}</span>
      </div>
      {settings.statistics && (
        <div className="football-stats">
          {(
            [
              ['Possession', d.possession],
              ['Shots', d.shots],
              ['On target', d.onTarget],
              ['Corners', d.corners],
              ['Yellow cards', d.yellow],
              ['Red cards', d.red],
            ] as [string, [number, number] | null][]
          )
            .filter(([, v]) => v)
            .map(([label, v]) => (
              <div key={label}>
                <strong>
                  {v![0]}
                  {label === 'Possession' ? '%' : ''}
                </strong>
                <span>{label}</span>
                <strong>
                  {v![1]}
                  {label === 'Possession' ? '%' : ''}
                </strong>
              </div>
            ))}
        </div>
      )}
    </>
  );
}
export function BasketballScoreboard({
  match,
  settings,
  now,
}: {
  match: Match;
  settings: Settings;
  now: number;
}) {
  const d = match.data;
  if (d.kind !== 'basketball') return null;
  return (
    <>
      <div className="sport-clock">
        {clockText(clockSeconds(d, true, now))}
        <span>QUARTER {d.quarter}</span>
      </div>
      {settings.statistics && d.periods[0].length > 0 && (
        <div className="period-scores">
          {match.teams.map((t, i) => (
            <div key={t.id}>
              <b>{t.short}</b>
              {d.periods[i].map((p, j) => (
                <span key={j}>
                  <small>Q{j + 1}</small>
                  {p}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
      {settings.players && d.leaders.length > 0 && (
        <p className="leader-line">{d.leaders.slice(0, 2).join('   •   ')}</p>
      )}
    </>
  );
}
export function TennisScoreboard({ match }: { match: Match }) {
  const d = match.data;
  if (d.kind !== 'tennis') return null;
  return (
    <div className="tennis-table">
      <div className="table-head">
        <span>PLAYER</span>
        <span>SETS</span>
        <span>GAMES</span>
        <span>POINTS</span>
      </div>
      {match.teams.map((t, i) => (
        <div className="tennis-row" key={t.id}>
          <b>
            {t.name} {d.serving === i && <i className="serve-dot" />}
            <small>{d.setScores[i].join('  /  ')}</small>
          </b>
          <strong>{d.sets[i]}</strong>
          <strong>{d.games[i]}</strong>
          <strong>{d.points[i]}</strong>
        </div>
      ))}
      <p>
        {d.tiebreak ? 'TIEBREAK' : ''}
        {d.duration ? ` · ${d.duration}` : ''}
      </p>
    </div>
  );
}
export function GenericScoreboard({ match, settings }: { match: Match; settings: Settings }) {
  const d = match.data;
  if (!['f1', 'american-football', 'hockey', 'baseball'].includes(d.kind)) return null;
  const g = d as Extract<
    Match['data'],
    { kind: 'f1' | 'american-football' | 'hockey' | 'baseball' }
  >;
  return (
    <>
      {g.kind === 'f1' ? (
        <div className="race-table">
          {g.standings.slice(0, 10).map((r, i) => (
            <div key={i}>
              <b>{String(r.position).padStart(2, '0')}</b>
              <span>{r.name}</span>
              <strong>{r.value}</strong>
            </div>
          ))}
        </div>
      ) : (
        <div className="sport-clock">
          {g.clock || g.period}
          <span>{g.clock ? g.period : ''}</span>
        </div>
      )}
      {settings.statistics && g.detail && <p className="leader-line">{g.detail}</p>}
    </>
  );
}
export function ScoreCanvas({
  state,
  preview = false,
  layout,
  transparent,
}: {
  state: Broadcast;
  preview?: boolean;
  layout?: Settings['layout'];
  transparent?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [factor, setFactor] = useState(1);
  const now = useClock();
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setFactor(Math.min(entry.contentRect.width / 1600, entry.contentRect.height / 900)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const m = state.match;
  const s = state.settings;
  const variant = layout ?? s.layout;
  const clear = transparent ?? s.transparent;
  const scoreNow = state.frozen ? (state.lastSuccess ?? now) : now - s.delay * 1000;
  return (
    <div
      ref={host}
      className={`canvas-host ${clear ? 'transparent' : ''}`}
      data-testid={preview ? 'preview' : 'broadcast-canvas'}
    >
      <div
        className={`broadcast-canvas layout-${variant} ${clear ? 'clear' : ''} ${preview ? 'is-preview' : ''}`}
        style={{ width: 1600, height: 900, transform: `translate(-50%,-50%) scale(${factor})` }}
      >
        {!state.visible && !preview ? null : !m ? (
          <div className="standby">
            <div className="standby-orbit">
              <div className="brand-mark" />
            </div>
            <div className="eyebrow">OFFSCRIPT BROADCAST STUDIO</div>
            <h2>
              Great games.
              <br />
              <span>Your commentary.</span>
            </h2>
            <p>
              {preview
                ? 'Select a match to build your broadcast.'
                : 'The next story is about to begin.'}
            </p>
            <div className="standby-tag">
              <Radio size={20} /> {preview ? 'PREVIEW STANDING BY' : 'BROADCAST STANDING BY'}
            </div>
          </div>
        ) : (
          <div
            className="score-design"
            style={
              {
                transform: `scale(${s.scale})`,
                '--color-home': s.colors[0],
                '--color-away': s.colors[1],
              } as CSSProperties
            }
          >
            <div className="score-head">
              {s.branding ? <Brand /> : <div />}
              <div className="competition">
                <Trophy size={24} />
                {m.competition}
              </div>
              <div className={`status-pill ${m.status}`}>
                {m.demo
                  ? 'DEMO'
                  : m.status === 'live'
                    ? '● LIVE'
                    : m.status === 'completed'
                      ? 'FINAL'
                      : 'UPCOMING'}
              </div>
            </div>
            <div className="score-meta">
              <span>
                {m.data.kind === 'cricket'
                  ? m.data.format
                  : m.sport.replace('-', ' ').toUpperCase()}
              </span>
              <span>{m.venue}</span>
            </div>
            {m.sport !== 'f1' && (
              <div className="teams-score">
                {m.teams.map((team, i) => (
                  <div className={`broadcast-team team-${i}`} key={team.id}>
                    <TeamMark team={{ ...team, color: s.colors[i] }} logos={s.logos} />
                    <div className="team-identity">
                      <span className="team-caption">
                        {m.data.kind === 'cricket'
                          ? m.data.batting === i
                            ? 'BATTING'
                            : 'BOWLING'
                          : i === 0
                            ? 'HOME'
                            : 'AWAY'}
                      </span>
                      <h2 className={team.name.length > 35 ? 'long-name' : ''}>{team.name}</h2>
                      <span className="team-short">{team.short}</span>
                    </div>
                    <div className="team-score-block">
                      <motion.strong
                        className={teamScore(m, i).length > 10 ? 'long-score' : ''}
                        key={teamScore(m, i)}
                        initial={{ opacity: 0.65 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.22 }}
                      >
                        {teamScore(m, i)}
                      </motion.strong>
                      {m.data.kind === 'cricket' && m.data.known && (
                        <span>
                          {overs(m.data.balls[i])}
                          {m.data.maxBalls ? ` / ${overs(m.data.maxBalls)}` : ''} OVERS
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                <span className="versus">VS</span>
              </div>
            )}
            <div className="score-detail">
              <CricketScoreboard match={m} settings={s} />
              <FootballScoreboard match={m} settings={s} now={scoreNow} />
              <BasketballScoreboard match={m} settings={s} now={scoreNow} />
              <TennisScoreboard match={m} />
              <GenericScoreboard match={m} settings={s} />
            </div>
            <div className="score-status">
              <span className="orange-dot" />
              {m.statusText}
              {state.delayed && <small>UPDATES DELAYED</small>}
              {state.frozen && <small>UPDATES PAUSED</small>}
            </div>
            {s.events && m.events.length > 0 && (
              <div className="score-events">{m.events.slice(-2).join('   •   ')}</div>
            )}
            <div className="score-footer">
              <span>
                {m.demo
                  ? 'DEMONSTRATION • SAMPLE SCORES'
                  : m.provider === 'manual'
                    ? 'OFFSCRIPT • OPERATOR SCORED'
                    : m.provider === 'openligadb'
                      ? 'Data from OpenLigaDB (www.openligadb.de), licensed under ODbL 1.0'
                      : 'Data: ESPN • Unofficial feed'}
              </span>
              {s.branding && <span>THE GAME. UNSCRIPTED.</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
