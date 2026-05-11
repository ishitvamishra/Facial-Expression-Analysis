/**
 * app.js — Main application controller
 */

// ── Global State ──
const AppState = {
  currentPage: 'landing',
  isMonitoring: false,
  sessionStartTime: null,
  sessionTimerInterval: null,
  videoRefreshInterval: null,
  demoInterval: null,
  sessionData: {
    questions: 0, correct: 0, score: 0, duration: 0,
    stressLevel: 'Low', difficulty: 'Medium',
    dominantEmotion: 'neutral', emotionScores: {},
    emotionHistory: { happy: 0, neutral: 0, fear: 0, sad: 0, angry: 0, surprise: 0, disgust: 0 },
    totalFrames: 0,
  },
};

// Demo data for offline mode — keys match FER library output
const DEMO_EMOTIONS = ['happy','neutral','neutral','fear','happy','sad','surprise','neutral','happy','neutral'];
let demoIdx = 0;

function getDemoData() {
  const em = DEMO_EMOTIONS[demoIdx % DEMO_EMOTIONS.length]; demoIdx++;
  const confidenceMap = { happy: 87, neutral: 79, fear: 68, sad: 73, surprise: 82, angry: 65, disgust: 60 };
  const stressMap = { happy: 'Low', neutral: 'Medium', fear: 'High', sad: 'High', surprise: 'Low', angry: 'High', disgust: 'High' };
  const stress = stressMap[em] || 'Medium';
  const scores = { angry: 0.02, disgust: 0.01, fear: 0.02, happy: 0.05, sad: 0.03, surprise: 0.02, neutral: 0.05 };
  scores[em] = (confidenceMap[em] || 75) / 100;
  return {
    emotion: em,
    confidence: confidenceMap[em] || 75,
    stress_level: stress,
    difficulty: stress === 'High' ? 'Easy' : stress === 'Low' ? 'Hard' : 'Medium',
    emotion_scores: scores,
  };
}

// ── Navigation ──
function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  const pageEl = document.getElementById(`page-${page}`);
  if (pageEl) { pageEl.classList.add('active'); AppState.currentPage = page; }
  const navLink = document.querySelector(`[data-page="${page}"]`);
  if (navLink) navLink.classList.add('active');
  if (page === 'dashboard') { Dashboard.updatePerformance(AppState.sessionData.score, Math.round((AppState.sessionData.correct / Math.max(1, AppState.sessionData.questions)) * 100), 75); Dashboard.updateQuickStats(AppState.sessionData); Dashboard.drawTimeline(); }
  if (page === 'report') { Dashboard.syncToReport(AppState.sessionData); }
}

// ── Connection Status ──
function updateConnectionStatus(online) {
  const dot = document.getElementById('apiStatus');
  const txt = document.getElementById('apiStatusText');
  dot.className = 'status-dot ' + (online ? 'online' : 'offline');
  txt.textContent = online ? 'Backend Online' : 'Demo Mode';
}

// ── Session Timer ──
function startSessionTimer() {
  AppState.sessionStartTime = Date.now();
  AppState.sessionTimerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - AppState.sessionStartTime) / 1000);
    AppState.sessionData.duration = elapsed;
    document.getElementById('sessionTimer').textContent = formatTime(elapsed);
  }, 1000);
}
function stopSessionTimer() { clearInterval(AppState.sessionTimerInterval); }

// ── Emotion UI Update ── (keys match FER: angry, disgust, fear, happy, sad, surprise, neutral)
const EMOTION_ICONS = { happy:'😊', neutral:'😐', fear:'😰', sad:'😢', angry:'😡', surprise:'😲', disgust:'🤢' };

function updateEmotionUI(data) {
  if (!data) return;
  const { emotion, confidence, stress_level, difficulty, emotion_scores } = data;
  const state = AppState.sessionData;

  // Update history
  state.emotionHistory[emotion] = (state.emotionHistory[emotion] || 0) + 1;
  state.totalFrames++;
  state.stressLevel = stress_level;
  state.difficulty = difficulty;
  state.emotionScores = computeEmotionPercentages(state.emotionHistory, state.totalFrames);
  state.dominantEmotion = getDominant(state.emotionHistory);

  // Current Emotion card
  document.getElementById('currentEmotion').textContent = `${EMOTION_ICONS[emotion] || '🤔'} ${capitalize(emotion)}`;
  document.getElementById('emotionSub').textContent = `Detected with ${confidence}% confidence`;

  // Mini emotion bars
  const barsContainer = document.getElementById('emotionBars');
  if (emotion_scores && barsContainer) {
    barsContainer.innerHTML = Object.entries(emotion_scores).map(([em, val]) =>
      `<div class="emo-mini-row">
        <span class="emo-mini-label">${capitalize(em)}</span>
        <div class="emo-mini-track"><div class="emo-mini-fill" style="width:${Math.round(val*100)}%;background:${Dashboard.colorMap[em]||'#6366f1'}"></div></div>
        <span class="emo-mini-pct">${Math.round(val*100)}%</span>
       </div>`
    ).join('');
  }

  // Confidence ring
  document.getElementById('confidenceValue').textContent = confidence + '%';
  document.getElementById('confidenceRingLabel').textContent = confidence + '%';
  const circ = document.getElementById('confidenceRing');
  if (circ) circ.style.strokeDashoffset = 314 - (314 * confidence / 100);

  // Stress
  const stressMap = { Low: 20, Medium: 55, High: 90 };
  const stressPct = stressMap[stress_level] || 50;
  document.getElementById('stressValue').textContent = stress_level;
  document.getElementById('stressFill').style.width = stressPct + '%';
  const stressCard = document.getElementById('cardStress');
  stressCard.style.borderColor = stress_level === 'High' ? 'rgba(239,68,68,0.4)' : stress_level === 'Medium' ? 'rgba(245,158,11,0.3)' : 'rgba(16,185,129,0.3)';

  // Difficulty
  document.getElementById('difficultyValue').textContent = difficulty;
  ['badgeEasy','badgeMedium','badgeHard'].forEach(id => document.getElementById(id).classList.remove('active'));
  document.getElementById(`badge${difficulty}`).classList.add('active');

  // AI Status
  document.getElementById('aiStatusText').textContent = '● AI Monitoring Active';
  document.getElementById('aiIndicator').querySelector('.pulse-core').classList.add('active');

  // Quiz adapt
  QuizEngine.adaptDifficulty(stress_level);

  // Dashboard timeline
  Dashboard.addTimelinePoint(emotion);
  Dashboard.updateEmotionBars(state.emotionScores);
  Dashboard.updateQuickStats(state);
  Dashboard.updatePerformance(state.score, Math.round((state.correct / Math.max(1, state.questions)) * 100), calculateFocus(emotion));
}

function computeEmotionPercentages(history, total) {
  if (total === 0) return {};
  const result = {};
  Object.entries(history).forEach(([em, cnt]) => { result[em] = cnt / total; });
  return result;
}

function getDominant(history) {
  return Object.entries(history).sort((a, b) => b[1] - a[1])[0]?.[0] || 'neutral';
}

function calculateFocus(emotion) {
  const focusMap = { happy: 85, neutral: 80, surprised: 70, stressed: 45, sad: 40, angry: 30, fear: 35 };
  return focusMap[emotion] || 60;
}

// ── Camera Controls ──
function refreshCameraFrame() {
  const streamEl = document.getElementById('webcamStream');
  streamEl.src = `${API.streamURL()}?t=${Date.now()}`;
}

function startCamera() {
  const streamEl = document.getElementById('webcamStream');
  const placeholder = document.getElementById('webcamPlaceholder');

  streamEl.onerror = () => {
    streamEl.style.display = 'none';
    placeholder.style.display = 'flex';
    placeholder.innerHTML = `
      <div class="cam-icon" style="opacity:0.3">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
      </div>
      <p style="color:#94a3b8">Backend stream unavailable</p>
      <span>Start <code>backend.py</code> for live webcam feed</span>`;
  };

  streamEl.style.display = 'block';
  placeholder.style.display = 'none';
  refreshCameraFrame();
  AppState.videoRefreshInterval = setInterval(refreshCameraFrame, 500);

  AppState.isMonitoring = true;
  document.getElementById('startCamBtn').disabled = true;
  document.getElementById('stopCamBtn').disabled = false;
  startSessionTimer();

  // Poll /emotion every 600ms; fallback to demo data if backend is down
  API.startPolling((data) => {
    updateEmotionUI(data || getDemoData());
  }, 600);

  // Check connection status and show appropriate toast
  API.checkConnection().then(online => {
    updateConnectionStatus(online);
    showToast(online
      ? '✅ Backend connected — live emotion analysis active'
      : '⚠️ Demo Mode — run backend.py for real detection');
  });
}

function stopCamera() {
  if (AppState.videoRefreshInterval) {
    clearInterval(AppState.videoRefreshInterval);
    AppState.videoRefreshInterval = null;
  }
  const streamEl = document.getElementById('webcamStream');
  streamEl.src = ''; streamEl.style.display = 'none';
  document.getElementById('webcamPlaceholder').style.display = 'flex';
  AppState.isMonitoring = false;
  document.getElementById('startCamBtn').disabled = false;
  document.getElementById('stopCamBtn').disabled = true;
  document.getElementById('aiStatusText').textContent = 'AI Monitoring Inactive';
  document.getElementById('aiIndicator').querySelector('.pulse-core').classList.remove('active');
  stopSessionTimer();
  API.stopPolling();
  showToast('Session stopped');
}

// ── Toast ──
let toastTimeout;
function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toastMsg').textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 3500);
}

// ── Init ──
document.addEventListener('DOMContentLoaded', () => {
  // Nav links
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => { e.preventDefault(); navigateTo(link.dataset.page); });
  });

  // Landing page buttons
  document.getElementById('startAssessment').addEventListener('click', () => navigateTo('analysis'));
  document.getElementById('viewDemoBtn').addEventListener('click', () => navigateTo('dashboard'));

  // Camera controls
  document.getElementById('startCamBtn').addEventListener('click', startCamera);
  document.getElementById('stopCamBtn').addEventListener('click', stopCamera);
  document.getElementById('snapshotBtn').addEventListener('click', () => showToast('Snapshot saved!'));

  // Dashboard
  document.getElementById('refreshDashboard').addEventListener('click', () => {
    Dashboard.updateEmotionBars(AppState.sessionData.emotionScores);
    Dashboard.updatePerformance(AppState.sessionData.score, Math.round((AppState.sessionData.correct / Math.max(1, AppState.sessionData.questions)) * 100), 75);
    Dashboard.updateQuickStats(AppState.sessionData);
    Dashboard.drawTimeline();
    showToast('Dashboard refreshed');
  });
  document.getElementById('goToReportBtn').addEventListener('click', () => navigateTo('report'));
  document.getElementById('downloadReport').addEventListener('click', () => { window.print(); showToast('Printing report...'); });
  document.getElementById('newSession').addEventListener('click', () => {
    AppState.sessionData = { questions:0, correct:0, score:0, duration:0, stressLevel:'Low', difficulty:'Medium', dominantEmotion:'neutral', emotionScores:{}, emotionHistory:{happy:0,neutral:0,fear:0,sad:0,angry:0,surprise:0,disgust:0}, totalFrames:0 };
    navigateTo('landing');
  });

  // Quiz
  QuizEngine.init();

  // Check backend
  API.checkConnection().then(online => {
    updateConnectionStatus(online);
  });

  // Add SVG gradient def for confidence ring
  const svgDefs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svgDefs.style.position = 'absolute'; svgDefs.style.width = '0'; svgDefs.style.height = '0';
  svgDefs.innerHTML = `<defs><linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" style="stop-color:#6366f1"/><stop offset="100%" style="stop-color:#22d3ee"/></linearGradient></defs>`;
  document.body.prepend(svgDefs);
});
