import { memo, useRef, useState, useEffect, useLayoutEffect, type CSSProperties } from 'react';
import { MapPin, Mic, AudioLines, ChevronRight } from 'lucide-react';
import type { Broadcast, Cricket, Match, Settings } from '../../../../shared/schema';
import { deliveryOvers, rate, strikeRate } from '../../../../shared/cricket';
import { overs } from '../../../../shared/scoring';
import { Brand } from '../shared/Brand';
import {
  ballStyle,
  cameraFrames,
  context,
  highlight,
  oversText,
  phase,
  scoreText,
  stats,
} from './cricketDisplay';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/barlow/latin-700.css';
import '../../styles/cricket.css';

function Fit({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      if (el.isConnected)
        el.style.transform =
          'scaleX(' +
          Math.min(1, el.parentElement!.clientWidth / Math.max(el.offsetWidth, 1)) +
          ')';
    };
    fit();
    document.fonts.ready.then(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(el.parentElement!);
    return () => observer.disconnect();
  }, [children]);
  return (
    <span className="fit-line">
      <span ref={ref}>{children}</span>
    </span>
  );
}
function Name({ value }: { value: string }) {
  if (value.length <= 24) return <Fit>{value}</Fit>;
  const half = Math.floor(value.length / 2);
  const split = value.indexOf(' ', half - 5);
  const at = split < 0 || split > half + 6 ? half : split;
  return (
    <span className="c-wrap">
      <Fit>{value.slice(0, at)}</Fit>
      <Fit>{value.slice(at).trim()}</Fit>
    </span>
  );
}
function Pennant({ team, logos }: { team: Match['teams'][number]; logos: boolean }) {
  const [failed, setFailed] = useState(false);
  if (logos && team.logo?.startsWith('https://a.espncdn.com/') && !failed)
    return <img className="c-crest" alt="" src={team.logo} onError={() => setFailed(true)} />;
  const country = team.name.toLowerCase().replace(/ women$/, '');
  if (['nepal', 'india', 'italy', 'bangladesh', 'japan', 'england'].includes(country))
    return <img className="c-crest" alt="" src={'/flags/' + country + '.svg'} />;
  return (
    <div className="c-flag">
      <Fit>{team.short.slice(0, 5)}</Fit>
    </div>
  );
}
type Props = { m: Match; d: Cricket; s: Settings };
function Team({ m, d, s, i }: { i: number } & Props) {
  const team = m.teams[i],
    bat = i === d.batting,
    score = scoreText(m, d, i);
  const played = /^\d/.test(score);
  const earlier = d.cards
    ?.filter((c) => c.team === i && c.innings < d.innings)
    .slice(0, bat ? undefined : -1)
    .at(-1);
  const active = m.status === 'live' && d.known;
  return (
    <div
      className={'c-team ' + (bat ? 'on-strike' : 'fielding')}
      style={{ '--team': s.colors[i] } as CSSProperties}
    >
      <Pennant team={team} key={team.id} logos={s.logos} />
      <div className="c-identity">
        <div className="c-role">
          {active ? (bat ? 'Batting' : 'Bowling') : team.short}{' '}
          {bat && d.known && m.status !== 'upcoming' && (
            <span> / {d.superOver ? 'Super over' : 'Inn ' + d.innings}</span>
          )}
        </div>
        <h2>
          <Name value={team.name} />
        </h2>
        <div className="c-overs">
          {d.known && played ? oversText(d, i) : ''}
          {earlier &&
            '   •   Prev ' + earlier.runs + '/' + earlier.wickets + (earlier.declared ? 'd' : '')}
        </div>
      </div>
      <div className={'team-score-block ' + (!played ? 'unplayed' : '')}>
        <Fit>{score}</Fit>
      </div>
    </div>
  );
}
function eventKey(m: Match, d: Cricket) {
  return [
    m.id,
    d.innings,
    d.deliveryId,
    d.balls[d.batting],
    d.runs[d.batting],
    d.wickets[d.batting],
  ].join(':');
}
function Result({ m, d, s }: Props) {
  const prev = useRef<Match | null>(null);
  const last = useRef(new Set<string>());
  const [event, setEvent] = useState<{ name: string; key: string }>();
  const code = d.recent.at(-1) || '—';
  const [label, color] = ballStyle(code);
  useEffect(() => {
    const name = highlight(prev.current, m);
    prev.current = m;
    if (!name || !s.animations) return;
    const key = eventKey(m, d) + name;
    if (last.current.has(key)) return;
    last.current.add(key);
    if (last.current.size > 64) last.current.delete(last.current.values().next().value!);
    setEvent({ name, key });
  }, [m, d, s.animations]);
  const live = s.animations && event?.key === eventKey(m, d) + event?.name ? event : undefined;
  return (
    <div className="c-result" style={{ '--event': color } as CSSProperties}>
      <span>Last ball</span>
      <strong>
        <Fit>{code}</Fit>
      </strong>
      <b>{code === '—' ? 'Awaiting ball' : label}</b>
      {live && (
        <div
          className="c-splash"
          key={live.key}
          data-event={live.name}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget) setEvent(undefined);
          }}
        >
          <Fit>{live.name}</Fit>
        </div>
      )}
    </div>
  );
}
function Stage({ m, d, s }: Props) {
  const slots = cameraFrames[s.cameras];
  return (
    <div className={'c-stage ' + s.stadium + ' mode-' + s.cameras}>
      <div className="c-ground" />
      {(s.cameras === 'dual' || s.cameras === 'none') && (
        <div className="c-context">
          <div>
            <Fit>
              {m.status === 'completed'
                ? m.venue
                  ? 'Match venue'
                  : 'Competition'
                : d.superOver
                  ? 'Super over'
                  : d.revised
                    ? 'DLS chase'
                    : d.reduced
                      ? 'Reduced overs'
                      : d.session || d.format}
            </Fit>
          </div>
          <strong>
            <Fit>{context(m, d)}</Fit>
          </strong>
        </div>
      )}
      {slots.map(([x, y, width, height], i) => (
        <div
          key={i}
          className={'c-slot slot-' + i}
          style={{ left: x, top: y - 244, width, height }}
        >
          <div className={'camera-content ' + (s.guides ? 'guides' : '')}>
            {s.guides ? (
              <>
                <b>Host {i + 1}</b>
                <span>
                  X {x} &nbsp; Y {y} &nbsp; / &nbsp; {width} × {height}
                </span>
              </>
            ) : (
              <div className="c-mic">
                <AudioLines />
                <Mic />
                <AudioLines />
              </div>
            )}
          </div>
          {s.hosts[i] && (
            <div className="c-nameplate">
              <Mic size={18} />
              <Fit>{s.hosts[i]}</Fit>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
function Avatar({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/);
  const initials = (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts.at(-1)![0] : '');
  return (
    <div className="c-avatar">
      <svg viewBox="0 0 170 210" fill="currentColor" aria-hidden="true">
        <path d="M51 65C44 21 62 11 85 11s41 10 34 54q10-6 5 12l-7 10-5 14-8 10v14l-19 17-19-17v-14l-8-10-5-14-7-10q-5-18 5-12Z" />
        <path d="M0 210l6-44q1-13 18-19l37-19 24 23 24-23 37 19q17 6 18 19l6 44Z" />
        <path fill="var(--team)" d="m8 158 43-23 5 5-49 25zm154 0-43-23-5 5 49 25z" />
      </svg>
      <strong>{initials}</strong>
    </div>
  );
}
function Player({ m, d, s, slot }: Props & { slot: number }) {
  const bowling = slot === 2;
  const i = bowling ? 1 - d.batting : d.batting;
  const index = d.striker === 1 ? 1 - slot : slot;
  const b = d.batters[index],
    f = d.bowling;
  const name = bowling ? d.bowler : b?.name;
  const active = !bowling && d.striker === index;
  const value = bowling
    ? f
      ? (f.wickets ?? '—') + '/' + (f.conceded ?? '—')
      : d.bowlerFigures || '—'
    : name
      ? String(b.runs)
      : '—';
  const sub = bowling ? (f?.balls != null ? overs(f.balls) : '') : name ? String(b.balls) : '';
  const metrics = bowling
    ? [
        ['Overs', f?.balls != null ? overs(f.balls) : '—'],
        ['Maidens', f?.maidens],
        ['Economy', f?.conceded != null && f.balls ? rate(f.conceded, f.balls) : '—'],
      ]
    : [
        ['Fours', b.fours],
        ['Sixes', b.sixes],
        ['Strike rate', strikeRate(b.runs, b.balls)],
      ];
  return (
    <div
      className={'c-player ' + (s.portraits ? 'has-image' : '')}
      style={{ '--team': s.colors[i] } as CSSProperties}
    >
      {s.portraits && <Avatar name={name || ''} />}
      <div className="c-profile">
        <div className="c-position">
          {active && <ChevronRight size={23} strokeWidth={4} />}
          {bowling ? 'Bowler' : d.striker == null ? 'Batter' : active ? 'Striker' : 'Non-striker'}
          <span>{m.teams[i].short}</span>
        </div>
        <h3>
          <Name value={name || 'Unavailable'} />
        </h3>
        <div className="c-figures">
          <strong>
            <Fit>{value}</Fit>
          </strong>
          {sub && <span>({sub})</span>}
        </div>
        <div className="c-metrics">
          {metrics.map(([label, v]) => (
            <div key={label}>
              {label}
              <b>{name ? (v ?? '—') : '—'}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function Over({ title, balls }: { title: string; balls: string[] }) {
  const events = balls.slice(-12);
  return (
    <div className="c-over">
      <b>{title}</b>
      <div className="c-balls">
        {balls.length > 12 && '…'}
        {events.map((code, i) => (
          <div
            key={i}
            style={{
              backgroundColor: ballStyle(code)[1],
              fontSize: Math.min(32, 260 / events.length),
              color: ['2', '3', '6'].includes(code) ? '#071524' : 'white',
            }}
          >
            <Fit>{code === '0' ? '•' : code}</Fit>
          </div>
        ))}
        {!events.length && <span>—</span>}
      </div>
    </div>
  );
}
export const CricketBoard = memo(
  function CricketBoard({ state }: { state: Broadcast }) {
    const { settings: s, match: m } = state;
    if (!m || m.data.kind !== 'cricket') return null;
    const d = m.data,
      props = { m, d, s };
    const { previous, current, number, runs } = deliveryOvers(d);
    const label = phase(m, d);
    const fields = stats(m, d);
    return (
      <div className={'score-design cricket-board ' + s.theme}>
        <div className="c-head">
          {s.branding && <Brand />}
          <div className="c-title">
            <Fit>{m.competition}</Fit>
          </div>
          <div className="c-format">
            <Fit>{[d.format, d.matchNumber].filter(Boolean).join('   /   ')}</Fit>
          </div>
          {m.venue && (
            <div className="c-venue">
              <MapPin size={22} />
              <Fit>{m.venue}</Fit>
            </div>
          )}
          <div className={'status-pill ' + m.status}>{m.demo ? 'Demo' : label}</div>
        </div>
        <div className="c-score">
          <Team {...props} i={d.batting} />
          <Result {...props} />
          <Team {...props} i={1 - d.batting} />
        </div>
        <Stage {...props} />
        <div className="c-strip">
          {s.statistics && fields.length ? (
            fields.map(([key, val]) => (
              <div key={key} style={{ flexGrow: String(val).length > 12 ? 2 : 1 }}>
                <span>{key}</span>
                <b>
                  <Fit>{String(val)}</Fit>
                </b>
              </div>
            ))
          ) : (
            <Fit>{m.statusText}</Fit>
          )}
        </div>
        <div className="score-detail">
          {s.players &&
            m.status !== 'completed' &&
            [0, 1, 2].map((slot) => <Player key={slot} {...props} slot={slot} />)}
          {(!s.players || m.status === 'completed') && (
            <div className="c-summary">
              <span>{label}</span>
              <Fit>{m.statusText}</Fit>
              <div>
                {d.cards?.slice(-4).map((c) => (
                  <b key={c.innings}>
                    {m.teams[c.team].short} &nbsp; {c.runs}/{c.wickets}
                    {c.declared ? 'd' : ''} ({overs(c.balls)})
                  </b>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="score-status">
          {s.events && (
            <>
              <Over title="Previous over" balls={previous} />
              <Over title={'Over ' + number} balls={current} />
              <div className="c-total">
                This over <strong>{runs ?? '—'}</strong>
              </div>
            </>
          )}
          <div className="c-update">
            <Fit>
              {state.frozen
                ? 'UPDATES PAUSED'
                : state.delayed
                  ? 'UPDATES DELAYED'
                  : m.status === 'completed'
                    ? d.lastWicket
                      ? 'Last wicket · ' + d.lastWicket
                      : 'Match complete'
                    : (s.events && m.events.at(-1)) || m.statusText}
            </Fit>
          </div>
        </div>
        <div className="score-footer">
          <span>
            {m.demo
              ? 'Demonstration • Sample scores'
              : m.provider === 'manual'
                ? 'OffScript • OPERATOR SCORED'
                : 'Data: ESPN • Unofficial feed'}
          </span>
          <span>{s.branding && 'The game. Unscripted.'}</span>
        </div>
      </div>
    );
  },
  (a, b) =>
    a.state.match === b.state.match &&
    a.state.settings === b.state.settings &&
    a.state.delayed === b.state.delayed &&
    a.state.frozen === b.state.frozen,
);
