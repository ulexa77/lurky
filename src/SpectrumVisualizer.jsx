import { useState, useEffect, useRef, useCallback } from "react";

const COLOR_SCHEMES = {
  neon: {
    name: "Neon",
    bg: "#050510",
    colors: (v) => `hsl(${180 + v * 120}, 100%, ${40 + v * 40}%)`,
    glow: (v) => `0 0 ${8 + v * 20}px currentColor`,
  },
  inferno: {
    name: "Inferno",
    bg: "#0a0000",
    colors: (v) => `hsl(${v * 60}, 100%, ${20 + v * 50}%)`,
    glow: (v) => `0 0 ${6 + v * 16}px hsl(${v * 60}, 100%, 60%)`,
  },
  aurora: {
    name: "Aurora",
    bg: "#00060f",
    colors: (v) => `hsl(${120 + v * 200}, 80%, ${30 + v * 45}%)`,
    glow: (v) => `0 0 ${6 + v * 18}px currentColor`,
  },
  mono: {
    name: "Mono",
    bg: "#080808",
    colors: (v) => `hsl(210, 15%, ${15 + v * 75}%)`,
    glow: (v) => `0 0 ${4 + v * 12}px rgba(200,210,255,${v * 0.8})`,
  },
  candy: {
    name: "Candy",
    bg: "#0d0015",
    colors: (v) => `hsl(${280 + v * 80}, 90%, ${40 + v * 40}%)`,
    glow: (v) => `0 0 ${8 + v * 22}px currentColor`,
  },
};

const MODES = ["rain", "bubbles"];

export default function SpectrumVisualizer() {
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const analyserRef = useRef(null);
  const audioCtxRef = useRef(null);
  const dataArrayRef = useRef(null);
  const rainDropsRef = useRef([]);
  const bubblesRef = useRef([]);

  const [active, setActive] = useState(false);
  const [mode, setMode] = useState("rain");
  const [colorScheme, setColorScheme] = useState("neon");
  const [freqBands, setFreqBands] = useState(32);
  const [error, setError] = useState(null);
  const [smoothing, setSmoothing] = useState(0.8);

  const scheme = COLOR_SCHEMES[colorScheme];

  const stopAudio = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    if (audioCtxRef.current) {
      audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setActive(false);
  }, []);

  const startAudio = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = smoothing;
      source.connect(analyser);
      const bufferLen = analyser.frequencyBinCount;
      dataArrayRef.current = new Uint8Array(bufferLen);
      analyserRef.current = analyser;
      audioCtxRef.current = ctx;
      rainDropsRef.current = [];
      bubblesRef.current = [];
      setActive(true);
      setError(null);
    } catch (e) {
      setError("Microphone access denied or unavailable.");
    }
  }, [smoothing]);

  useEffect(() => {
    if (analyserRef.current) {
      analyserRef.current.smoothingTimeConstant = smoothing;
    }
  }, [smoothing]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    const resize = () => {
      canvas.width = canvas.offsetWidth * devicePixelRatio;
      canvas.height = canvas.offsetHeight * devicePixelRatio;
      ctx.scale(devicePixelRatio, devicePixelRatio);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      animFrameRef.current = requestAnimationFrame(draw);
      if (!analyserRef.current) return;

      analyserRef.current.getByteFrequencyData(dataArrayRef.current);
      const data = dataArrayRef.current;
      const W = canvas.offsetWidth;
      const H = canvas.offsetHeight;
      const bands = freqBands;
      const binCount = data.length;

      const getBandValue = (i) => {
        const logMin = Math.log2(20);
        const logMax = Math.log2(20000);
        const freq0 = Math.pow(2, logMin + (i / bands) * (logMax - logMin));
        const freq1 = Math.pow(2, logMin + ((i + 1) / bands) * (logMax - logMin));
        const nyquist = audioCtxRef.current?.sampleRate / 2 || 22050;
        const bin0 = Math.floor((freq0 / nyquist) * binCount);
        const bin1 = Math.ceil((freq1 / nyquist) * binCount);
        let sum = 0, count = 0;
        for (let b = Math.max(0, bin0); b <= Math.min(binCount - 1, bin1); b++) {
          sum += data[b]; count++;
        }
        return count > 0 ? sum / count / 255 : 0;
      };

      const values = Array.from({ length: bands }, (_, i) => getBandValue(i));

      ctx.fillStyle = scheme.bg + "CC";
      ctx.fillRect(0, 0, W, H);

      if (mode === "rain") {
        drawRain(ctx, W, H, values, bands, scheme);
      } else {
        drawBubbles(ctx, W, H, values, bands, scheme);
      }
    };

    draw();
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      ro.disconnect();
    };
  }, [active, mode, colorScheme, freqBands, scheme]);

  const drawRain = (ctx, W, H, values, bands, scheme) => {
    const bw = W / bands;
    const cx = H / 2;
    const now = Date.now();

    if (rainDropsRef.current.length !== bands) {
      rainDropsRef.current = Array.from({ length: bands }, () => ({
        trails: [],
        peak: 0,
        peakTime: 0,
      }));
    }

    values.forEach((v, i) => {
      const x = i * bw;
      const drop = rainDropsRef.current[i];

      if (v > drop.peak) {
        drop.peak = v;
        drop.peakTime = now;
      } else {
        drop.peak *= 0.97;
      }

      if (drop.trails.length > 40) drop.trails.splice(0, drop.trails.length - 40);

      const bColor = scheme.colors(v);

      const barH = v * cx * 0.92;
      if (barH > 1) {
        const grad = ctx.createLinearGradient(0, cx, 0, cx - barH);
        grad.addColorStop(0, scheme.colors(v * 0.3) + "88");
        grad.addColorStop(1, bColor);
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1, cx - barH, bw - 2, barH);

        const grad2 = ctx.createLinearGradient(0, cx, 0, cx + barH);
        grad2.addColorStop(0, scheme.colors(v * 0.3) + "88");
        grad2.addColorStop(1, bColor + "99");
        ctx.fillStyle = grad2;
        ctx.fillRect(x + 1, cx, bw - 2, barH);
      }

      if (drop.peak > 0.05) {
        ctx.fillStyle = scheme.colors(drop.peak);
        ctx.shadowColor = scheme.colors(drop.peak);
        ctx.shadowBlur = 8;
        ctx.fillRect(x + 1, cx - drop.peak * cx * 0.92 - 2, bw - 2, 2);
        ctx.fillRect(x + 1, cx + drop.peak * cx * 0.92, bw - 2, 2);
        ctx.shadowBlur = 0;
      }

      if (v > 0.15) {
        ctx.beginPath();
        ctx.arc(x + bw / 2, cx - v * cx * 0.92, bw * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = bColor + "60";
        ctx.shadowColor = bColor;
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    });

    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.stroke();
  };

  const drawBubbles = (ctx, W, H, values, bands, scheme) => {
    const bw = W / bands;
    const now = Date.now();
    const bubbles = bubblesRef.current;

    values.forEach((v, i) => {
      if (v > 0.08 && Math.random() < v * 0.6) {
        const avgV =
          (values[Math.max(0, i - 1)] + v + values[Math.min(bands - 1, i + 1)]) / 3;
        bubbles.push({
          x: i * bw + bw / 2 + (Math.random() - 0.5) * bw,
          y: H * (0.85 + Math.random() * 0.12),
          r: 4 + avgV * (W / bands) * 1.8,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -(0.4 + v * 2.5),
          alpha: 0.85 + v * 0.15,
          color: scheme.colors(v),
          v: v,
          born: now,
          wobble: Math.random() * Math.PI * 2,
        });
      }
    });

    for (let b = bubbles.length - 1; b >= 0; b--) {
      const bub = bubbles[b];
      const age = (now - bub.born) / 1000;
      bub.y += bub.vy;
      bub.x += bub.vx + Math.sin(age * 2 + bub.wobble) * 0.5;
      bub.alpha -= 0.005 + bub.v * 0.008;
      bub.r *= 0.998;

      if (bub.alpha <= 0 || bub.y + bub.r < 0) {
        bubbles.splice(b, 1);
        continue;
      }

      const a = Math.max(0, bub.alpha);
      ctx.beginPath();
      ctx.arc(bub.x, bub.y, bub.r, 0, Math.PI * 2);

      const grad = ctx.createRadialGradient(
        bub.x - bub.r * 0.3, bub.y - bub.r * 0.3, bub.r * 0.1,
        bub.x, bub.y, bub.r
      );
      grad.addColorStop(0, bub.color + Math.round(a * 255 * 0.9).toString(16).padStart(2, "0"));
      grad.addColorStop(0.5, bub.color + Math.round(a * 255 * 0.3).toString(16).padStart(2, "0"));
      grad.addColorStop(1, bub.color + "10");
      ctx.fillStyle = grad;
      ctx.shadowColor = bub.color;
      ctx.shadowBlur = bub.r * 0.8;
      ctx.fill();

      ctx.strokeStyle = bub.color + Math.round(a * 200).toString(16).padStart(2, "0");
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.beginPath();
      ctx.arc(bub.x - bub.r * 0.28, bub.y - bub.r * 0.28, bub.r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${a * 0.45})`;
      ctx.fill();
    }

    if (bubbles.length > 300) bubbles.splice(0, bubbles.length - 300);

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.87);
    ctx.lineTo(W, H * 0.87);
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.font = "9px monospace";
    ctx.textAlign = "center";
    values.forEach((_, i) => {
      if (i % Math.max(1, Math.floor(bands / 8)) === 0) {
        const nyquist = audioCtxRef.current?.sampleRate / 2 || 22050;
        const logMin = Math.log2(20), logMax = Math.log2(nyquist);
        const freq = Math.pow(2, logMin + (i / bands) * (logMax - logMin));
        const label = freq >= 1000 ? `${(freq / 1000).toFixed(1)}k` : `${Math.round(freq)}`;
        ctx.fillText(label, i * (W / bands) + W / bands / 2, H - 6);
      }
    });
  };

  const Btn = ({ active: a, onClick, children, small }) => (
    <button
      onClick={onClick}
      style={{
        padding: small ? "4px 10px" : "6px 14px",
        fontSize: small ? "11px" : "12px",
        fontFamily: "'Space Mono', monospace",
        fontWeight: "600",
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        border: `1px solid ${a ? scheme.colors(0.7) : "rgba(255,255,255,0.15)"}`,
        borderRadius: "4px",
        background: a ? scheme.colors(0.7) + "25" : "rgba(0,0,0,0.4)",
        color: a ? scheme.colors(0.7) : "rgba(255,255,255,0.5)",
        cursor: "pointer",
        transition: "all 0.2s",
        boxShadow: a ? `0 0 12px ${scheme.colors(0.6)}44` : "none",
      }}
    >
      {children}
    </button>
  );

  return (
    <div style={{ width: "100%", height: "100vh", background: scheme.bg, display: "flex", flexDirection: "column", fontFamily: "'Space Mono', monospace", overflow: "hidden" }}>
      <link href="https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&display=swap" rel="stylesheet" />

      <div style={{ padding: "10px 16px", display: "flex", alignItems: "center", gap: "16px", borderBottom: "1px solid rgba(255,255,255,0.06)", flexWrap: "wrap", zIndex: 10 }}>
        <span style={{ fontSize: "13px", fontWeight: "700", color: scheme.colors(0.8), letterSpacing: "0.15em", textTransform: "uppercase", textShadow: `0 0 10px ${scheme.colors(0.6)}` }}>
          ◈ SPECTRUM
        </span>

        <button
          onClick={active ? stopAudio : startAudio}
          style={{
            padding: "6px 16px", fontSize: "11px", fontFamily: "'Space Mono', monospace",
            fontWeight: "700", letterSpacing: "0.1em", textTransform: "uppercase",
            border: `1px solid ${active ? "#ff4466" : scheme.colors(0.7)}`,
            borderRadius: "4px",
            background: active ? "#ff446620" : scheme.colors(0.7) + "20",
            color: active ? "#ff4466" : scheme.colors(0.7),
            cursor: "pointer",
            boxShadow: active ? "0 0 14px #ff446644" : `0 0 14px ${scheme.colors(0.5)}44`,
          }}
        >
          {active ? "⬛ STOP" : "⏺ START MIC"}
        </button>

        <div style={{ display: "flex", gap: "4px" }}>
          {MODES.map((m) => (
            <Btn key={m} active={mode === m} onClick={() => setMode(m)} small>{m}</Btn>
          ))}
        </div>

        <div style={{ display: "flex", gap: "4px" }}>
          {Object.entries(COLOR_SCHEMES).map(([k, s]) => (
            <button
              key={k}
              onClick={() => setColorScheme(k)}
              title={s.name}
              style={{
                width: "22px", height: "22px", borderRadius: "50%",
                background: s.colors(0.7),
                border: colorScheme === k ? "2px solid white" : "2px solid transparent",
                cursor: "pointer",
                boxShadow: colorScheme === k ? `0 0 8px ${s.colors(0.8)}` : "none",
              }}
            />
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.4)", letterSpacing: "0.1em" }}>BANDS</span>
          {[16, 32, 64, 128].map((n) => (
            <Btn key={n} active={freqBands === n} onClick={() => setFreqBands(n)} small>{n}</Btn>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "10px", color: "rgba(255,255,255,0.4)", letterSpacing: "0.1em" }}>SMOOTH</span>
          <input
            type="range" min="0" max="0.97" step="0.01" value={smoothing}
            onChange={(e) => setSmoothing(+e.target.value)}
            style={{ width: "70px", accentColor: scheme.colors(0.7) }}
          />
        </div>
      </div>

      <div style={{ flex: 1, position: "relative" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: "100%", display: "block" }}
        />
        {!active && (
          <div style={{
            position: "absolute", inset: 0, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: "12px",
          }}>
            <div style={{ fontSize: "48px", opacity: 0.15 }}>◈</div>
            <div style={{ fontSize: "13px", color: "rgba(255,255,255,0.3)", letterSpacing: "0.15em" }}>
              PRESS START MIC TO BEGIN
            </div>
            {error && (
              <div style={{ fontSize: "11px", color: "#ff4466", letterSpacing: "0.1em" }}>{error}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
