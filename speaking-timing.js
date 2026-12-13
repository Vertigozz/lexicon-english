// One clock per call. Never include a room/user ID, a token, a caption or audio.
// The worker advertises support with a random, single-use trace ID. Older
// workers and failures before joining the room still get local diagnostics.
export function callTiming(call, audio) {
  const now = () => Math.round(performance.now() - call.startedAt);
  const startup = {};
  let trace, connected = false, ended = false, reconnectAt, recoveries = 0;
  let generation = 0;
  let turn, listening, commit, voiceEnd, speaking, signal, probe, playing = false;
  function report(event, fields) {
    const data = {event, ...fields};
    console.debug('[Lexicon tutor]', {trace, ...data});
    if (!trace) return;
    try {
      return call.room.localParticipant.performRpc({
        destinationIdentity: call.connection.workerIdentity, method: 'lexicon.timing',
        payload: JSON.stringify(data), responseTimeout: 2000,
      }).catch(() => {});
    } catch { /* Diagnostics never gate audio or teardown. */ }
  }
  function mark(key) {
    if (!ended) startup[key] ??= now();
  }
  function cancelProbe() {
    generation++;
    clearTimeout(probe);
    probe = undefined;
  }
  // 'playing' can mean silence. Only probe the selected inbound audio track
  // during the first seconds of each reply. This estimates signal, not volume
  // at the listener's speakers. Missing WebRTC metrics stay missing.
  async function checkSignal() {
    const check = generation;
    const track = call.audioTrack;
    const reply = speaking;
    if (ended || reply == null || signal != null || now() - reply > 10000) return;
    if (playing && track?.getRTCStatsReport && !document.hidden && !call.audioBlocked && !audio.paused) {
      try {
        const stats = await track.getRTCStatsReport();
        if (check !== generation) return;
        stats?.forEach(row => {
          if (row.type === 'inbound-rtp' && (row.kind ?? row.mediaType) === 'audio' &&
              row.audioLevel > 0.003 && track === call.audioTrack && !audio.paused && !call.audioBlocked) {
            signal = now();
          }
        });
      } catch { /* Optional on some browsers. */ }
      if (check !== generation) return;
      if (signal != null) {
        mark('first_signal_ms');
        report('signal', {turn, signal_ms: signal, reply_to_signal_ms: signal - reply,
          commit_to_signal_ms: commit == null ? undefined : signal - commit,
          voice_end_to_signal_ms: voiceEnd == null ? undefined : signal - voiceEnd});
        return;
      }
    }
    probe = setTimeout(checkSignal, 200);
  }
  return {
    mark,
    playing() { playing = true; mark('playing_ms'); },
    commit() { commit = now(); },
    speakers(active) {
      if (call.phase !== 'listening') return;
      if (active) voiceEnd = undefined;
      else if (listening) voiceEnd = now();
      listening = active;
    },
    reconnect() {
      reconnectAt ??= now();
      cancelProbe();
    },
    state(state) {
      if (typeof state.timingId === 'string' && /^[0-9a-f]{16}$/.test(state.timingId)) trace ??= state.timingId;
      if (reconnectAt != null) {
        report('recovered', {recovery_ms: now() - reconnectAt, recoveries: ++recoveries});
        reconnectAt = undefined;
      }
      if (!connected && state.phase !== 'starting' && call.unlocked) {
        mark('active_ms');
        connected = true;
        report('active', startup);
      }
      if (turn !== state.turn) {
        turn = state.turn;
        listening = false;
        commit = voiceEnd = speaking = signal = undefined;
      }
      cancelProbe();
      if (state.phase === 'speaking' && signal == null) {
        speaking ??= now();
        probe = setTimeout(checkSignal, 0);
      } else if (state.phase !== 'speaking') speaking = undefined;
    },
    end(reason) {
      ended = true;
      cancelProbe();
      return report('end', {...startup, reason, active: Number(connected), elapsed_ms: now(), recoveries,
        recovery_ms: reconnectAt == null ? undefined : now() - reconnectAt});
    },
  };
}
