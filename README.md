# ◈ Spectrum Visualizer

A real-time audio spectrum visualizer built with React + Web Audio API. Listens to your microphone and renders a live frequency spectrum with multiple visual modes and color schemes.

![Spectrum Visualizer](https://img.shields.io/badge/React-18-blue) ![Vite](https://img.shields.io/badge/Vite-5-purple) ![Web Audio API](https://img.shields.io/badge/Web%20Audio-API-green)

## Features

- 🎙️ **Live microphone input** via Web Audio API
- 📊 **Logarithmic frequency sampling** (20 Hz – 20 kHz), matching human hearing
- 🌧️ **Rain mode** — symmetric bars grow from the center with falling peak indicators and glow caps
- 🫧 **Bubbles mode** — physics-based bubbles rise and wobble, sized by local frequency average
- 🎨 **5 color schemes**: Neon · Inferno · Aurora · Mono · Candy
- 🎛️ **Configurable frequency bands**: 16 / 32 / 64 / 128
- 🌀 **Smoothing control** — FFT time-averaging slider (0 = raw, 0.97 = very smooth)

## Getting Started

### Prerequisites

- Node.js 18+
- A browser that supports the Web Audio API (Chrome, Firefox, Edge, Safari)

### Install & Run

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and click **START MIC**.

### Build for Production

```bash
npm run build
npm run preview
```

## Project Structure

```
spectrum-visualizer/
├── index.html
├── vite.config.js
├── package.json
└── src/
    ├── main.jsx                 # React entry point
    ├── index.css                # Global reset
    └── SpectrumVisualizer.jsx   # Main component
```

## How It Works

1. **getUserMedia** captures the microphone stream
2. **AnalyserNode** computes the FFT (2048-point) every animation frame
3. Frequency bins are grouped into N logarithmic bands (configurable)
4. Each band's amplitude drives the visual mode renderer on a `<canvas>`

## Extending

- Add a new color scheme to the `COLOR_SCHEMES` object in `SpectrumVisualizer.jsx`
- Add a new mode by creating a `drawMyMode(ctx, W, H, values, bands, scheme)` function and wiring it into the `draw` loop

## License

MIT
