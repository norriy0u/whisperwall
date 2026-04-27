/* ===== audio.js — Web Audio API: ambient soundscape + recording ===== */

window.WhisperAudio = (function () {

  let ctx = null;

  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /* ── Pink noise generator ────────────────────────────────────────── */
  function createPinkNoise(ctx) {
    const bufferSize = 4096;
    let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
    const node = ctx.createScriptProcessor(bufferSize, 1, 1);
    node.onaudioprocess = function (e) {
      const out = e.outputBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const w = Math.random() * 2 - 1;
        b0 = .99886*b0 + w*.0555179; b1 = .99332*b1 + w*.0750759;
        b2 = .96900*b2 + w*.1538520; b3 = .86650*b3 + w*.3104856;
        b4 = .55000*b4 + w*.5329522; b5 = -.7616*b5 - w*.0168980;
        out[i] = (b0+b1+b2+b3+b4+b5+b6+w*.5362) * 0.11;
        b6 = w * 0.115926;
      }
    };
    return node;
  }

  /* ── Ambient soundscape ──────────────────────────────────────────── */
  let ambientStarted = false;
  function startAmbient() {
    if (ambientStarted) return;
    ambientStarted = true;
    const c = getCtx();

    // Water: pink noise → lowpass 200 Hz, very soft
    const masterGain = c.createGain(); masterGain.gain.value = 0.18;
    masterGain.connect(c.destination);

    const pink = createPinkNoise(c);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 200;
    pink.connect(lp); lp.connect(masterGain);

    // Wind: noise → bandpass 100-400 Hz, sweeping gain
    const windNoise = createPinkNoise(c);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 220; bp.Q.value = 0.8;
    const windGain = c.createGain(); windGain.gain.value = 0;
    windNoise.connect(bp); bp.connect(windGain); windGain.connect(masterGain);

    function sweepWind() {
      const g = windGain.gain;
      const now = c.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(0, now);
      g.linearRampToValueAtTime(0.6, now + 3);
      g.linearRampToValueAtTime(0, now + 6);
      const next = 8 + Math.random() * 14;
      setTimeout(sweepWind, next * 1000);
    }
    setTimeout(sweepWind, 4000 + Math.random() * 6000);

    // Night insect: 1800 Hz sine, soft AM
    const insect = c.createOscillator();
    insect.type = 'sine'; insect.frequency.value = 1800;
    const insectGain = c.createGain(); insectGain.gain.value = 0.004;
    insect.connect(insectGain); insectGain.connect(masterGain);
    insect.start();

    // AM: slow LFO
    const lfo = c.createOscillator(); lfo.frequency.value = 6;
    const lfoGain = c.createGain(); lfoGain.gain.value = 0.003;
    lfo.connect(lfoGain); lfoGain.connect(insectGain.gain);
    lfo.start();
  }

  /* ── Decode base64 audio ─────────────────────────────────────────── */
  async function decodeBase64(b64) {
    const c = getCtx();
    const raw = atob(b64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return await c.decodeAudioData(bytes.buffer.slice(0));
  }

  /* ── Play whisper ────────────────────────────────────────────────── */
  function playWhisper(b64, onStart, onEnd) {
    const c = getCtx();
    startAmbient();
    decodeBase64(b64).then(buffer => {
      const src = c.createBufferSource();
      src.buffer = buffer;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, c.currentTime);
      gain.gain.linearRampToValueAtTime(0.75, c.currentTime + 0.3);
      gain.gain.setValueAtTime(0.75, c.currentTime + buffer.duration - 0.4);
      gain.gain.linearRampToValueAtTime(0, c.currentTime + buffer.duration);
      src.connect(gain); gain.connect(c.destination);
      src.start();
      if (onStart) onStart();
      src.onended = () => { if (onEnd) onEnd(); };
    }).catch(console.error);
  }

  /* ── Recording ───────────────────────────────────────────────────── */
  let mediaRecorder = null;
  let analyser = null;
  let chunks = [];
  let recStream = null;

  async function startRecording(waveformCanvas) {
    const c = getCtx();
    startAmbient();
    recStream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Analyser for waveform
    const src = c.createMediaStreamSource(recStream);
    analyser = c.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);

    chunks = [];
    const options = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? { mimeType: 'audio/webm;codecs=opus' }
      : {};
    mediaRecorder = new MediaRecorder(recStream, options);
    mediaRecorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
    mediaRecorder.start(100);

    // Draw waveform
    drawWaveform(waveformCanvas);
    return analyser;
  }

  let waveAF = null;
  function drawWaveform(canvas) {
    if (!canvas || !analyser) return;
    const ctx2d = canvas.getContext('2d');
    const W = canvas.width = canvas.offsetWidth * devicePixelRatio;
    const H = canvas.height = canvas.offsetHeight * devicePixelRatio;
    const data = new Uint8Array(analyser.frequencyBinCount);

    function frame() {
      waveAF = requestAnimationFrame(frame);
      analyser.getByteTimeDomainData(data);
      ctx2d.clearRect(0, 0, W, H);
      ctx2d.strokeStyle = 'rgba(100,160,255,0.7)';
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      const step = W / data.length;
      for (let i = 0; i < data.length; i++) {
        const y = (data[i] / 128 - 1) * (H / 2) + H / 2;
        i === 0 ? ctx2d.moveTo(0, y) : ctx2d.lineTo(i * step, y);
      }
      ctx2d.stroke();
    }
    frame();
  }

  function stopRecording() {
    return new Promise(resolve => {
      if (!mediaRecorder) return resolve(null);
      mediaRecorder.onstop = () => {
        cancelAnimationFrame(waveAF);
        const blob = new Blob(chunks, { type: mediaRecorder.mimeType });
        const reader = new FileReader();
        reader.onload = () => {
          const b64 = reader.result.split(',')[1];
          resolve(b64);
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorder.stop();
      recStream.getTracks().forEach(t => t.stop());
      analyser = null;
    });
  }

  return { startAmbient, startRecording, stopRecording, playWhisper, getCtx };
})();
