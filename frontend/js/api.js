/**
 * api.js — Backend integration layer
 * Replace BASE_URL with your Flask/FastAPI server address
 */
const API = {
  BASE_URL: 'http://localhost:5000',  // ← change to your backend URL
  pollingInterval: null,
  isConnected: false,

  /** Check if the backend is reachable */
  async checkConnection() {
    try {
      const res = await fetch(`${this.BASE_URL}/health`, { signal: AbortSignal.timeout(2000) });
      this.isConnected = res.ok;
    } catch {
      this.isConnected = false;
    }
    updateConnectionStatus(this.isConnected);
    return this.isConnected;
  },

  /** Fetch the latest emotion analysis frame from the backend
   *  Expected response:
   *  {
   *    "emotion": "happy",
   *    "confidence": 91,
   *    "stress_level": "Low",   // "Low" | "Medium" | "High"
   *    "difficulty": "Medium",  // "Easy" | "Medium" | "Hard"
   *    "emotion_scores": {
   *      "happy": 0.91, "neutral": 0.05, "sad": 0.01,
   *      "angry": 0.01, "surprised": 0.01, "stressed": 0.01
   *    }
   *  }
   */
  async getEmotionData() {
    const res = await fetch(`${this.BASE_URL}/emotion`);
    if (!res.ok) throw new Error('API error');
    return res.json();
  },

  /** Fetch the quiz question for given difficulty */
  async getQuestion(difficulty = 'medium') {
    const res = await fetch(`${this.BASE_URL}/quiz?difficulty=${difficulty}`);
    if (!res.ok) throw new Error('API error');
    return res.json();
    /**
     * Expected:
     * { "question": "...", "options": ["A","B","C","D"], "answer": 1, "difficulty": "Medium" }
     */
  },

  /** Submit an answer */
  async submitAnswer(questionId, answerIdx) {
    const res = await fetch(`${this.BASE_URL}/quiz/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question_id: questionId, answer: answerIdx }),
    });
    return res.json();
  },

  /** Get session analytics summary */
  async getSessionData() {
    const res = await fetch(`${this.BASE_URL}/session`);
    return res.json();
  },

  /** Start polling the emotion endpoint every N ms */
  startPolling(callback, intervalMs = 500) {
    this.stopPolling();
    this.pollingInterval = setInterval(async () => {
      try {
        const data = await this.getEmotionData();
        callback(data);
      } catch (err) {
        // Backend not reachable — use demo mode
        callback(null);
      }
    }, intervalMs);
  },

  stopPolling() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  },

  /** Webcam stream URL (MJPEG from OpenCV backend) */
  streamURL() {
    return `${this.BASE_URL}/video_feed`;
  },
};
