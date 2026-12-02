function clampVolume(volume?: number): number {
  if (typeof volume !== "number" || Number.isNaN(volume)) return 0.7;
  return Math.max(0, Math.min(1, volume));
}

function getAudioContext(): AudioContext | null {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  return AudioCtx ? new AudioCtx() : null;
}

/**
 * Plays a soft two-note harmonic bell using Web Audio API.
 * Volume ranges from 0.0 (silent) to 1.0 (full gentle gain).
 * Fails silently if audio context is blocked or unavailable.
 */
export function playGentleChime(volume = 0.7): void {
  const vol = clampVolume(volume);
  if (vol <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const peakGain = 0.1 * vol;
    const notes = [528, 660];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, peakGain),
        now + idx * 0.14 + 0.04,
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.7);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.75);
    });

    setTimeout(() => {
      void ctx.close();
    }, 1200);
  } catch {
    // Ignore audio restriction errors
  }
}

/**
 * Plays a subtle single-note pre-break heads-up tick.
 * Kept noticeably quieter than the full break chime.
 */
export function playPreBreakTick(volume = 0.7): void {
  const vol = clampVolume(volume);
  if (vol <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(440, now);

    const peakGain = 0.04 * vol;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.28);

    setTimeout(() => {
      void ctx.close();
    }, 500);
  } catch {
    // Ignore audio restriction errors
  }
}
