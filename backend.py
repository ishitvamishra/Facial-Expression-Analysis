"""
backend.py — Flask server for Facial Expression Analysis
Wraps your existing main.py logic and exposes:
  GET /health        → health check
  GET /emotion       → latest emotion JSON
  GET /video_feed    → latest JPEG frame with face box overlay
  GET /quiz          → quiz question for given difficulty
  GET /session       → session summary
"""

import cv2
import numpy as np
import threading
import time
from flask import Flask, jsonify, Response, request
from flask_cors import CORS
from fer import FER

# ── App Setup ──────────────────────────────────────────
app = Flask(__name__)
CORS(app)   # Allow frontend (localhost:8080) to call this server

# ── Shared State ───────────────────────────────────────
# Use DirectShow on Windows for more reliable webcam access.
# Try several common camera indices and keep running even if no webcam is found.

def init_camera():
    for index in [0, 1, 2]:
        cap = cv2.VideoCapture(index, cv2.CAP_DSHOW)
        if cap.isOpened():
            print(f"Opened webcam at index {index} using CAP_DSHOW")
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 480)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 360)
            return cap
        cap.release()
    print("Warning: could not open webcam on any tested index.")
    return None

cap = init_camera()
lock = threading.Lock()

detector = FER()            # Your existing FER detector

# Latest analysis result (updated by background thread)
latest = {
    "emotion": "neutral",
    "confidence": 0,
    "stress_level": "Low",
    "difficulty": "Medium",
    "emotion_scores": {
        "angry": 0, "disgust": 0, "fear": 0,
        "happy": 0, "sad": 0, "surprise": 0, "neutral": 1
    },
    "face_box": None,   # (x, y, w, h) or None
}

# Last captured camera frame for periodic JPEG refresh
latest_frame = None

frame_count = 0

# Session counters
session = {
    "frames": 0,
    "emotion_counts": {},
    "start_time": time.time(),
}

# ── Helper: Stress + Difficulty mapping ───────────────
def compute_stress(emotion):
    """Mirrors your existing main.py logic exactly."""
    if emotion in ["angry", "fear", "sad", "disgust"]:
        return "High"
    elif emotion == "neutral":
        return "Medium"
    else:   # happy, surprise
        return "Low"

def compute_difficulty(stress_level):
    return {"High": "Easy", "Medium": "Medium", "Low": "Hard"}.get(stress_level, "Medium")

# ── Background thread: continuously read webcam ───────
def capture_loop():
    global latest_frame, frame_count
    while True:
        ret, frame = cap.read()
        if not ret:
            time.sleep(0.05)
            continue

        frame_count += 1

        # Frame hamesha update karo — smooth video ke liye
        with lock:
            latest_frame = frame.copy()

        # FER sirf har 5th frame pe chalao — baaki skip
        if frame_count % 5 == 0:
            result = detector.detect_emotions(frame)
            with lock:
                if result:
                    face = result[0]
                    x, y, w, h = face["box"]
                    emotions = face["emotions"]
                    dominant = max(emotions, key=emotions.get)
                    confidence = round(emotions[dominant] * 100)
                    stress = compute_stress(dominant)
                    difficulty = compute_difficulty(stress)

                    latest["emotion"] = dominant
                    latest["confidence"] = confidence
                    latest["stress_level"] = stress
                    latest["difficulty"] = difficulty
                    latest["emotion_scores"] = {k: round(v, 3) for k, v in emotions.items()}
                    latest["face_box"] = (x, y, w, h)

                    session["frames"] += 1
                    session["emotion_counts"][dominant] = session["emotion_counts"].get(dominant, 0) + 1
                else:
                    latest["face_box"] = None

        time.sleep(0.01)  # 0.03 → 0.01 for more responsive video feed, still keep CPU usage reasonable

# Start background thread if webcam opened successfully
if cap is not None:
    threading.Thread(target=capture_loop, daemon=True).start()
else:
    print("Webcam unavailable; emotion detection and video feed will not update.")

# ── MJPEG Frame Generator ──────────────────────────────
# ── Frame Rendering ─────────────────────────────────────────

def get_frame_bytes():
    """Render the latest frame with overlay and return JPEG bytes."""
    with lock:
        frame = latest_frame.copy() if latest_frame is not None else None
        box = latest.get("face_box")
        emotion = latest.get("emotion")
        confidence = latest.get("confidence")
        stress = latest.get("stress_level")

    if frame is None:
        frame = np.zeros((480, 640, 3), dtype=np.uint8)
        cv2.putText(frame, "Connecting to camera...", (30, 260),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
        cv2.putText(frame, "Please wait", (30, 290),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 1)
    else:
        if box:
            x, y, w, h = box
            cv2.rectangle(frame, (x, y), (x + w, y + h), (0, 255, 255), 2)
            label = f"{emotion.capitalize()}  {confidence}%"
            cv2.putText(frame, label, (x, max(y - 10, 20)),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.75, (0, 255, 255), 2)
            cv2.putText(frame, f"Stress: {stress}", (x, y + h + 25),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 80, 255), 2)

    _, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 60])
    return buffer.tobytes()

# ── Routes ────────────────────────────────────────────

@app.route("/health")
def health():
    return jsonify({"status": "ok", "message": "FaceIQ backend running"})

@app.route("/emotion")
def emotion():
    """Returns latest emotion analysis — called by frontend every 600ms."""
    with lock:
        data = dict(latest)
    data.pop("face_box", None)   # Don't send pixel coords to frontend
    return jsonify(data)

# ── MJPEG Stream Generator ─────────────────────────────
def generate_mjpeg():
    while True:
        frame_bytes = get_frame_bytes()
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' +
               frame_bytes +
               b'\r\n')
        time.sleep(0.05)  # ~20fps

@app.route("/video_stream")
def video_stream():
    return Response(
        generate_mjpeg(),
        mimetype='multipart/x-mixed-replace; boundary=frame'
    )

@app.route("/video_feed")
def video_feed():
    """Returns the latest webcam frame as a JPEG image."""
    try:
        frame_bytes = get_frame_bytes()
        headers = {
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0",
        }
        return Response(frame_bytes, mimetype="image/jpeg", headers=headers)
    except Exception as exc:
        print('video_feed error', exc)
        return jsonify({"error": "Unable to render frame"}), 500

@app.route("/session")
def get_session():
    elapsed = int(time.time() - session["start_time"])
    counts = session["emotion_counts"]
    dominant = max(counts, key=counts.get) if counts else "neutral"
    return jsonify({
        "duration": elapsed,
        "emotion_counts": counts,
        "dominant_emotion": dominant,
        "frames_analyzed": session["frames"],
    })

# ── Quiz data ─────────────────────────────────────────
QUESTIONS = {
    "easy": [
        {"id": "e1", "question": "What does CPU stand for?",
         "options": ["Central Processing Unit", "Control Process Unit", "Computer Power Unit", "Central Program Utility"],
         "answer": 0, "difficulty": "Easy"},
        {"id": "e2", "question": "Which part of the brain controls basic survival functions?",
         "options": ["Cerebrum", "Cerebellum", "Brain stem", "Hippocampus"],
         "answer": 2, "difficulty": "Easy"},
        {"id": "e3", "question": "What year was Python first released?",
         "options": ["1985", "1991", "2000", "1998"], "answer": 1, "difficulty": "Easy"},
    ],
    "medium": [
        {"id": "m1", "question": "What is the primary function of the hippocampus?",
         "options": ["Motor coordination", "Memory formation & spatial navigation", "Heart rate regulation", "Processing vision"],
         "answer": 1, "difficulty": "Medium"},
        {"id": "m2", "question": "What does 'overfitting' mean in machine learning?",
         "options": ["Model too simple", "Model memorizes training data, fails on new data", "Model trains too slowly", "Dataset is too large"],
         "answer": 1, "difficulty": "Medium"},
        {"id": "m3", "question": "In OpenCV, which function captures video from a webcam?",
         "options": ["cv2.imread()", "cv2.VideoCapture()", "cv2.imshow()", "cv2.waitKey()"],
         "answer": 1, "difficulty": "Medium"},
    ],
    "hard": [
        {"id": "h1", "question": "Which loss function is used in multi-class emotion classification?",
         "options": ["Mean Squared Error", "Binary Cross-Entropy", "Categorical Cross-Entropy", "Hinge Loss"],
         "answer": 2, "difficulty": "Hard"},
        {"id": "h2", "question": "What is the Viola-Jones algorithm primarily used for?",
         "options": ["Image segmentation", "Face detection", "Edge detection", "Image compression"],
         "answer": 1, "difficulty": "Hard"},
        {"id": "h3", "question": "Action Unit (AU) coding is part of which facial analysis system?",
         "options": ["DeepFace", "FACS", "OpenFace", "Dlib"],
         "answer": 1, "difficulty": "Hard"},
    ],
}

_question_counters = {"easy": 0, "medium": 0, "hard": 0}

@app.route("/quiz")
def get_quiz():
    difficulty = request.args.get("difficulty", "medium").lower()
    if difficulty not in QUESTIONS:
        difficulty = "medium"
    pool = QUESTIONS[difficulty]
    idx = _question_counters[difficulty] % len(pool)
    _question_counters[difficulty] += 1
    return jsonify(pool[idx])

@app.route("/quiz/submit", methods=["POST"])
def submit_answer():
    data = request.get_json()
    q_id = data.get("question_id")
    answer = data.get("answer")
    # Look up correct answer
    for pool in QUESTIONS.values():
        for q in pool:
            if q["id"] == q_id:
                correct = q["answer"] == answer
                return jsonify({"correct": correct, "correct_answer": q["answer"]})
    return jsonify({"error": "Question not found"}), 404

# ── Run ───────────────────────────────────────────────
if __name__ == "__main__":
    print("\n✅  FaceIQ Backend running at http://localhost:5000")
    print("    Video feed:  http://localhost:5000/video_feed")
    print("    Emotion API: http://localhost:5000/emotion\n")
    app.run(host="0.0.0.0", port=5000, debug=False, threaded=True)
