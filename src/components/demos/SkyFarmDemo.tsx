import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  FileText,
  Home,
  Pause,
  Play,
  RotateCcw,
  ScanLine,
  Sprout,
  Upload,
  X,
} from 'lucide-react';
import {
  CROP_SECTORS,
  DroneTelemetrySnapshot,
  SkyFarm3D,
  SkyFarmCameraPreset,
  SkyFarmSectorId,
} from '@/src/components/three/SkyFarm3D';

interface SamplePlantSpec {
  id: SkyFarmSectorId;
  sectorLabel: string;
  coordinates: string;
  cropName: string;
  sampleTitle: string;
  visualFeatureNote: string;
  canopyTemp: string;
  lesionCoords: Array<{ x: number; y: number; r: number }>;
}

const SAMPLE_PLANTS: Record<SkyFarmSectorId, SamplePlantSpec> = {
  A: {
    id: 'A',
    sectorLabel: 'Sector A · North Terrace',
    coordinates: '13.0827° N, 77.5877° E',
    cropName: 'Solanum lycopersicum (Tomato)',
    sampleTitle: 'Sample Leaf Frame A-04',
    visualFeatureNote: 'Concentric dark ring patterns visible across lower leaf lamina.',
    canopyTemp: '27.8 °C',
    lesionCoords: [
      { x: 112, y: 84, r: 17 },
      { x: 152, y: 118, r: 22 },
      { x: 94, y: 136, r: 14 },
    ],
  },
  B: {
    id: 'B',
    sectorLabel: 'Sector B · East Ridge',
    coordinates: '13.0831° N, 77.5884° E',
    cropName: 'Capsicum annuum (Bell Pepper)',
    sampleTitle: 'Sample Leaf Frame B-11',
    visualFeatureNote: 'Diffused pale surface patches along secondary lateral veins.',
    canopyTemp: '26.4 °C',
    lesionCoords: [
      { x: 124, y: 74, r: 20 },
      { x: 142, y: 126, r: 16 },
    ],
  },
  C: {
    id: 'C',
    sectorLabel: 'Sector C · Lower Basin',
    coordinates: '13.0819° N, 77.5872° E',
    cropName: 'Oryza sativa (Paddy Canopy)',
    sampleTitle: 'Sample Leaf Frame C-02',
    visualFeatureNote: 'Uniform midrib symmetry and intact foliar epidermis.',
    canopyTemp: '24.9 °C',
    lesionCoords: [],
  },
  D: {
    id: 'D',
    sectorLabel: 'Sector D · South Slope',
    coordinates: '13.0815° N, 77.5889° E',
    cropName: 'Triticum aestivum (Wheat)',
    sampleTitle: 'Sample Leaf Frame D-09',
    visualFeatureNote: 'Clustered linear pustule textures along leaf blade margin.',
    canopyTemp: '28.5 °C',
    lesionCoords: [
      { x: 96, y: 88, r: 13 },
      { x: 138, y: 94, r: 18 },
      { x: 122, y: 134, r: 20 },
      { x: 156, y: 72, r: 11 },
    ],
  },
};

const WORKFLOW_STEPS = [
  { key: 'drone', label: 'Drone' },
  { key: 'rpi', label: 'Raspberry Pi' },
  { key: 'capture', label: 'Image Capture' },
  { key: 'analysis', label: 'AI Analysis' },
  { key: 'detection', label: 'Disease Detection' },
  { key: 'report', label: 'Diagnosis Report' },
];

interface ModelAnalysisResult {
  diagnosis: string;
  confidence: string;
  severity: string;
  observedFeatures: string;
  recommendations: string;
}

function renderProceduralLeafDataUrl(spec: SamplePlantSpec): string {
  if (typeof document === 'undefined') return '';
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Monochrome optical field backdrop
  ctx.fillStyle = '#0a0a0c';
  ctx.fillRect(0, 0, size, size);

  // Sensor crosshair grid
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Botanical leaf silhouette
  ctx.fillStyle = '#202024';
  ctx.strokeStyle = '#a1a1aa';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 28);
  ctx.bezierCurveTo(192, 58, 212, 134, 178, 198);
  ctx.bezierCurveTo(156, 224, 128, 232, 128, 232);
  ctx.bezierCurveTo(128, 232, 100, 224, 78, 198);
  ctx.bezierCurveTo(44, 134, 64, 58, 128, 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Midrib and lateral veins
  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(128, 34);
  ctx.lineTo(128, 232);
  ctx.stroke();

  ctx.strokeStyle = '#71717a';
  ctx.lineWidth = 1.1;
  [
    [128, 76, 174, 58],
    [128, 112, 186, 94],
    [128, 150, 178, 136],
    [128, 76, 82, 58],
    [128, 112, 70, 94],
    [128, 150, 78, 136],
  ].forEach(([x1, y1, x2, y2]) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  });

  // Procedural focal spots matching sample geometry
  spec.lesionCoords.forEach((spot) => {
    const grad = ctx.createRadialGradient(spot.x, spot.y, 2, spot.x, spot.y, spot.r);
    grad.addColorStop(0, 'rgba(245, 245, 243, 0.85)');
    grad.addColorStop(0.55, 'rgba(180, 180, 188, 0.4)');
    grad.addColorStop(1, 'rgba(120, 120, 128, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, spot.r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  return canvas.toDataURL('image/png');
}

export function SkyFarmDemo({
  compact = false,
  fullScreen = false,
}: {
  compact?: boolean;
  fullScreen?: boolean;
}) {
  const [sectorId, setSectorId] = useState<SkyFarmSectorId>('A');
  const [droneRunning, setDroneRunning] = useState<boolean>(true);
  const [cameraPreset, setCameraPreset] = useState<SkyFarmCameraPreset>('overview');
  const [returnSignal, setReturnSignal] = useState(0);
  const [captureSignal, setCaptureSignal] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);

  const [telemetry, setTelemetry] = useState<DroneTelemetrySnapshot>({
    phase: 'Taking Off',
    altitudeM: 0,
    speedMs: 0,
    rotorPct: 50,
    captureFlash: false,
  });

  const [panelMode, setPanelMode] = useState<'none' | 'inspect' | 'station' | 'report'>(
    fullScreen ? 'inspect' : 'inspect'
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [pipelineStep, setPipelineStep] = useState<number>(2);
  const [analyzing, setAnalyzing] = useState<boolean>(false);

  const [modelConnected, setModelConnected] = useState<boolean | null>(null);
  const [modelName, setModelName] = useState<string | null>(null);
  const [modelResult, setModelResult] = useState<ModelAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisMode, setAnalysisMode] = useState<'idle' | 'model' | 'demonstration'>('idle');

  const [uploadedLeafDataUrl, setUploadedLeafDataUrl] = useState<string | null>(null);
  const [uploadedLeafName, setUploadedLeafName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sampleSpec = SAMPLE_PLANTS[sectorId];
  const generatedLeafUrl = useMemo(
    () => renderProceduralLeafDataUrl(sampleSpec),
    [sampleSpec]
  );
  const activeLeafImage = uploadedLeafDataUrl || generatedLeafUrl;

  useEffect(() => {
    let active = true;
    fetch('/api/skyfarm/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setModelConnected(Boolean(data.connected));
        setModelName(data.model || null);
      })
      .catch(() => {
        if (active) {
          setModelConnected(false);
          setModelName(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectSector = useCallback((id: SkyFarmSectorId) => {
    setSectorId(id);
    setUploadedLeafDataUrl(null);
    setUploadedLeafName(null);
    setModelResult(null);
    setAnalysisError(null);
    setAnalysisMode('idle');
    setPipelineStep(2);
    setPanelMode('inspect');
  }, []);

  const handleSelectStation = useCallback(() => {
    setCameraPreset('station');
    setPanelMode('station');
  }, []);

  const handleCaptureComplete = useCallback(() => {
    setPipelineStep((prev) => (prev < 2 ? 2 : prev));
  }, []);

  const handleStartAnalysis = async () => {
    setPanelMode('inspect');
    setAnalyzing(true);
    setAnalysisError(null);
    setModelResult(null);
    setPipelineStep(0);
    setCaptureSignal((s) => s + 1);
    setDroneRunning(true);

    // Step through hardware pipeline phases sequentially
    await new Promise((r) => setTimeout(r, 260));
    setPipelineStep(1);
    await new Promise((r) => setTimeout(r, 260));
    setPipelineStep(2);
    await new Promise((r) => setTimeout(r, 260));
    setPipelineStep(3);

    try {
      const resp = await fetch('/api/skyfarm/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: activeLeafImage,
          mimeType: 'image/png',
          cropName: sampleSpec.cropName,
          sectorLabel: sampleSpec.sectorLabel,
        }),
      });
      const data = await resp.json();

      if (!resp.ok) {
        setAnalysisError(data?.error || 'Model analysis request failed.');
        setAnalysisMode('idle');
        setAnalyzing(false);
        return;
      }

      if (data.connected && data.result) {
        setModelConnected(true);
        setModelName(data.model || 'gemini-4-hydrogen');
        setModelResult(data.result);
        setAnalysisMode('model');
        setPipelineStep(4);
        await new Promise((r) => setTimeout(r, 260));
        setPipelineStep(5);
      } else {
        // No live AI model connected: explicitly enter labeled demonstration mode without fake predictions
        setModelConnected(false);
        setModelName(null);
        setModelResult(null);
        setAnalysisMode('demonstration');
        setPipelineStep(5);
      }
    } catch {
      setModelConnected(false);
      setModelResult(null);
      setAnalysisMode('demonstration');
      setPipelineStep(5);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleResetEnvironment = () => {
    setDroneRunning(true);
    setCameraPreset('overview');
    setSectorId('A');
    setUploadedLeafDataUrl(null);
    setUploadedLeafName(null);
    setModelResult(null);
    setAnalysisError(null);
    setAnalysisMode('idle');
    setPipelineStep(0);
    setResetSignal((s) => s + 1);
  };

  const handleUploadLeaf = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedLeafDataUrl(reader.result);
        setUploadedLeafName(file.name);
        setModelResult(null);
        setAnalysisMode('idle');
        setAnalysisError(null);
        setPanelMode('inspect');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const containerHeightClass = fullScreen
    ? 'w-full h-full'
    : compact
    ? 'h-[540px] w-full'
    : 'h-[640px] w-full';

  return (
    <div
      className={`relative bg-[#050505] overflow-hidden ${
        fullScreen ? '' : 'border border-white/15'
      } ${containerHeightClass}`}
    >
      {/* Full-Viewport 3D Agricultural Environment */}
      <div className="w-full h-full">
        <SkyFarm3D
          activeSectorId={sectorId}
          droneRunning={droneRunning}
          returnHomeSignal={returnSignal}
          captureSignal={captureSignal}
          resetSignal={resetSignal}
          cameraPreset={cameraPreset}
          onSelectSector={handleSelectSector}
          onSelectStation={handleSelectStation}
          onTelemetry={setTelemetry}
          onCaptureComplete={handleCaptureComplete}
        />
      </div>

      {/* Top-Right Compact Telemetry Readout */}
      <div
        className={`pointer-events-auto absolute ${
          fullScreen ? 'top-3 right-3 sm:top-4 sm:right-4' : 'top-3 right-3'
        } z-20 flex flex-wrap items-center gap-3 px-3 py-1.5 bg-[#08080A]/92 border border-white/15 text-[11px] font-mono text-zinc-300`}
      >
        <span className="text-white font-medium">{telemetry.phase}</span>
        <span aria-hidden="true" className="text-zinc-600">
          ·
        </span>
        <span className="tabular-nums">ALT {telemetry.altitudeM.toFixed(1)}m</span>
        <span className="hidden sm:inline tabular-nums">
          SPD {telemetry.speedMs.toFixed(1)}m/s
        </span>
        <span className="hidden md:inline tabular-nums">
          ROTORS {telemetry.rotorPct}%
        </span>
      </div>

      {/* Floating Plant Inspection / Diagnosis / Station Panel */}
      {panelMode !== 'none' && (
        <aside
          className={`pointer-events-auto absolute ${
            fullScreen ? 'top-14 right-3 sm:top-16 sm:right-4' : 'top-12 right-3'
          } z-20 w-[min(360px,calc(100vw-24px))] max-h-[calc(100%-150px)] overflow-y-auto bg-[#08080A]/94 border border-white/20 p-4 space-y-3.5 text-xs`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/12">
            <div className="font-mono uppercase tracking-[0.12em] text-[10px] text-zinc-400">
              {panelMode === 'station'
                ? 'Monitoring Station · Raspberry Pi'
                : panelMode === 'report'
                ? 'SkyFarm · Diagnosis Report'
                : 'SkyFarm · Plant Inspection'}
            </div>
            <button
              type="button"
              onClick={() => setPanelMode('none')}
              aria-label="Close inspection panel"
              className="p-1 text-zinc-400 hover:text-white border border-white/15 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {panelMode === 'station' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-white font-medium">
                <Cpu className="w-4 h-4 text-zinc-300" />
                <span>Raspberry Pi Compute Node</span>
              </div>
              <p className="text-zinc-300 leading-relaxed">
                Receives captured foliar frames over optical wireless uplink from UAV-01,
                packages image metadata with GPS sector coordinates, and dispatches frames
                to the vision classifier when connected.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 font-mono text-[11px]">
                <div>
                  <span className="text-zinc-500 block text-[10px]">Model Status</span>
                  <span className="text-white">
                    {modelConnected ? `Connected (${modelName})` : 'Not Connected'}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block text-[10px]">Active Sector</span>
                  <span className="text-white">Sector {sectorId}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPanelMode('inspect')}
                className="w-full py-2 text-[11px] font-mono uppercase tracking-wider bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Open Crop Inspection Panel
              </button>
            </div>
          ) : (
            <>
              {/* Crop Sector Picker */}
              <div className="grid grid-cols-4 gap-1.5">
                {CROP_SECTORS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => handleSelectSector(sec.id)}
                    className={`py-1.5 text-[11px] font-mono border transition-colors cursor-pointer whitespace-nowrap ${
                      sectorId === sec.id
                        ? 'bg-white text-black border-white font-medium'
                        : 'border-white/15 text-zinc-400 hover:text-white'
                    }`}
                  >
                    Plot {sec.id}
                  </button>
                ))}
              </div>

              {/* Sample Leaf Capture + Metadata */}
              <div className="grid grid-cols-12 gap-3 items-center border border-white/12 bg-[#050505] p-2.5">
                <div className="col-span-5 relative aspect-square border border-white/15 bg-[#0A0A0C] overflow-hidden">
                  {activeLeafImage ? (
                    <img
                      src={activeLeafImage}
                      alt={`${sampleSpec.sampleTitle} — ${sampleSpec.cropName}`}
                      className="w-full h-full object-cover grayscale"
                    />
                  ) : null}
                  <div className="absolute bottom-1 left-1 right-1 text-[9px] font-mono text-zinc-400 truncate bg-black/70 px-1">
                    {uploadedLeafName || sampleSpec.sampleTitle}
                  </div>
                </div>

                <div className="col-span-7 space-y-1.5 text-[11px]">
                  <div className="text-[10px] font-mono text-zinc-500">
                    {sampleSpec.coordinates}
                  </div>
                  <div className="text-white font-medium leading-snug">
                    {sampleSpec.cropName}
                  </div>
                  <p className="text-zinc-400 leading-snug">
                    {sampleSpec.visualFeatureNote}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-white/20 text-zinc-300 hover:text-white hover:border-white cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Upload Leaf</span>
                    </button>
                    {uploadedLeafDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedLeafDataUrl(null);
                          setUploadedLeafName(null);
                        }}
                        className="text-[10px] font-mono text-zinc-400 hover:text-white underline cursor-pointer"
                      >
                        Reset Sample
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadLeaf}
                      className="hidden"
                    />
                  </div>
                </div>
              </div>

              {/* 6-Step Interactive Workflow Progress */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-500">
                  Workflow Pipeline
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {WORKFLOW_STEPS.map((st, idx) => {
                    const active = idx === pipelineStep;
                    const done = idx < pipelineStep;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setPipelineStep(idx)}
                        className={`px-2 py-1.5 text-left border text-[10px] font-mono transition-colors cursor-pointer truncate ${
                          active
                            ? 'bg-white text-black border-white font-medium'
                            : done
                            ? 'border-white/30 text-zinc-200 bg-[#121215]'
                            : 'border-white/10 text-zinc-500'
                        }`}
                      >
                        0{idx + 1}. {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Row */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleStartAnalysis}
                  disabled={analyzing}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-[11px] font-mono uppercase tracking-wider bg-white text-black hover:bg-zinc-200 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  <span>{analyzing ? 'Analyzing...' : 'Start Analysis'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPanelMode('report')}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-[11px] font-mono uppercase tracking-wider border border-white/25 text-zinc-200 hover:border-white hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
              </div>

              {/* Model Output OR Explicit Honest Demonstration Notice */}
              <div className="border-t border-white/12 pt-3 space-y-2">
                {analysisError && (
                  <div className="border border-white/25 bg-[#111114] p-2.5 text-[11px] text-zinc-200">
                    Model request error: {analysisError}
                  </div>
                )}

                {analysisMode === 'model' && modelResult ? (
                  <div className="space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-300">
                      Live AI Model Output · {modelName}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] border border-white/15 bg-[#050505] p-2.5">
                      <div>
                        <span className="text-zinc-500 block text-[10px]">Diagnosis</span>
                        <span className="text-white font-medium">{modelResult.diagnosis}</span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[10px]">Confidence</span>
                        <span className="font-mono tabular-nums text-white">
                          {modelResult.confidence}
                        </span>
                      </div>
                      <div className="col-span-2 pt-1 border-t border-white/10">
                        <span className="text-zinc-500 block text-[10px]">
                          Observed Features ({modelResult.severity})
                        </span>
                        <span className="text-zinc-300">{modelResult.observedFeatures}</span>
                      </div>
                      <div className="col-span-2 pt-1 border-t border-white/10">
                        <span className="text-zinc-500 block text-[10px]">
                          Recommendations
                        </span>
                        <span className="text-zinc-200">{modelResult.recommendations}</span>
                      </div>
                    </div>
                  </div>
                ) : analysisMode === 'demonstration' ? (
                  <div className="space-y-1.5 border border-white/20 bg-[#0D0D10] p-3 text-[11px]">
                    <div className="font-mono uppercase tracking-[0.1em] text-[10px] text-white">
                      Demonstration Only · No AI Model Connected
                    </div>
                    <p className="text-zinc-300 leading-relaxed">
                      This step demonstrates the workflow from UAV capture and Raspberry Pi
                      telemetry to vision analysis, not a real AI prediction.
                    </p>
                    <p className="text-zinc-500 leading-relaxed">
                      Diagnosis, confidence score, and treatment recommendations are
                      displayed only when backed by live vision model output.
                    </p>
                  </div>
                ) : (
                  <div className="text-[11px] text-zinc-400">
                    {modelConnected === true
                      ? `Vision model connected (${modelName}). Click Start Analysis to inspect the active sample leaf.`
                      : 'No AI model connected — Start Analysis runs an interactive workflow demonstration without fabricated predictions.'}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[min(940px,calc(100%-24px))] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 text-[10px] font-mono uppercase tracking-[0.12em] bg-[#08080A]/94 border border-b-0 border-white/20 text-zinc-300 hover:text-white cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3 h-3" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full bg-[#08080A]/94 border border-white/20 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
            {/* Primary Flight & Workflow Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDroneRunning((r) => !r)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {droneRunning ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Drone</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Start Drone</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setDroneRunning(true);
                  setReturnSignal((s) => s + 1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border border-white/20 text-zinc-200 hover:border-white hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Land</span>
              </button>

              <button
                type="button"
                onClick={handleResetEnvironment}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border border-white/15 text-zinc-300 hover:border-white hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setPanelMode((m) => (m === 'inspect' ? 'none' : 'inspect'))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  panelMode === 'inspect'
                    ? 'bg-white text-black border-white'
                    : 'border-white/20 text-zinc-200 hover:border-white'
                }`}
              >
                <Sprout className="w-3.5 h-3.5" />
                <span>Inspect Crops</span>
              </button>

              <button
                type="button"
                onClick={handleStartAnalysis}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border border-white/20 text-zinc-200 hover:border-white hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>Start Analysis</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setPanelMode((m) => (m === 'report' ? 'none' : 'report'))
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  panelMode === 'report'
                    ? 'bg-white text-black border-white'
                    : 'border-white/15 text-zinc-300 hover:border-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Diagnosis Report</span>
              </button>
            </div>

            {/* Camera Views */}
            <div className="flex items-center gap-1 border-l border-white/15 pl-2">
              <Camera className="w-3.5 h-3.5 text-zinc-500 mr-1 hidden sm:inline" />
              {(
                [
                  { id: 'overview', label: 'Field' },
                  { id: 'drone', label: 'Drone' },
                  { id: 'crop', label: 'Crop' },
                  { id: 'station', label: 'RPi' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setCameraPreset(cam.id)}
                  className={`px-2 py-1 text-[10px] font-mono border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    cameraPreset === cam.id
                      ? 'bg-white text-black border-white'
                      : 'border-white/15 text-zinc-400 hover:text-white'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
