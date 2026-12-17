import { useEffect } from 'react';
import { useBroadcast } from '../hooks/useStudio';
import { ScoreCanvas } from '../components/scoreboard/ScoreCanvas';
import type { Settings } from '../../../shared/schema';
export default function Scoreboard() {
  const { state, connected } = useBroadcast();
  const query = new URLSearchParams(location.search);
  const variant = query.get('layout');
  const cricket = state.match?.sport === 'cricket';
  const layout =
    cricket && (variant === 'cricket' || variant === 'cricket-dual-host')
      ? 'full'
      : ['full', 'compact', 'lower-third'].includes(variant ?? '')
        ? (variant as Settings['layout'])
        : undefined;
  const transparent = query.has('transparent') ? query.get('transparent') === 'true' : undefined;
  useEffect(() => {
    document.documentElement.classList.toggle(
      'obs-transparent',
      transparent ?? state.settings.transparent,
    );
    return () => document.documentElement.classList.remove('obs-transparent');
  }, [transparent, state.settings.transparent]);
  return (
    <main
      className={`scoreboard-page ${(transparent ?? state.settings.transparent) ? 'transparent' : ''}`}
    >
      <ScoreCanvas
        state={{
          ...state,
          settings:
            cricket && variant === 'cricket-dual-host'
              ? { ...state.settings, cameras: 'dual' }
              : state.settings,
          delayed: state.delayed || (!connected && !!state.match),
        }}
        layout={layout}
        transparent={transparent}
      />
    </main>
  );
}
