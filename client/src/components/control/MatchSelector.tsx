import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Search,
  FlaskConical,
  CalendarDays,
  Trophy,
} from 'lucide-react';
import { sports, type Competition, type Match, type Sport } from '../../../../shared/schema';
import { api } from '../../services/api';
import { teamScore } from '../scoreboard/ScoreCanvas';
type Props = {
  selected: Match | null;
  initialSport: Sport;
  disabled: boolean;
  select: (match: Match) => void;
  create: (sport: Sport, demo: boolean) => void;
  onError: (text: string) => void;
  onHealth: () => void;
};
export function MatchSelector({
  selected,
  initialSport,
  disabled,
  select,
  create,
  onError,
  onHealth,
}: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState(1);
  useEffect(() => {
    const element = listRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const cardHeight = window.innerWidth >= 1650 ? 153 : window.innerHeight <= 800 ? 100 : 120;
      setPageSize(Math.max(1, Math.floor((entry.contentRect.height - 16) / (cardHeight + 9))));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const [sport, setSport] = useState<Sport>(initialSport);
  const [provider, setProvider] = useState('espn');
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [competition, setCompetition] = useState('');
  const [date, setDate] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [matches, setMatches] = useState<Match[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const request = useRef(0);
  useEffect(() => {
    setSport(initialSport);
  }, [initialSport]);
  useEffect(() => {
    let valid = true;
    setCompetition('');
    setCompetitions([]);
    setMatches([]);
    setLoading(true);
    setError('');
    api<Competition[]>(`/competitions?sport=${sport}&provider=${provider}`)
      .then((data) => {
        if (valid) {
          setCompetitions(data);
          setCompetition(data[0]?.id ?? '');
          if (!data.length) setLoading(false);
        }
      })
      .catch((e) => {
        if (valid) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      valid = false;
    };
  }, [sport, provider]);
  useEffect(() => {
    if (!competition) return;
    const id = ++request.current;
    setLoading(true);
    setError('');
    setMatches([]);
    setPage(0);
    api<Match[]>(
      `/matches?sport=${sport}&provider=${provider}&competition=${encodeURIComponent(competition)}${date ? '&date=' + date : ''}`,
    )
      .then((data) => {
        if (id === request.current) setMatches(data);
      })
      .catch((e) => {
        if (id === request.current) setError(e.message);
      })
      .finally(() => {
        if (id === request.current) setLoading(false);
        onHealth();
      });
    return () => {
      request.current++;
    };
  }, [competition, date, sport, provider, refresh]);
  const filtered = matches.filter(
    (m) =>
      (filter === 'all' || m.status === filter) &&
      `${m.name} ${m.competition} ${m.teams.map((t) => t.name).join(' ')}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const count = Math.max(1, Math.ceil(filtered.length / pageSize));
  useEffect(() => setPage(0), [search, filter, pageSize]);
  return (
    <section className="panel match-selector">
      <div className="panel-heading">
        <div>
          <Trophy size={16} />
          <h2>Match center</h2>
        </div>
        <button
          className="icon-button"
          aria-label="Refresh matches"
          disabled={loading}
          onClick={() => setRefresh((v) => v + 1)}
        >
          <RefreshCw size={15} className={loading ? 'spinning' : ''} />
        </button>
      </div>
      <div className="selector-fields">
        <div className="field-row">
          <label>
            Sport
            <select
              aria-label="Sport"
              value={sport}
              onChange={(e) => {
                setSport(e.target.value as Sport);
                setProvider('espn');
              }}
            >
              {Object.entries(sports).map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Source
            <select
              aria-label="Provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            >
              <option value="espn">ESPN</option>
              {sport === 'football' && <option value="openligadb">OpenLigaDB</option>}
            </select>
          </label>
        </div>
        <label>
          Competition
          <select
            aria-label="Competition"
            value={competition}
            onChange={(e) => setCompetition(e.target.value)}
          >
            <option value="" disabled>
              {loading ? 'Discovering competitions…' : 'Select competition'}
            </option>
            {competitions.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className="date-field">
          <CalendarDays size={14} />
          <input
            aria-label="Match date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {date ? <button onClick={() => setDate('')}>Latest</button> : <span>Latest feed</span>}
        </div>
        <div className="search-field">
          <Search size={15} />
          <input
            aria-label="Search matches"
            placeholder="Search teams or matches…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span>⌕</span>
        </div>
      </div>
      <div className="filter-tabs">
        {[
          ['all', 'All'],
          ['live', 'Live'],
          ['upcoming', 'Upcoming'],
          ['completed', 'Final'],
        ].map(([id, label]) => (
          <button key={id} className={filter === id ? 'active' : ''} onClick={() => setFilter(id)}>
            {id === 'live' && <i />}
            {label}
          </button>
        ))}
      </div>
      <div className="match-list" ref={listRef}>
        {loading ? (
          <div className="list-empty">
            <RefreshCw className="spinning" size={25} />
            <b>Finding your next game</b>
            <span>Checking the latest provider feed…</span>
          </div>
        ) : error ? (
          <div className="list-empty">
            <span className="status-dot warning" />
            <b>Feed temporarily unavailable</b>
            <span>{error}</span>
            <button onClick={() => setRefresh((v) => v + 1)}>Try again</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="list-empty">
            <Trophy size={30} />
            <b>No matches in this view</b>
            <span>Try another date or competition, or create a manual match.</span>
          </div>
        ) : (
          filtered.slice(page * pageSize, page * pageSize + pageSize).map((m) => (
            <button
              key={m.id}
              className={`match-card ${selected?.id === m.id && selected.provider === m.provider ? 'selected' : ''}`}
              disabled={disabled}
              onClick={() => select(m)}
            >
              <div className="match-card-meta">
                <span className={m.status === 'live' ? 'live-text' : ''}>
                  {m.status === 'live'
                    ? '● LIVE'
                    : m.status === 'completed'
                      ? 'FINAL'
                      : new Date(m.date).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                </span>
                <span>{m.data.kind === 'cricket' ? m.data.format : m.sport.toUpperCase()}</span>
              </div>
              {m.teams.map((t, i) => (
                <div className="match-team" key={t.id}>
                  <span className="mini-crest" style={{ color: t.color }}>
                    {t.short.slice(0, 2)}
                  </span>
                  <span>{t.name}</span>
                  <strong>{m.status === 'upcoming' ? '—' : teamScore(m, i)}</strong>
                </div>
              ))}
              <div className="match-card-result">{m.statusText}</div>
            </button>
          ))
        )}
      </div>
      <div className="pagination">
        <span>
          {filtered.length} match{filtered.length !== 1 ? 'es' : ''}
        </span>
        <div>
          <button
            aria-label="Previous matches"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft size={14} />
          </button>
          <span>
            {page + 1} / {count}
          </span>
          <button
            aria-label="Next matches"
            disabled={page >= count - 1}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <div className="manual-create">
        <button
          className="button secondary"
          disabled={disabled}
          onClick={() => create(sport, false)}
        >
          <Plus size={15} />
          Create manual match
        </button>
        <button
          className="demo-button"
          disabled={disabled}
          onClick={() => {
            create(sport, true);
            onError('Demo loaded into preview. Sample data is clearly labeled.');
          }}
        >
          <FlaskConical size={13} />
          Try a labeled demo
        </button>
      </div>
    </section>
  );
}
