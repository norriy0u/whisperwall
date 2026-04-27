/* ===== ui.js — User Interface and App Initialization ===== */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Three.js Scene
  App.init();

  // DOM Elements
  const modalOverlay = document.getElementById('modal-overlay');
  const openModalBtn = document.getElementById('open-modal-btn');
  const closeModalBtn = document.getElementById('modal-close');
  const recordBtn = document.getElementById('record-btn');
  const releaseBtn = document.getElementById('release-btn');
  const catPills = document.querySelectorAll('.cat-pill');
  const nameInput = document.getElementById('whisper-name');
  
  const countdownDisplay = document.getElementById('countdown-display');
  const countdownNum = document.getElementById('countdown-num');
  const waveformCanvas = document.getElementById('waveform-canvas');
  const recStatus = document.getElementById('rec-status');
  const recTimer = document.getElementById('rec-timer');
  const recSec = document.getElementById('rec-sec');

  let currentCategory = 'peaceful';
  let isRecording = false;
  let whisperBase64 = null;
  let recInterval = null;
  let secCount = 0;
  
  updateMoodCounts();

  // Category Selection
  catPills.forEach(pill => {
    pill.addEventListener('click', () => {
      catPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentCategory = pill.dataset.cat;
    });
  });

  // Modal Open/Close
  openModalBtn.addEventListener('click', () => {
    WhisperAudio.getCtx(); // ensure context is running
    modalOverlay.classList.remove('hidden');
    resetModal();
  });

  closeModalBtn.addEventListener('click', () => {
    if (isRecording) stopRec();
    modalOverlay.classList.add('hidden');
  });

  // Recording Logic
  recordBtn.addEventListener('click', async () => {
    if (isRecording) {
      await stopRec();
    } else {
      startCountdown();
    }
  });

  async function startCountdown() {
    recordBtn.disabled = true;
    releaseBtn.disabled = true;
    waveformCanvas.style.display = 'none';
    countdownDisplay.classList.remove('hidden');
    recStatus.textContent = "Get ready...";
    
    for (let i = 3; i > 0; i--) {
      countdownNum.textContent = i;
      await new Promise(r => setTimeout(r, 1000));
    }
    
    countdownDisplay.classList.add('hidden');
    waveformCanvas.style.display = 'block';
    startRec();
  }

  async function startRec() {
    isRecording = true;
    whisperBase64 = null;
    recordBtn.disabled = false;
    recordBtn.classList.add('recording');
    recordBtn.innerHTML = "⏹ Stop";
    releaseBtn.disabled = true;
    
    recTimer.classList.remove('hidden');
    recStatus.textContent = "Recording your whisper...";
    secCount = 0;
    recSec.textContent = secCount;

    try {
      await WhisperAudio.startRecording(waveformCanvas);
      
      recInterval = setInterval(async () => {
        secCount++;
        recSec.textContent = secCount;
        if (secCount >= 5) {
          await stopRec();
        }
      }, 1000);
      
    } catch (e) {
      console.error(e);
      alert("Microphone access denied or error occurred.");
      resetModal();
    }
  }

  async function stopRec() {
    isRecording = false;
    clearInterval(recInterval);
    
    recordBtn.classList.remove('recording');
    recordBtn.innerHTML = "↻ Re-record";
    recStatus.innerHTML = "Whisper captured. <strong>Ready to release.</strong>";
    
    whisperBase64 = await WhisperAudio.stopRecording();
    releaseBtn.disabled = false;
  }

  function resetModal() {
    isRecording = false;
    whisperBase64 = null;
    clearInterval(recInterval);
    
    recordBtn.classList.remove('recording');
    recordBtn.disabled = false;
    recordBtn.innerHTML = "⏺ Record";
    releaseBtn.disabled = true;
    
    countdownDisplay.classList.add('hidden');
    waveformCanvas.style.display = 'block';
    
    recTimer.classList.add('hidden');
    recStatus.innerHTML = "Press <strong>Record</strong> to begin";
    
    // clear canvas visually
    const ctx = waveformCanvas.getContext('2d');
    if(ctx) ctx.clearRect(0, 0, waveformCanvas.width, waveformCanvas.height);
  }

  // Release Whisper
  releaseBtn.addEventListener('click', () => {
    if (!whisperBase64) return;
    
    const name = nameInput.value.trim() || "Stranger";
    
    App.addWhisper({
      name: name,
      category: currentCategory,
      audio: whisperBase64
    });
    
    updateMoodCounts();
    modalOverlay.classList.add('hidden');
  });

  // Mood Counter Updates
  function updateMoodCounts() {
    const saved = JSON.parse(localStorage.getItem('whisper_ripples') || '[]');
    const counts = { peaceful:0, mysterious:0, funny:0, sad:0, fierce:0 };
    
    saved.forEach(w => {
      if (counts[w.category] !== undefined) counts[w.category]++;
    });
    
    Object.keys(counts).forEach(cat => {
      const el = document.getElementById('cnt-' + cat);
      if (el) el.textContent = counts[cat];
    });
  }
});
