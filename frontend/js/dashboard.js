/**
 * dashboard.js — Emotion analytics & charts
 */

const Dashboard = {
  timelineData: [],
  maxPoints: 60,
  colorMap: {
    happy: '#10b981', neutral: '#6366f1', fear: '#f59e0b',
    sad: '#3b82f6', angry: '#ef4444', surprise: '#8b5cf6', disgust: '#ec4899',
  },

  updateEmotionBars(scores) {
    if (!scores) return;
    const entries = Object.entries(scores);
    entries.forEach(([emotion, val]) => {
      const pct = Math.round(val * 100);
      const fillEl = document.getElementById(`emo${capitalize(emotion)}`);
      const pctEl = document.getElementById(`pct${capitalize(emotion)}`);
      if (fillEl) fillEl.style.width = pct + '%';
      if (pctEl) pctEl.textContent = pct + '%';
    });
  },

  updatePerformance(score, accuracy, focus) {
    setCircle('perfScore', score); setCircle('perfAcc', accuracy); setCircle('perfFocus', focus);
    document.getElementById('perfScoreNum').textContent = score + '%';
    document.getElementById('perfAccNum').textContent = accuracy + '%';
    document.getElementById('perfFocusNum').textContent = focus + '%';
  },

  updateQuickStats(state) {
    document.getElementById('qDuration').textContent = formatTime(state.duration);
    document.getElementById('qQuestions').textContent = state.questions;
    document.getElementById('qCorrect').textContent = state.correct;
    document.getElementById('qDomEmotion').textContent = capitalize(state.dominantEmotion || '—');
  },

  addTimelinePoint(emotion) {
    this.timelineData.push({ emotion, time: Date.now() });
    if (this.timelineData.length > this.maxPoints) this.timelineData.shift();
    this.drawTimeline();
  },

  drawTimeline() {
    const canvas = document.getElementById('timelineCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth || 800;
    const W = canvas.width, H = 120;
    ctx.clearRect(0, 0, W, H);

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const y = (H / 4) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const emotions = Object.keys(this.colorMap);
    const pts = this.timelineData;
    if (pts.length < 2) return;
    const step = W / (this.maxPoints - 1);

    emotions.forEach(em => {
      const relevantPts = pts.map((p, i) => ({ x: (i / (this.maxPoints - 1)) * W, active: p.emotion === em }));
      ctx.beginPath();
      ctx.strokeStyle = this.colorMap[em];
      ctx.lineWidth = 2;
      ctx.shadowColor = this.colorMap[em];
      ctx.shadowBlur = 6;
      let started = false;
      relevantPts.forEach(p => {
        const y = p.active ? 20 : H - 20;
        if (!started) { ctx.moveTo(p.x, y); started = true; }
        else ctx.lineTo(p.x, y);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;
    });

    // Emotion legend
    ctx.font = '10px Inter';
    ctx.textBaseline = 'middle';
    let lx = 0;
    emotions.forEach(em => {
      ctx.fillStyle = this.colorMap[em];
      ctx.fillRect(lx, H - 12, 10, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillText(em, lx + 13, H - 8);
      lx += ctx.measureText(em).width + 28;
    });
  },

  syncToReport(state) {
    const el = (id) => document.getElementById(id);
    el('rQuestions').textContent = state.questions;
    el('rCorrect').textContent = state.correct;
    el('rStress').textContent = state.stressLevel || '—';
    el('rDomEmotion').textContent = capitalize(state.dominantEmotion || '—');
    el('rDifficulty').textContent = capitalize(state.difficulty || '—');
    el('rDuration').textContent = formatTime(state.duration);
    const score = state.questions > 0 ? Math.round((state.correct / state.questions) * 100) : 0;
    el('reportScoreBig').textContent = score + '%';
    el('reportFeedback').textContent = generateFeedback(score, state.stressLevel, state.dominantEmotion);
    el('reportSubFeedback').textContent = `Session duration: ${formatTime(state.duration)} · Questions attempted: ${state.questions}`;
    // Report breakdown bars
    const scores = state.emotionScores || {};
    const barsMap = { happy: 'rHappy', neutral: 'rNeutral', stressed: 'rStressed', sad: 'rSad', angry: 'rAngry' };
    Object.entries(barsMap).forEach(([em, id]) => {
      const pct = Math.round((scores[em] || 0) * 100);
      const el2 = document.getElementById(id);
      const pctEl = document.getElementById(id + 'Pct');
      if (el2) el2.style.width = pct + '%';
      if (pctEl) pctEl.textContent = pct + '%';
    });
    // AI Recs
    const recs = generateRecommendations(score, state.stressLevel, state.dominantEmotion);
    el('aiRecs').innerHTML = recs.map(r => `<div class="rec-item"><span class="rec-dot" style="--rc:${r.color}"></span>${r.text}</div>`).join('');
  },
};

function generateFeedback(score, stress, emotion) {
  if (score >= 80) return `Excellent performance! You scored ${score}% under ${stress || 'moderate'} stress conditions.`;
  if (score >= 60) return `Good effort! You performed well under ${stress || 'medium'} stress. Keep practicing to improve.`;
  if (score >= 40) return `You showed resilience under ${stress || 'high'} stress. Focus on relaxation techniques.`;
  return `The session detected high stress. Consider a break and attempt again in a calm state.`;
}

function generateRecommendations(score, stress, emotion) {
  const recs = [];
  if (stress === 'High') recs.push({ text: 'Practice deep breathing or mindfulness before your next session to reduce stress.', color: '#f59e0b' });
  if (score < 60) recs.push({ text: 'Review core concepts and attempt easier difficulty first.', color: '#6366f1' });
  if (emotion === 'sad' || emotion === 'angry') recs.push({ text: 'Emotional state detected as negative — take a short break for better focus.', color: '#ef4444' });
  if (score >= 80) recs.push({ text: 'Outstanding! Try increasing the quiz difficulty for a greater challenge.', color: '#10b981' });
  recs.push({ text: 'Consistent sessions improve both emotional regulation and learning outcomes.', color: '#22d3ee' });
  return recs;
}

function setCircle(id, pct) {
  const el = document.getElementById(id);
  if (el) el.style.setProperty('--pct', pct);
}
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
function formatTime(secs) {
  if (!secs) return '0:00';
  const m = Math.floor(secs / 60), s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
