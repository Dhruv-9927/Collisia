import React from 'react';
import { useAppState } from '../App';
import { Play, Pause, SkipForward, RotateCcw, Clock } from 'lucide-react';

export default function TimeScrubber() {
  const {
    scrubTime, setScrubTime, isPlaying, setIsPlaying,
    playSpeed, setPlaySpeed, conjunctions
  } = useAppState();

  const formatTime = (hours) => {
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    return `T+${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const formatUTC = (hours) => {
    const now = new Date();
    now.setTime(now.getTime() + hours * 3600000);
    return now.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  };

  // Calculate marker positions for conjunctions on the timeline
  const markers = (conjunctions || []).map(c => ({
    position: Math.max(0, Math.min(100, (c.hours_from_now / 72) * 100)),
    tier: c.risk_tier,
    id: c.id,
  }));

  const cycleSpeed = () => {
    const speeds = [1, 5, 10, 50, 100];
    const idx = speeds.indexOf(playSpeed);
    setPlaySpeed(speeds[(idx + 1) % speeds.length]);
  };

  return (
    <div className="time-scrubber">
      {/* Playback Controls */}
      <div className="time-controls">
        <button
          className="btn btn-sm"
          onClick={() => { setScrubTime(0); setIsPlaying(false); }}
          title="Reset to now"
        >
          <RotateCcw size={13} />
        </button>
        <button
          className="btn btn-sm btn-primary"
          onClick={() => setIsPlaying(!isPlaying)}
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <button
          className="btn btn-sm"
          onClick={cycleSpeed}
          title="Change speed"
        >
          {playSpeed}×
        </button>
      </div>

      {/* Current Time Display */}
      <div className="time-display">
        <Clock size={12} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'middle' }} />
        {formatTime(scrubTime)}
        <span className="text-dim" style={{ marginLeft: '8px', fontSize: '0.7rem' }}>
          {formatUTC(scrubTime)}
        </span>
      </div>

      {/* Timeline Slider */}
      <div className="time-slider-container">
        <input
          type="range"
          className="time-slider"
          min="0"
          max="72"
          step="0.01"
          value={scrubTime}
          onChange={(e) => setScrubTime(parseFloat(e.target.value))}
          style={{
            background: `linear-gradient(90deg, var(--blue) ${(scrubTime / 72) * 100}%, var(--bg-elevated) ${(scrubTime / 72) * 100}%)`,
          }}
        />
        {/* Conjunction markers on the timeline */}
        <div className="time-markers">
          {markers.map(m => (
            <div
              key={m.id}
              className={`time-marker ${m.tier}`}
              style={{ left: `${m.position}%` }}
              title={`Conjunction at T+${((m.position / 100) * 72).toFixed(1)}h`}
            />
          ))}
        </div>
      </div>

      {/* Labels */}
      <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
        <span className="time-label">T+0h</span>
        <span className="time-label">→</span>
        <span className="time-label">T+72h</span>
      </div>
    </div>
  );
}
