# BreatheWise — GenAI Urban Air Quality & Winter Smog Intelligence

[![Live Demo](https://img.shields.io/badge/Live%20App-Netlify%20Production-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)](https://breathewise-urban-air-quality.netlify.app)
[![GenAI](https://img.shields.io/badge/GenAI-Gemini%202.5%20Flash%20%2B%20Vision-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero%20npm%20Packages-34C759?style=for-the-badge)](./package.json)
[![Languages](https://img.shields.io/badge/Multilingual-EN%20%7C%20%E0%A4%B9%E0%A4%BF%E0%A4%A8%E0%A5%8D%E0%A4%A6%E0%A5%80%20%7C%20Hinglish-AF52DE?style=for-the-badge)](./public/i18n.js)

> A zero-dependency full-stack GenAI platform helping families and urban communities navigate severe winter smog with a **voice-interactive 3D Air Guardian ("Aero")**, **Multimodal Gemini Vision Room/Sky Auditing**, a **live 3D Indoor Air-Flow Physics Simulator**, **GPS live telemetry**, **1-click shareable Smog Action Posters**, and **transparent household & neighborhood impact math**.

- **Live Deployed App:** https://breathewise-urban-air-quality.netlify.app
- **Demo Video:** _[Paste your Unlisted YouTube or Public Google Drive video link here]_

---

## Visual Showcase

| 3D Air Guardian "Aero" & Liquid Glass Overview | 3D Isometric Home Air-Flow Physics Simulator | OLED Dark Mode Grounded Aero AI |
| :---: | :---: | :---: |
| ![Overview 3D Aero](./docs/screenshots/overview-3d-aero.jpg) | ![3D Home Simulator](./docs/screenshots/3d-home-simulator.jpg) | ![Aero AI Dark Mode](./docs/screenshots/aero-ai-dark.jpg) |

---

## The Problem
During severe winter thermal inversions, urban `PM2.5` spikes to hazardous levels—yet standard AQI apps only display a scary red number. Families still struggle with:
1. **Ventilation timing:** Opening windows at dawn pulls peak thermal-inversion smog straight into bedrooms.
2. **Hidden indoor pollution:** Gas frying, burning incense/coils, dry sweeping, and leaky sliding windows routinely push indoor `PM2.5` worse than outdoors.
3. **One-size-fits-all guidance:** Households with infants, seniors, or asthma on real budgets need tailored, evidence-based action—not generic advice.
4. **Action-to-impact disconnect:** Families and apartment RWAs rarely see how much lung exposure and hyper-local emissions their sustainable choices actually prevent.

---

## Key Capabilities

1. **Voice-Interactive 3D Air Guardian ("Aero")** (`public/avatar3d.js`, `public/voiceEngine.js`)
   - 60 FPS perspective-projected 3D character with drag-to-orbit, cursor-tracking eyes, automatic 3D N95 mask above AQI 150, and 4 interactive 3D actions (**Mask Up**, **Purify**, **Ventilate**, **Celebrate**).
   - **Talk to Aero:** Web Speech API voice input & spoken replies with live 3D listening radar waves and a bouncing 5-bar visor voice equalizer.
2. **Multimodal Gemini 2.5 Flash Vision Audit ("Snap & Audit Room / Sky")** (`POST /api/vision-audit`)
   - Upload or snap a photo of your **room/window**, **kitchen**, or **outdoor smog sky** (or click **Load Sample Photo**) for an instant visual audit listing detected risks, budget-tiered fixes, and estimated `PM2.5` reduction.
3. **Interactive 3D Home Air-Flow & Smog Simulator** (`public/room3d.js`)
   - 60 FPS isometric cutaway apartment running real indoor `PM2.5` mass-balance physics:
     $$C_{\text{in}} = \frac{a \cdot P \cdot C_{\text{out}} + S_{\text{indoor}}}{a + k_{\text{dep}} + \text{CADR}_{\text{ach}}}$$
   - Toggle **Open / Leaky / EPDM-Sealed Windows**, **Off / DIY Corsi-Rosenthal Box / True HEPA**, **Gas Frying vs. Induction + Exhaust Hood**, **Dry Broom vs. Wet Mop**, and **Incense/Coils** to watch indoor haze clear live toward WHO `≤15 µg/m³` safe limits.
4. **Live GPS Location & 24-Hour Winter Smog Forecast** (`lib/airQualityData.js`)
   - 1-click **GPS Locate Me** + live Open-Meteo Geocoding & Air Quality API (with seamless fallback to modeled winter inversion curves across 11 global smog hubs + any custom city).
   - Highlights the **Safest Midday Ventilation Window** vs. **Peak Thermal Inversion** plus cigarette-equivalent exposure.
5. **Grounded Aero AI Advisor (`⌘K` Spotlight) & Timed Low-Emission Routine** (`lib/aiEngine.js`)
   - Grounded in live city telemetry and household profile; returns quantified **Impact Pills** and one-click app actions.
   - Structured JSON mode generates a 6-block daily routine (`Work & School`, `Weekend`, `Severe Alert`) with habit tracking and `CO₂e` savings.
6. **Community Multiplier (1–500 Families), Multilingual Mode & 1-Click Shareable Poster PNG** (`public/posterGenerator.js`, `public/i18n.js`)
   - One-click **`EN | हिन्दी | Hinglish`** switching across UI, voice, AI replies, and WhatsApp/RWA community briefs.
   - Generates a high-res `1080×1350` downloadable **Family & RWA Winter Smog Action Poster PNG** for WhatsApp groups and noticeboards.

---

## Judge Rubric Quick Map

| Requirement | How BreatheWise Delivers It |
| :--- | :--- |
| **Severe Winter Smog Intelligence** | Live GPS + Open-Meteo AQI, 24h thermal-inversion curve, safest midday ventilation window & browser notification alert |
| **Low-Emission Daily Routines** | Structured JSON Gemini 6-block routines synced to hourly smog + interactive **Commute Mode Exposure & Cost Comparator** |
| **Indoor Air Quality Hacks** | Live **3D Isometric Home Air-Flow Physics Simulator** + **Multimodal Gemini Vision Room/Sky Audit** + budget-filtered IAQ Playbook |
| **Location & Lifestyle Tailoring** | Household profile (kids, seniors, asthma, pregnancy, home type, cooking fuel, purifier, budget) + **Smog Readiness Score (0–100)** |
| **Clear Direct Impact Explanation** | Quantified `PM2.5` inhalation drop, WHO `15 µg/m³` comparison, `CO₂e`/fuel savings, **Grounded Telemetry Sources drawer** on every AI reply, 1–500 family RWA multiplier & **1-click Shareable Poster PNG** |
| **Community Accessibility** | Voice-interactive **3D Air Guardian ("Aero")**, **English · हिन्दी · Hinglish** switcher, installable **PWA**, zero external npm dependencies |

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Client SPA (Apple Liquid Glass · Light/Dark · Zero Deps)"]
    UI["Overview · Aero AI · Routine · 3D Lab · Impact"]
    G3D["3D Aero Avatar & 3D Home Physics Engine"]
    VOICE["Web Speech Voice + 1080x1350 Poster Gen"]
  end

  subgraph API["Serverless / Local API (Netlify Functions v2 + server.js)"]
    ROUTER["/api/air-quality · /api/chat · /api/routine\n/api/community-brief · /api/vision-audit"]
  end

  subgraph Services["Intelligence & Telemetry Layer"]
    GEMINI["Google Gemini 2.5 Flash\n(Text · Structured JSON · Vision)"]
    METEO["Open-Meteo Air Quality\n& Reverse Geocoding"]
    LOCAL["WHO / EPA Physics &\nLocal Intelligence Fallback"]
  end

  UI --> ROUTER
  G3D --> UI
  VOICE --> UI
  ROUTER --> GEMINI
  ROUTER --> METEO
  ROUTER --> LOCAL
```

---

## Quick Start & Tests (Zero External Dependencies)

Requires **Node.js 18+**. No `npm install` needed!

```bash
git clone https://github.com/hkmehul3/Urban-Air-Quality.git
cd Urban-Air-Quality
node server.js
```

Open **http://localhost:3456** in your browser.

### Run Lint, Automated Tests & Coverage (GitHub Actions CI Enabled)
Four automated `node:test` suites (`tests/*.test.js`) verify EPA AQI math, diurnal inversion telemetry, personal/community impact calculations, multilingual GenAI & Vision Audit outputs, Netlify Serverless API routes, XSS sanitization, DOM/i18n integrity, and WCAG accessibility landmarks:

```bash
npm run lint           # Validates all JS/MJS modules & JSON manifests
npm test               # Runs all 4 unit & integration test suites
npm run test:coverage  # Generates full code coverage report
```

### Enable Live Google Gemini API (Optional)
Set `GEMINI_API_KEY` in `.env` (see `.env.example`), in Netlify Environment Variables, or paste a session-only key inside the top-right **Local AI** settings modal in the app.
