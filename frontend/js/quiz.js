/**
 * quiz.js — Adaptive quiz logic
 */

const QUESTIONS = {
  easy: [
    { q: "What does CPU stand for?", opts: ["Central Processing Unit","Control Process Unit","Computer Power Unit","Central Program Utility"], ans: 0 },
    { q: "Which part of the brain controls basic survival functions?", opts: ["Cerebrum","Cerebellum","Brain stem","Hippocampus"], ans: 2 },
    { q: "What is the primary function of RAM?", opts: ["Long-term storage","Processing graphics","Temporary data storage","Powering the CPU"], ans: 2 },
    { q: "What year was Python first released?", opts: ["1985","1991","2000","1998"], ans: 1 },
  ],
  medium: [
    { q: "What is the primary function of the hippocampus in the human brain?", opts: ["Motor coordination","Memory formation and spatial navigation","Heart rate regulation","Processing vision"], ans: 1 },
    { q: "Which algorithm is used in facial recognition systems for feature extraction?", opts: ["Linear Regression","Naive Bayes","Convolutional Neural Networks","K-Means Clustering"], ans: 2 },
    { q: "What does 'overfitting' mean in machine learning?", opts: ["Model too simple","Model memorizes training data, fails on new data","Model trains too slowly","Dataset is too large"], ans: 1 },
    { q: "In OpenCV, which function captures video from a webcam?", opts: ["cv2.imread()","cv2.VideoCapture()","cv2.imshow()","cv2.waitKey()"], ans: 1 },
  ],
  hard: [
    { q: "Which loss function is typically used in multi-class emotion classification?", opts: ["Mean Squared Error","Binary Cross-Entropy","Categorical Cross-Entropy","Hinge Loss"], ans: 2 },
    { q: "What is the Viola-Jones algorithm primarily used for?", opts: ["Image segmentation","Object detection (face detection)","Edge detection","Image compression"], ans: 1 },
    { q: "In transfer learning for emotion recognition, which pre-trained model is most commonly fine-tuned?", opts: ["VGG16 / ResNet","BERT","GPT-3","LSTM"], ans: 0 },
    { q: "Action Unit (AU) coding is part of which facial analysis system?", opts: ["DeepFace","FACS (Facial Action Coding System)","OpenFace","Dlib"], ans: 1 },
  ],
};

const QuizEngine = {
  currentDifficulty: 'medium',
  nextDifficulty: 'medium',
  currentIdx: 0,
  questionList: [],
  answers: [],
  score: 0,
  timerInterval: null,
  timeLeft: 30,

  init() {
    this.loadQuestions('medium');
    this.render();
    document.querySelectorAll('.quiz-opt').forEach(btn => {
      btn.addEventListener('click', (e) => this.selectOption(parseInt(e.target.dataset.idx)));
    });
    document.getElementById('nextQuestion').addEventListener('click', () => this.nextQuestion());
  },

  loadQuestions(difficulty) {
    this.currentDifficulty = difficulty;
    this.nextDifficulty = difficulty;
    this.currentIdx = 0;
    this.answers = [];
    this.score = 0;
    this.updateDifficultyBadge(difficulty);
  },

  adaptDifficulty(stressLevel) {
    const map = { Low: 'hard', Medium: 'medium', High: 'easy' };
    const newDiff = map[stressLevel] || 'medium';
    if (newDiff !== this.nextDifficulty) {
      this.nextDifficulty = newDiff;
      showToast(`Next question will be ${newDiff.charAt(0).toUpperCase() + newDiff.slice(1)} based on stress`);
    }
  },

  render() {
    const pool = QUESTIONS[this.currentDifficulty];
    const q = pool[this.currentIdx % pool.length];
    const total = 10;
    document.getElementById('quizQuestion').textContent = q.q;
    document.getElementById('quizCount').textContent = `Q ${Math.min(this.currentIdx + 1, total)} / ${total}`;
    const opts = document.querySelectorAll('.quiz-opt');
    opts.forEach((btn, i) => {
      btn.textContent = `${String.fromCharCode(65 + i)}. ${q.opts[i]}`;
      btn.className = 'quiz-opt';
      btn.disabled = false;
    });
    this.startTimer();
  },

  selectOption(idx) {
    const pool = QUESTIONS[this.currentDifficulty];
    const q = pool[this.currentIdx % pool.length];
    const opts = document.querySelectorAll('.quiz-opt');
    opts.forEach(b => b.disabled = true);
    opts[idx].classList.add('selected');
    if (idx === q.ans) {
      opts[idx].classList.add('correct');
      this.score++;
      AppState.sessionData.correct++;
    } else {
      opts[idx].classList.add('wrong');
      opts[q.ans].classList.add('correct');
    }
    this.answers.push({ question: q.q, selected: idx, correct: q.ans });
    this.stopTimer();
    AppState.sessionData.questions++;
    AppState.sessionData.score = Math.round((this.score / (this.currentIdx + 1)) * 100);
  },

  nextQuestion() {
    if (this.nextDifficulty !== this.currentDifficulty) {
      this.currentDifficulty = this.nextDifficulty;
      this.updateDifficultyBadge(this.currentDifficulty);
    }
    this.currentIdx++;
    this.render();
  },

  startTimer() {
    this.timeLeft = 30;
    this.stopTimer();
    const fill = document.getElementById('quizTimerFill');
    fill.style.transition = 'none';
    fill.style.width = '100%';
    setTimeout(() => {
      fill.style.transition = 'width 30s linear';
      fill.style.width = '0%';
    }, 50);
    this.timerInterval = setInterval(() => {
      this.timeLeft--;
      if (this.timeLeft <= 0) {
        this.stopTimer();
        this.nextQuestion();
      }
    }, 1000);
  },

  stopTimer() { clearInterval(this.timerInterval); },

  updateDifficultyBadge(diff) {
    const badge = document.getElementById('quizDiffBadge');
    badge.textContent = diff.charAt(0).toUpperCase() + diff.slice(1);
    badge.className = 'quiz-badge';
    if (diff === 'easy') { badge.style.background = 'rgba(16,185,129,0.15)'; badge.style.color = '#10b981'; badge.style.border = '1px solid rgba(16,185,129,0.3)'; }
    else if (diff === 'medium') { badge.style.background = 'rgba(245,158,11,0.15)'; badge.style.color = '#f59e0b'; badge.style.border = '1px solid rgba(245,158,11,0.3)'; }
    else { badge.style.background = 'rgba(239,68,68,0.15)'; badge.style.color = '#ef4444'; badge.style.border = '1px solid rgba(239,68,68,0.3)'; }
    ['badgeEasy','badgeMedium','badgeHard'].forEach(id => document.getElementById(id).classList.remove('active'));
    document.getElementById(`badge${diff.charAt(0).toUpperCase()+diff.slice(1)}`).classList.add('active');
  },
};
