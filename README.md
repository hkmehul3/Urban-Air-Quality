# BreatheWise — GenAI Urban Air Quality & Winter Smog Assistant

> A zero-dependency full-stack GenAI assistant helping families and urban communities navigate severe winter smog with low-emission daily routines, a live 3D indoor air-flow simulator, a voice-interactive 3D Air Guardian (**Aero**), multilingual support (**English · हिन्दी · Hinglish**), and transparent personal & neighborhood impact quantification.

**Live Deployed App:** https://breathewise-urban-air-quality.netlify.app  
**Demo Video:** _[Paste your Unlisted YouTube or Public Google Drive video link here]_

---

## The Problem
During severe winter thermal inversions, urban `PM2.5` spikes to hazardous levels—yet standard AQI apps only show a red number. Families still struggle with:
- **Ventilation timing:** Airing out rooms at dawn pulls peak inversion smog indoors.
- **Hidden indoor pollution:** Gas frying, incense/coils, dry sweeping, and leaky sliding windows often make indoor air worse than outdoors.
- **Generic advice:** Infants, elderly parents, and asthmatics need tailored protection matched to their real home setup and budget.
- **Unclear impact:** Households and RWAs rarely see how much lung exposure and local emissions their sustainable habits actually cut.

---

## Key Features

### 1. Smog Overview & Proactive Intelligence Brief
- **Live + Fallback Telemetry:** Fetches real-time global air quality via the free Open-Meteo Geocoding & Air Quality API, with seamless fallback to scientifically modeled winter diurnal inversion curves across 11 global smog hubs + any custom city.
- **24-Hour Winter Smog Forecast:** Interactive SVG chart highlighting the **Safest Midday Ventilation Window** vs. **Peak Thermal Inversion Smog**, plus unprotected cigarette-equivalent exposure and WHO `15 µg/m³` comparison.
- **Proactive 3-Tile Intelligence Brief:** Glanceable *Right Now*, *Cleanest Window*, and *Highest-Impact Move* cards tailored to your city and household profile.

### 2. Voice-Interactive 3D Air Guardian ("Aero")
- Real-time 60 FPS perspective-projected **3D avatar** (`public/avatar3d.js`) with drag-to-orbit rotation, cursor-tracking eyes, automatic 3D N95 respirator when AQI > 150, and 4 interactive actions (**Mask Up**, **Purify**, **Ventilate**, **Celebrate**).
- **Talk to Aero** (`public/voiceEngine.js`): Browser-native Web Speech API voice input & spoken replies with live 3D listening radar waves and a bouncing 5-bar visor equalizer.

### 3. Grounded GenAI Advisor ("Aero AI") + Quick Spotlight (`⌘K`)
- Integrates directly with **Google Gemini (`gemini-2.5-flash`)** when `GEMINI_API_KEY` is provided (via `.env` or the in-app Intelligence Engine modal), with automatic fallback to **BreatheWise Intelligence** when offline or without a key.
- Grounded in your location, AQI, household vulnerabilities, home type, purifier status, cooking fuel, commute, and budget—attaching an **Impact Pill** and one-click action button to replies.
- Press **`⌘K` / `Ctrl+K`** anywhere to open Spotlight Quick Command.

### 4. Interactive 3D Home Air-Flow & Smog Simulator + IAQ Playbook
- Real-time 60 FPS isometric cutaway **3D apartment simulator** (`public/room3d.js`) powered by an indoor `PM2.5` mass-balance model:
  $$C_{\text{in}} = \frac{a \cdot P \cdot C_{\text{out}} + S_{\text{indoor}}}{a + k_{\text{dep}} + \text{CADR}_{\text{ach}}}$$
- Toggle **Windows (Open / Leaky / EPDM Sealed)**, **Filtration (Off / DIY Corsi-Rosenthal Box / True HEPA)**, **Kitchen Cooking (Gas Frying vs. Induction + Exhaust Hood)**, **Dry Broom vs. Wet Mop**, and **Incense/Coils** to watch smog thicken or clear live against WHO safe limits.
- Paired with an evidence-based, budget-filterable **Indoor Air Quality Playbook**.

### 5. Low-Emission Daily Routine & Community Impact Multiplier
- **6-Block Timed Routine (`Work & School`, `Weekend`, `Severe Alert`)** synced to hourly inversion physics with habit tracking and `CO₂e` + `PM2.5` savings per step.
- **Sustainable Alternatives & 1–500 Family Multiplier:** Quantifies personal lung-exposure drop, avoided cigarette-equivalents, winter `CO₂e` / `PM2.5` / `NOₓ` saved, and generates shareable **WhatsApp, Email, or RWA Noticeboard** briefs.

### 6. Multilingual Mode & Apple-Grade Liquid Glass UI
- One-click **`EN | हिन्दी | Hinglish`** switcher translating UI, Aero's voice, GenAI replies, and community notices.
- Frosted glass vibrancy, SF-style inline vector icons, adaptive atmospheric backgrounds, and **Light / OLED Dark Mode**.

---

## Quick Start (Zero Dependencies)

Requires **Node.js 18+**. No `npm install` needed!

```bash
git clone <your-public-repo-url>
cd urban-air-quality-assistant
node server.js
```

Open **http://localhost:3456** in your browser.

### Optional: Enable Live Google Gemini API
Copy `.env.example` to `.env` and add your key (or paste a session-only key inside the top-right **Local AI** button in the app):

```bash
cp .env.example .env
# Add GEMINI_API_KEY=your_key_here inside .env
```

---

## Project Structure (~350 KB Total)

```text
urban-air-quality-assistant/
├── server.js               # Zero-dependency Node HTTP server & REST API
├── lib/
│   ├── airQualityData.js   # Open-Meteo live fetcher + winter diurnal inversion model
│   ├── aiEngine.js         # Google Gemini REST integration + grounded Local Intelligence
│   └── knowledgeBase.js    # Evidence-based IAQ hacks, swaps & emission math
├── public/
│   ├── index.html          # Responsive Liquid Glass SPA + Spotlight (Cmd+K)
│   ├── styles.css          # Adaptive Light & OLED Dark Mode design system
│   ├── app.js              # State, interactive views, voice & simulator wiring
│   ├── avatar3d.js         # Real-time 3D Air Guardian ("Aero") & ambient particles
│   ├── room3d.js           # 3D isometric apartment air-flow & PM2.5 physics simulator
│   ├── voiceEngine.js      # Web Speech API microphone & TTS engine
│   ├── i18n.js             # English, Hindi (हिन्दी), and Hinglish translations
│   └── charts.js           # Custom SVG AQI gauge, 24h forecast & exposure bars
├── package.json
├── .env.example
└── .gitignore
```
