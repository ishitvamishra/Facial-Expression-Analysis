import cv2
from fer import FER

# Initialize emotion detector
detector = FER()

# Open webcam
cap = cv2.VideoCapture(0)

while True:
    # Read frame
    ret, frame = cap.read()

    # Detect emotions
    result = detector.detect_emotions(frame)

    # Check if face detected
    if result:
        # Get first face data
        face = result[0]

        # Extract face box coordinates
        x, y, w, h = face["box"]

        # Get emotions dictionary
        emotions = face["emotions"]

        # Find dominant emotion
        dominant_emotion = max(emotions, key=emotions.get)
        confidence = emotions[dominant_emotion]
        # Determine stress level
        if dominant_emotion in ["angry", "fear", "sad"]:
            stress_level = "High"
        elif dominant_emotion == "neutral":
            stress_level = "Medium"
        else:
            stress_level = "Low"

        # Draw rectangle around face
        cv2.rectangle(frame, (x, y), (x+w, y+h), (0, 255, 0), 2)

        # Display emotion text
        cv2.putText(
            frame,
            f"{dominant_emotion} - {confidence*100:.0f}%",
            (x, y - 10),
            cv2.FONT_HERSHEY_SIMPLEX,
            1,
            (0, 255, 0),
            2
        )

        # Display stress level
        cv2.putText(
            frame,
            f"Stress Level: {stress_level}",
            (x, y + h + 30),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            (0, 0, 255),
            2
        )

    # Show frame
    cv2.imshow("Emotion Detection", frame)

    # Press Q to quit
    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

# Release resources
cap.release()
cv2.destroyAllWindows()