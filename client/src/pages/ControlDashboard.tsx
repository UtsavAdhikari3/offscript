import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Fullscreen,
  LayoutDashboard,
  Link,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  ShieldCheck,
  Signal,
  Trophy,
  X,
  HelpCircle,
} from 'lucide-react';
import { useStudio } from '../hooks/useStudio';
import { Brand } from '../components/shared/Brand';
import { MatchSelector } from '../components/control/MatchSelector';
import { DisplaySettings } from '../components/control/DisplaySettings';
import { ScoreDesk } from '../components/control/ScoreDesk';
import { ManualEditor } from '../components/control/ManualEditor';
import { ScoreCanvas } from '../components/scoreboard/ScoreCanvas';
import type { Match, Settings } from '../../../shared/schema';
export default function ControlDashboard() {
  const studio = useStudio();
  const { control, broadcast, connected, ready, busy, command, notice, setNotice, health } = studio;
  const [now, setNow] = useState(new Date());
  const [editor, setEditor] = useState(false);
  const [help, setHelp] = useState(false);
  const [view, setView] = useState<'preview' | 'program'>('preview');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const change = (settings: Partial<Settings>) =>
    void command('settings', { settings }, '', 'PATCH');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/scoreboard`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      setNotice('OBS browser source URL copied.');
    } catch {
      setNotice(`OBS URL: ${location.origin}/scoreboard`);
    }
  };
  const select = async (match: Match) => {
    setView('preview');
    if (
      (await command('select', { match })) &&
      match.sport === 'cricket' &&
      match.provider === 'espn'
    )
      await command('refresh', { target: 'preview' });
  };
  const current = health.find((h) => h.id === (control.draft?.provider ?? 'espn'));
  const providerStatus =
    current?.status === 'healthy'
      ? 'Feed connected'
      : current?.status === 'delayed'
        ? 'Feed delayed'
        : 'Feed ready';
  const onAir = !!broadcast.match && broadcast.visible;
  const preview = {
    ...broadcast,
    match: control.draft,
    settings: control.settings,
    visible: true,
    frozen: false,
    delayed: false,
  };
  const unpublished =
    JSON.stringify(control.draft) !== JSON.stringify(broadcast.match) ||
    JSON.stringify(control.settings) !== JSON.stringify(broadcast.settings);
  return (
    <div className="studio-app">
      <header className="app-header">
        <div className="header-brand">
          <Brand />
          <span className="brand-divider" />
          <span className="studio-label">BROADCAST STUDIO</span>
        </div>
        <div className="header-health">
          <span>
            <i className={`status-dot ${connected ? 'success' : 'warning'}`} />
            {connected ? 'System online' : 'Connecting'}
          </span>
          <span>
            <Activity
              size={13}
              className={current?.status === 'delayed' ? 'warning-text' : 'success-text'}
            />
            {providerStatus}
          </span>
        </div>
        <div className="header-actions">
          <div className="local-clock">
            {now.toLocaleTimeString('en-GB')}
            <span>LOCAL TIME</span>
          </div>
          <a className="button secondary small" href="/scoreboard" target="_blank" rel="noreferrer">
            Open scoreboard
            <ArrowUpRight size={14} />
          </a>
          <button
            className="icon-button fullscreen-button"
            aria-label="Toggle fullscreen"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else
                void document.documentElement
                  .requestFullscreen()
                  .catch(() => setNotice('Fullscreen is unavailable in this browser.'));
            }}
          >
            <Fullscreen size={17} />
          </button>
        </div>
      </header>
      <div className="app-body">
        <aside className="nav-rail">
          <button
            className="rail-button active"
            aria-label="Broadcast studio"
            onClick={() => {
              setHelp(false);
              setView('preview');
            }}
          >
            <LayoutDashboard size={21} />
          </button>
          <button
            className="rail-button"
            aria-label="View on-air program"
            onClick={() => setView('program')}
          >
            <Radio size={21} />
          </button>
          <button
            className="rail-button"
            aria-label="OBS setup guide"
            onClick={() => setHelp(true)}
          >
            <Link size={20} />
          </button>
          <div className="rail-spacer" />
          <button className="rail-button" aria-label="Help" onClick={() => setHelp(true)}>
            <HelpCircle size={21} />
          </button>
          <div className="operator-avatar" title="Local operator">
            OS
          </div>
        </aside>
        <main className="studio-main">
          <div className="workspace-heading">
            <div>
              <div className="breadcrumb">
                WORKSPACE <ChevronRight size={11} /> OFFSCRIPT LIVE
              </div>
              <h1>
                You're in control<span>.</span>
              </h1>
              <p>Your game. Your score. Your broadcast.</p>
            </div>
            <div className="broadcast-indicator">
              <div className={`signal-icon ${onAir ? 'on-air' : ''}`}>
                <Signal size={21} />
              </div>
              <div>
                <span>{onAir ? 'ON AIR' : 'STREAM STANDING BY'}</span>
                <small>
                  {onAir
                    ? broadcast.frozen
                      ? 'Scoreboard frozen'
                      : 'Scoreboard is visible'
                    : 'Ready when you are'}
                </small>
              </div>
            </div>
          </div>
          <div className="workspace-grid">
            <MatchSelector
              selected={control.draft}
              initialSport={control.selectedSport}
              disabled={busy || !ready}
              select={select}
              create={(sport, demo) => {
                void command('create', { sport, demo });
                setView('preview');
              }}
              onError={setNotice}
              onHealth={studio.refreshHealth}
            />
            <div className="center-column">
              <section className="panel preview-panel">
                <div className="panel-heading">
                  <div>
                    <span className="preview-dot" />
                    <h2>{view === 'preview' ? 'Broadcast preview' : 'On-air program'}</h2>
                    {view === 'preview' && unpublished && control.draft && (
                      <span className="tiny-tag orange">UNPUBLISHED</span>
                    )}
                  </div>
                  <div className="preview-tabs">
                    <button
                      className={view === 'preview' ? 'active' : ''}
                      onClick={() => setView('preview')}
                    >
                      Preview
                    </button>
                    <button
                      className={view === 'program' ? 'active' : ''}
                      onClick={() => setView('program')}
                    >
                      Program
                    </button>
                  </div>
                </div>
                <div className="preview-stage">
                  <div className="stage-corner top-left" />
                  <div className="stage-corner top-right" />
                  <div className="stage-corner bottom-left" />
                  <div className="stage-corner bottom-right" />
                  <div className="preview-frame">
                    <ScoreCanvas
                      state={view === 'preview' ? preview : broadcast}
                      preview={view === 'preview'}
                    />
                  </div>
                </div>
                <div className="preview-caption">
                  <span>
                    <MonitorGlyph />
                    1920 × 1080<span className="caption-divider">/</span>16:9
                  </span>
                  <span>
                    {view === 'preview' ? 'Only you can see this preview' : 'Current audience view'}
                    <ShieldCheck size={12} />
                  </span>
                </div>
              </section>
              <ScoreDesk
                control={control}
                disabled={busy || !ready}
                onAction={(action) => void command('manual-update', { action })}
                onUndo={() => void command('undo')}
                onEdit={() => setEditor(true)}
                onMode={(mode) => change({ mode })}
              />
              <section className="panel transport-panel">
                <div className="transport-buttons">
                  <button
                    disabled={busy || !broadcast.match}
                    onClick={() =>
                      void command(
                        'visibility',
                        { visible: !broadcast.visible },
                        broadcast.visible ? 'Scoreboard hidden.' : 'Scoreboard visible.',
                      )
                    }
                    title={broadcast.visible ? 'Hide scoreboard' : 'Show scoreboard'}
                  >
                    {broadcast.visible ? <Eye size={17} /> : <EyeOff size={17} />}
                    <span>{broadcast.visible ? 'Hide' : 'Show'}</span>
                  </button>
                  <button
                    disabled={busy || !broadcast.match}
                    className={broadcast.frozen ? 'is-frozen' : ''}
                    onClick={() =>
                      void command(
                        broadcast.frozen ? 'resume' : 'freeze',
                        {},
                        broadcast.frozen ? 'Updates resumed.' : 'Updates frozen.',
                      )
                    }
                    title="Freeze or resume published updates"
                  >
                    {broadcast.frozen ? <Play size={17} /> : <Pause size={17} />}
                    <span>{broadcast.frozen ? 'Resume' : 'Freeze'}</span>
                  </button>
                  <button
                    disabled={busy || !control.draft}
                    onClick={() =>
                      void command(
                        'refresh',
                        { target: view === 'preview' ? 'preview' : 'program' },
                        'Refresh complete; provider cache and rate limits apply.',
                      )
                    }
                    title="Force refresh"
                  >
                    <RefreshCw size={16} />
                    <span>Refresh</span>
                  </button>
                  <button
                    disabled={busy || !broadcast.match}
                    onClick={() =>
                      void command('reset', {}, 'Broadcast reset. Your preview is retained.')
                    }
                    title="Reset broadcast"
                  >
                    <RotateCcw size={16} />
                    <span>Reset</span>
                  </button>
                </div>
                <div className="transport-divider" />
                <button
                  className="button primary publish-button"
                  disabled={busy || !control.draft || !ready}
                  onClick={() =>
                    void command(
                      'publish',
                      {},
                      control.settings.delay
                        ? `Publication queued for ${control.settings.delay} seconds.`
                        : 'Published to stream.',
                    )
                  }
                >
                  <Send size={16} />
                  {busy ? 'Updating…' : 'Publish to Stream'}
                  <ArrowUpRight size={16} />
                </button>
              </section>
              <div className="workspace-bottom">
                <span>
                  <ShieldCheck size={12} />
                  Local & private
                </span>
                {control.draft ? (
                  <button disabled={busy} onClick={() => void command('select', { match: null })}>
                    <X size={12} />
                    Clear selection
                  </button>
                ) : (
                  <span>Made for the moments that matter.</span>
                )}
                {control.overrides.length > 0 && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void command(
                        'clear-overrides',
                        {},
                        'Overrides released. Refresh and publish to restore provider values.',
                      )
                    }
                  >
                    <RefreshCw size={12} />
                    Release overrides
                  </button>
                )}
              </div>
            </div>
            <DisplaySettings
              cricket={(control.draft?.sport ?? control.selectedSport) === 'cricket'}
              settings={control.settings}
              change={change}
              disabled={busy || !ready}
            />
          </div>
        </main>
      </div>
      <footer className="app-footer">
        <span>
          <span className={`status-dot ${connected ? 'success' : 'warning'}`} />
          {connected ? 'All systems operational' : 'Reconnecting to local server'}
        </span>
        <span>
          Last update{' '}
          {broadcast.lastSuccess
            ? new Date(broadcast.lastSuccess).toLocaleTimeString('en-GB')
            : '—'}
          <span className="footer-separator">|</span>Live sync {connected ? 'connected' : 'offline'}
        </span>
        <button onClick={copy}>
          {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy OBS URL'}
          <ExternalLink size={11} />
        </button>
        <span className="footer-version">OFFSCRIPT v1.0</span>
      </footer>
      {notice && (
        <div className="toast" role="status">
          <InfoGlyph />
          <span>{notice}</span>
          <button aria-label="Dismiss notification" onClick={() => setNotice('')}>
            <X size={14} />
          </button>
        </div>
      )}
      {editor && control.draft && (
        <ManualEditor
          match={control.draft}
          busy={busy}
          onClose={() => setEditor(false)}
          onSave={(match) =>
            command(
              'manual-update',
              { action: { type: 'edit', match } },
              'Match details saved to preview.',
            )
          }
        />
      )}
      {help && (
        <div className="modal-backdrop">
          <section
            className="help-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">GO LIVE WITH OFFSCRIPT</div>
                <h2 id="help-title">Your OBS setup, simplified.</h2>
              </div>
              <button
                className="icon-button"
                aria-label="Close help"
                onClick={() => setHelp(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="help-content">
              <ol>
                <li>
                  <b>Add a Browser Source in OBS.</b>
                  <p>Use a 1920 × 1080 canvas, or 1280 × 720.</p>
                </li>
                <li>
                  <b>Paste your scoreboard address.</b>
                  <code>{location.origin}/scoreboard</code>
                  <button className="button secondary small" onClick={copy}>
                    <Copy size={13} />
                    Copy URL
                  </button>
                </li>
                <li>
                  <b>Select, preview, publish.</b>
                  <p>
                    Choose an available match or create one manually. Publish when your preview is
                    ready. Manual score edits also need publishing.
                  </p>
                </li>
              </ol>
              <div className="help-callout">
                <b>Cricket camera alignment</b>
                <p>
                  Select Full, enable Camera alignment guides and publish. Place independent
                  VDO.Ninja sources above the scoreboard in OBS. Use top-left alignment. At 1920 ×
                  1080 the standard frames are 560 × 315 at (64, 275) and (1296, 275). Disable
                  guides and publish again. Compact and lower third omit cameras.
                </p>
              </div>
              <p className="helper">
                Demo scores are always labeled. Provider data may be delayed or incomplete. ESPN
                access does not grant public broadcast rights; see README for licensing and
                attribution.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
function MonitorGlyph() {
  return <Settings2 size={12} />;
}
function InfoGlyph() {
  return <Activity size={17} />;
}
