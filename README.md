# Whisper Wall 🌊

**A living, collective soundscape.** Whisper Wall is a meditative web experience where voices become ripples on a moonlit virtual pond. Users can record short voice whispers which are represented as animated, colored ripples. Hover over ripples to see who whispered, and click to hear their voice and watch the ripple pulse.

## Features
- **Immersive 3D Environment**: Built with Three.js featuring a custom water reflection shader, starry sky, and glowing moon.
- **Web Audio API**: Generates a continuous, procedural ambient soundscape (pink noise water, sweeping wind, and subtle night insects) alongside playback of user recordings.
- **Voice Recording**: Uses `MediaRecorder` with real-time waveform visualization during the 5-second recording process.
- **Dynamic Ripples**: Each whisper spawns a 3D expanding ring animation that changes color based on the selected mood (Peaceful, Mysterious, Funny, Sad, Fierce).
- **Persistent Local Storage**: Saves whispers locally as base64-encoded audio, keeping your personal pond alive across sessions.
- **Responsive Design**: Beautiful, mobile-first CSS architecture with smooth glassmorphism modals and a stone-arch frame.

## Technology Stack
- **HTML5 & CSS3**: Custom styling, CSS Grid/Flexbox, and CSS gradients for the environment framing.
- **Vanilla JavaScript**: All application logic, routing, and DOM manipulation.
- **Three.js**: 3D rendering of the pond and ripples.
- **Web Audio API**: Complex procedural audio generation and manipulation.

## Setup Instructions
1. Clone the repository.
2. Serve the directory using a local web server (e.g. `npx serve`, Python `http.server`, or Live Server in VS Code) because microphone access (`MediaRecorder`) and modules may require a secure context or localhost.
3. Open `index.html` in your browser.
4. Click **🎤 Add Your Whisper** to leave a mark on the pond.

## License
MIT License.
