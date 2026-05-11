# FaceIQ — Facial Expression Analysis for Emotional Feedback in Learning

> AI-powered adaptive learning assessment platform using real-time facial expression recognition.

---

## 📁 Project Structure

```
frontend/
├── index.html              ← Single-page app (all 4 pages)
├── css/
│   ├── main.css            ← Variables, base styles, layout
│   ├── components.css      ← All page/component styles
│   └── animations.css      ← Micro-animations, responsive media queries
├── js/
│   ├── api.js              ← Backend API layer (all fetch calls)
│   ├── quiz.js             ← Adaptive quiz engine + question bank
│   ├── dashboard.js        ← Charts, analytics, report generation
│   └── app.js              ← Main controller, navigation, state
└── README.md
```

---

## 🚀 Quick Start (Frontend Only)

### Option A — Python HTTP Server
```bash
cd frontend
python -m http.server 8080
# Open: http://localhost:8080
```

### Option B — VS Code Live Server
Install the **Live Server** extension → right-click `index.html` → **Open with Live Server**

### Option C — Node.js
```bash
npx serve .
```

---

## 🔌 Connecting Your Python Backend

### Step 1 — Set the Backend URL
Open `js/api.js` and update line 5:
```js
BASE_URL: 'http://localhost:5000',  // ← your Flask/FastAPI port
```

### Step 2 — Required API Endpoints

Your Python backend must expose these routes:

| Endpoint | Method | Description |
|---|---|---|
| `GET /health` | GET | Health check (returns 200 OK) |
| `GET /emotion` | GET | Returns latest emotion frame data |
| `GET /video_feed` | GET | MJPEG webcam stream |
| `GET /quiz?difficulty=medium` | GET | Returns a quiz question |
| `POST /quiz/submit` | POST | Submit answer |
| `GET /session` | GET | Returns session analytics |

### Step 3 — `/emotion` Response Format
```json
{
  "emotion": "happy",
  "confidence": 91,
  "stress_level": "Low",
  "difficulty": "Medium",
  "emotion_scores": {
    "happy": 0.91,
    "neutral": 0.05,
    "sad": 0.01,
    "angry": 0.01,
    "surprised": 0.01,
    "stressed": 0.01
  }
}
```

### Step 4 — Minimal Flask Backend Skeleton
```python
from flask import Flask, jsonify, Response
from flask_cors import CORS
import cv2, json

app = Flask(__name__)
CORS(app)  # Required for frontend to reach backend

# Your emotion model
from your_model import predict_emotion

cap = cv2.VideoCapture(0)

@app.route('/health')
def health():
    return jsonify({"status": "ok"})

@app.route('/emotion')
def emotion():
    ret, frame = cap.read()
    if not ret:
        return jsonify({"error": "No frame"}), 500
    result = predict_emotion(frame)   # your CV module here
    return jsonify(result)

def gen_frames():
    while True:
        ret, frame = cap.read()
        if not ret: break
        _, buffer = cv2.imencode('.jpg', frame)
        yield (b'--frame\r\nContent-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n')

@app.route('/video_feed')
def video_feed():
    return Response(gen_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
```

Install dependencies:
```bash
pip install flask flask-cors opencv-python
```

### Step 5 — FastAPI Alternative
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

@app.get("/emotion")
async def get_emotion():
    # Call your CV module
    return {
        "emotion": "happy",
        "confidence": 91,
        "stress_level": "Low",
        "difficulty": "Medium",
        "emotion_scores": { "happy": 0.91, "neutral": 0.09 }
    }
```
```bash
pip install fastapi uvicorn
uvicorn main:app --port 5000 --reload
```

---

## 🎨 Design System

| Token | Value |
|---|---|
| Primary color | `#6366f1` (Indigo) |
| Accent | `#8b5cf6` (Purple) |
| Cyan | `#22d3ee` |
| Background | `#050810` |
| Card bg | `rgba(255,255,255,0.04)` |
| Font | Inter + Orbitron |

---

## 🧠 Adaptive Quiz Logic

The quiz difficulty adapts automatically based on detected stress level:

| Stress Level | Quiz Difficulty |
|---|---|
| Low | Hard |
| Medium | Medium |
| High | Easy |

This logic is in `js/quiz.js` → `adaptDifficulty(stressLevel)`.

---

## 📌 Demo Mode

When no backend is connected, the UI runs in **Demo Mode** automatically:
- Simulates rotating emotion detections
- All analytics cards update in real-time
- Quiz timer and difficulty adaptation work fully

No configuration needed — just open the app.

---

## 🛠 Customisation

- **Add questions**: Edit `QUESTIONS` object in `js/quiz.js`
- **Change API polling rate**: Edit `intervalMs` in `js/app.js` → `API.startPolling(callback, 600)`
- **Change backend URL**: `js/api.js` → `BASE_URL`
- **Change color theme**: `css/main.css` → `:root` CSS variables
