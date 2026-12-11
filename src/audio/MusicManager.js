// 内置 3 首圣诞八音盒旋律（纯 Web Audio API 合成，零外部依赖、离线可用），并支持加载自定义本地 MP3/WAV/OGG 音频

const NOTE_FREQ = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, 'F#4': 369.99, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, 'F#5': 739.99, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5,
  G3: 196.0, A3: 220.0, B3: 246.94,
};

const BUILTIN_MELODIES = [
  {
    id: 'builtin-wish',
    title: 'We Wish You a Merry Christmas（八音盒）',
    type: 'synth',
    tempo: 138,
    notes: [
      ['G4', 1], ['C5', 1], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 1], ['A4', 1],
      ['A4', 1], ['D5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 1], ['G4', 1],
      ['G4', 1], ['E5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 1], ['A4', 1],
      ['G4', 0.5], ['G4', 0.5], ['A4', 1], ['D5', 1], ['B4', 1], ['C5', 2],
      ['G4', 1], ['C5', 1], ['C5', 1], ['C5', 1], ['B4', 2], ['B4', 1], ['C5', 1], ['B4', 1], ['A4', 1], ['G4', 2],
      ['D5', 1], ['E5', 1], ['D5', 0.5], ['C5', 0.5], ['G5', 1], ['G4', 1], ['G4', 0.5], ['G4', 0.5],
      ['A4', 1], ['D5', 1], ['B4', 1], ['C5', 2],
    ],
  },
  {
    id: 'builtin-jingle',
    title: 'Jingle Bells · 铃儿响叮当（八音盒）',
    type: 'synth',
    tempo: 152,
    notes: [
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 3], [null, 1],
      ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
      ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
      ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['E5', 1], ['E5', 2],
      ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 3], [null, 1],
      ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
      ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
      ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 3], [null, 1],
    ],
  },
  {
    id: 'builtin-silent',
    title: 'Silent Night · 平安夜（八音盒）',
    type: 'synth',
    tempo: 96,
    notes: [
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      ['D5', 2], ['D5', 1], ['B4', 3],
      ['C5', 2], ['C5', 1], ['G4', 3],
      ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['B4', 1],
      ['C5', 3], ['E5', 3],
      ['C5', 1.5], ['G4', 0.5], ['E4', 1], ['G4', 1.5], ['F4', 0.5], ['D4', 1], ['C4', 4],
    ],
  },
];

export class MusicManager {
  constructor(customTracks = [], persistedLocalTracks = [], callbacks = {}) {
    this.callbacks = callbacks;
    this.tracks = [
      ...BUILTIN_MELODIES,
      ...customTracks.map((t, idx) => ({
        id: t.id || `config-music-${idx}`,
        title: t.title || `自定义音乐 ${idx + 1}`,
        type: 'audio',
        src: t.src,
      })),
      ...persistedLocalTracks,
    ];

    this.currentIndex = 0;
    this.isPlaying = false;
    this.volume = 0.55;

    // Web Audio 八音盒状态
    this.audioCtx = null;
    this.masterGain = null;
    this._synthTimer = null;
    this._noteCursor = 0;

    // 自定义音频文件播放器
    this.audioEl = new Audio();
    this.audioEl.loop = true;
    this.audioEl.volume = this.volume;
    this.audioEl.addEventListener('error', () => {
      if (this.isPlaying && this.getCurrentTrack()?.type === 'audio') {
        this._emitChange('音频文件加载失败，已切换回内置八音盒');
        this.selectTrack(0, true);
      }
    });
  }

  getTracks() {
    return this.tracks;
  }

  getCurrentTrack() {
    return this.tracks[this.currentIndex] || this.tracks[0];
  }

  _ensureAudioCtx() {
    if (!this.audioCtx) {
      const AudioContextCls = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioContextCls();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.volume * 0.42;
      this.masterGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  _playMusicBoxNote(noteName, durationSec) {
    if (!noteName || !NOTE_FREQ[noteName] || !this.audioCtx) return;

    const now = this.audioCtx.currentTime;
    const freq = NOTE_FREQ[noteName];

    // 主音（柔和三角波）+ 八度泛音（正弦波），模拟水晶八音盒音色
    const osc1 = this.audioCtx.createOscillator();
    const osc2 = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    const overtoneGain = this.audioCtx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    overtoneGain.gain.value = 0.22;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(0.65, durationSec * 1.45));

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    const stopAt = now + Math.max(0.7, durationSec * 1.5);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  _scheduleNextSynthNote() {
    if (!this.isPlaying) return;
    const track = this.getCurrentTrack();
    if (!track || track.type !== 'synth') return;

    const [note, beats] = track.notes[this._noteCursor % track.notes.length];
    const secPerBeat = 60 / track.tempo;
    const durSec = beats * secPerBeat;

    this._playMusicBoxNote(note, durSec);
    this._noteCursor = (this._noteCursor + 1) % track.notes.length;

    this._synthTimer = window.setTimeout(() => {
      this._scheduleNextSynthNote();
    }, durSec * 1000);
  }

  _stopAllPlayback() {
    if (this._synthTimer) {
      clearTimeout(this._synthTimer);
      this._synthTimer = null;
    }
    this.audioEl.pause();
  }

  async play() {
    const track = this.getCurrentTrack();
    if (!track) return;

    this._stopAllPlayback();
    this.isPlaying = true;

    if (track.type === 'synth') {
      this._ensureAudioCtx();
      this._scheduleNextSynthNote();
    } else {
      if (this.audioEl.src !== new URL(track.src, window.location.href).href) {
        this.audioEl.src = track.src;
      }
      this.audioEl.volume = this.volume;
      try {
        await this.audioEl.play();
      } catch (err) {
        this.isPlaying = false;
        this._emitChange('浏览器拦截了自动播放，请再次点击播放音乐');
        return;
      }
    }

    this._emitChange();
  }

  pause() {
    this.isPlaying = false;
    this._stopAllPlayback();
    this._emitChange();
  }

  toggle() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  selectTrack(index, autoPlay = true) {
    if (index < 0 || index >= this.tracks.length) return;
    const wasPlaying = this.isPlaying;
    this._stopAllPlayback();
    this.currentIndex = index;
    this._noteCursor = 0;

    if (autoPlay || wasPlaying) {
      this.play();
    } else {
      this._emitChange();
    }
  }

  nextTrack() {
    const next = (this.currentIndex + 1) % this.tracks.length;
    this.selectTrack(next, true);
  }

  prevTrack() {
    const prev = (this.currentIndex - 1 + this.tracks.length) % this.tracks.length;
    this.selectTrack(prev, true);
  }

  addUploadedTrack(file) {
    const url = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    const track = {
      id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${cleanName}（本地）`,
      type: 'audio',
      src: url,
      blob: file,
      isUploaded: true,
      isObjectUrl: true,
      createdAt: Date.now(),
    };
    this.tracks.push(track);
    this.selectTrack(this.tracks.length - 1, true);
    return track;
  }

  removeUploadedTrack(trackId) {
    const idx = this.tracks.findIndex((t) => t.id === trackId && t.isUploaded);
    if (idx < 0) return false;
    const removed = this.tracks[idx];
    const wasCurrent = idx === this.currentIndex;
    const wasPlaying = this.isPlaying;

    if (wasCurrent) {
      this._stopAllPlayback();
    }
    if (removed.isObjectUrl && removed.src) {
      URL.revokeObjectURL(removed.src);
    }

    this.tracks.splice(idx, 1);
    if (this.currentIndex >= this.tracks.length) {
      this.currentIndex = 0;
    } else if (idx < this.currentIndex) {
      this.currentIndex -= 1;
    }

    if (wasCurrent && wasPlaying) {
      this.play();
    } else {
      this._emitChange();
    }
    return true;
  }

  clearUploadedTracks() {
    const cur = this.getCurrentTrack();
    const curWasUploaded = cur?.isUploaded;
    const wasPlaying = this.isPlaying;
    if (curWasUploaded) {
      this._stopAllPlayback();
      this.isPlaying = false;
    }
    this.tracks.forEach((t) => {
      if (t.isUploaded && t.isObjectUrl && t.src) {
        URL.revokeObjectURL(t.src);
      }
    });
    this.tracks = this.tracks.filter((t) => !t.isUploaded);
    if (this.currentIndex >= this.tracks.length) {
      this.currentIndex = 0;
    }
    if (curWasUploaded && wasPlaying) {
      this.play();
    } else {
      this._emitChange();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val)));
    this.audioEl.volume = this.volume;
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.42, this.audioCtx.currentTime, 0.05);
    }
  }

  _emitChange(notice = '') {
    if (this.callbacks.onChange) {
      this.callbacks.onChange({
        isPlaying: this.isPlaying,
        currentIndex: this.currentIndex,
        track: this.getCurrentTrack(),
        tracks: this.tracks,
        volume: this.volume,
        notice,
      });
    }
  }
}
