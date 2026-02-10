# Tesseract: Cinematic 3D Market Intelligence

**Tesseract** is a next-generation stock market visualization platform that transforms dry financial data into an immersive 3D influence network. By combining high-fidelity WebGL graphics with advanced LLM reasoning, Tesseract offers a unique way to visualize market causalities, predict trends, and simulate global shockwaves.

![Tesseract Design](https://img.shields.io/badge/Design-Futuristic-00f3ff)
![AI Powered](https://img.shields.io/badge/AI-Llama3_&_Gemini-a855f7)
![3D Engine](https://img.shields.io/badge/Graphics-Three.js-white)

---

## 🚀 Key Features

### 🌌 1. Immersive 3D Visualization
*   **Force-Directed Influence Graph**: Watch stocks, sectors, and commodities interact as a living ecosystem.
*   **Dynamic Wave Motion**: Nodes react physically to market volatility and "shock" events.
*   **Cinematic Effects**: Realistic bloom, glows, and post-processing for a AAA terminal experience.

### 🧠 2. Dual-Engine AI Predictions
*   **Primary Intelligence**: Powered by **Llama 3 (via Groq)** for lightning-fast scenario analysis.
*   **Fail-safe Fallback**: Automatically switches to **Google Gemini 1.5** or an internal **Offline Simulation Mode** if APIs are unavailable.
*   **Reasoning-First**: Provides not just numbers, but logical reasoning and confidence scores.

### 🌊 3. The "Shockwave" Simulator
*   **Causal Propagation**: Enter an event (e.g., "Tech Rally" or "Oil Supply Shock") and watch the impact ripple through connected industries in real-time.
*   **Geometric Impact**: Node heights and vibrations visually represent the predicted magnitude of change.

### 🔍 4. Hybrid Smart Search
*   **Graph-First Lookup**: Seamlessly maps generic names ("Technology", "Crude Oil") to specific market tickers (XLK, CL=F).
*   **Real-time Data**: Integrated with **Yahoo Finance** for live market quotes and historical trends.

---

## 🛠️ Tech Stack

### Frontend
- **React 19** & **Vite**
- **Three.js** / **React Three Fiber** (R3F)
- **Zustand** (Global state management)
- **Framer Motion** (Smooth UI transitions)
- **Lucide React** (HUD iconography)

### Backend
- **Node.js** & **Express**
- **Yahoo Finance API** (`yahoo-finance2`)
- **Groq SDK** (Llama 3)
- **Google Generative AI SDK** (Gemini)

---

## 🚦 Getting Started

### Prerequisites
- Node.js (v18+ recommended)
- API Keys for [Groq](https://console.groq.com/) and [Google AI Studio](https://aistudio.google.com/)

### Installation

1. **Clone the Repo**
   ```bash
   git clone https://github.com/your-username/tesseract.git
   cd tesseract
   ```

2. **Setup Backend**
   ```bash
   cd server
   npm install
   ```
   Create a `.env` file in the `/server` directory:
   ```env
   PORT=3001
   GEMINI_API_KEY=your_gemini_key_here
   GROQ_API_KEY=your_groq_key_here
   ```

3. **Setup Frontend**
   ```bash
   cd ..
   npm install
   ```

### Running the App

1. **Start Backend Server** (from `/server`):
   ```bash
   node index.js
   ```

2. **Start Frontend Dev Server** (from root):
   ```bash
   npm run dev
   ```

3. Open **`http://localhost:5173`** in your browser.

---

## 📜 Project Structure
- `/src/Logic`: Core physics engine and graph propagation algorithms.
- `/src/Visuals`: React Three Fiber components for rendering nodes, edges, and post-processing.
- `/src/Store`: Zustand store managing the global market state.
- `/server/index.js`: The central API handling data fetching, AI provider fallback logic, and logging.

---

## 🛡️ License
Distributed under the MIT License. See `LICENSE` for more information.

---

## 🌌 "Everything is connected."
*Tesseract - Predicting the future of finance, one node at a time.*
