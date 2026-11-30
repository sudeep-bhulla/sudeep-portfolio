import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cpu,
  Pause,
  Play,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  MungoCameraPreset,
  MungoWarehouse3D,
  SelectedAgentEntity,
} from '@/src/components/three/MungoWarehouse3D';
import {
  allocatePendingTasks,
  createInitialWarehouseState,
  createTaskBatch,
  stepWarehouseSimulation,
  WarehouseSimState,
} from '@/src/lib/mungoWarehouseSim';

const WORKFLOW_STEPS = [
  'Warehouse Scan',
  'Task Queue',
  'Allocation',
  'Execution',
  'Monitoring',
  'Completion',
];

export function MungoDemo({
  compact = false,
  fullScreen = false,
}: {
  compact?: boolean;
  fullScreen?: boolean;
}) {
  const simRef = useRef<WarehouseSimState>(createInitialWarehouseState());
  const [, setRenderTick] = useState(0);
  const [selectedEntity, setSelectedEntity] =
    useState<SelectedAgentEntity>('master');
  const [cameraPreset, setCameraPreset] = useState<MungoCameraPreset>('overview');
  const [running, setRunning] = useState<boolean>(true);
  const [dashboardOpen, setDashboardOpen] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const syncUi = useCallback(() => {
    setRenderTick((t) => (t + 1) % 100000);
  }, []);

  useEffect(() => {
    let last = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (simRef.current.running) {
        stepWarehouseSimulation(simRef.current, dt);
      }
    }, 33);
    return () => window.clearInterval(interval);
  }, []);

  const handleToggleRun = () => {
    const next = !simRef.current.running;
    simRef.current.running = next;
    setRunning(next);
    syncUi();
  };

  const handleReset = () => {
    simRef.current = createInitialWarehouseState();
    setRunning(true);
    setSelectedEntity('master');
    setCameraPreset('overview');
    syncUi();
  };

  const handleGenerateTasks = () => {
    const sim = simRef.current;
    const batch = createTaskBatch(sim.nextTaskSeq);
    sim.nextTaskSeq += batch.length;
    sim.tasks = [...batch, ...sim.tasks].slice(0, 14);
    sim.master.tasksGenerated += batch.length;
    sim.master.workflowStep = 1;
    sim.master.status = 'Generating Task Queue';
    sim.master.currentDecision = `Generated ${batch.length} new warehouse tasks (Packages A–D). Evaluating idle Slave Cars.`;
    sim.master.decisionsLog = [
      `Generated batch TSK-${String(sim.nextTaskSeq - 4).padStart(3, '0')}..${String(
        sim.nextTaskSeq - 1
      ).padStart(3, '0')}`,
      ...sim.master.decisionsLog,
    ].slice(0, 6);
    allocatePendingTasks(sim);
    syncUi();
  };

  const handleSelectEntity = useCallback((entity: SelectedAgentEntity) => {
    setSelectedEntity(entity);
    setDashboardOpen(true);
  }, []);

  const sim = simRef.current;
  const activeWorkers = sim.slaves.filter((c) => c.phase !== 'idle').length;
  const pendingTasks = sim.tasks.filter(
    (t) => t.status === 'Pending' || t.status === 'Active'
  );
  const selectedSlave =
    selectedEntity !== 'master'
      ? sim.slaves.find((s) => s.id === selectedEntity) || null
      : null;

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
      {/* Full-Viewport 3D Autonomous Warehouse */}
      <div className="w-full h-full">
        <MungoWarehouse3D
          simRef={simRef}
          selectedEntity={selectedEntity}
          cameraPreset={cameraPreset}
          onSelectEntity={handleSelectEntity}
          onTickSync={syncUi}
        />
      </div>

      {/* Top-Right Compact Warehouse Telemetry Strip */}
      <div
        className={`pointer-events-auto absolute ${
          fullScreen ? 'top-3 right-3 sm:top-4 sm:right-4' : 'top-3 right-3'
        } z-20 flex flex-wrap items-center gap-3 px-3 py-1.5 bg-[#08080A]/92 border border-white/15 text-[11px] font-mono text-zinc-300`}
      >
        <span className="text-white font-medium">{sim.master.status}</span>
        <span aria-hidden="true" className="text-zinc-600">
          ·
        </span>
        <span className="tabular-nums">ACTIVE {activeWorkers}/4</span>
        <span className="hidden sm:inline tabular-nums">
          PENDING {pendingTasks.length}
        </span>
        <span className="hidden sm:inline tabular-nums">
          DONE {sim.master.completedTasks}
        </span>
        <button
          type="button"
          onClick={() => setDashboardOpen((o) => !o)}
          className="text-[10px] uppercase tracking-wider text-zinc-300 hover:text-white underline underline-offset-4 cursor-pointer"
        >
          {dashboardOpen ? 'Hide Panel' : 'Dashboard'}
        </button>
      </div>

      {/* Compact Floating Warehouse & Agent Intelligence Panel */}
      {dashboardOpen && (
        <aside
          className={`pointer-events-auto absolute ${
            fullScreen ? 'top-14 right-3 sm:top-16 sm:right-4' : 'top-12 right-3'
          } z-20 w-[min(350px,calc(100vw-24px))] max-h-[calc(100%-150px)] overflow-y-auto bg-[#08080A]/94 border border-white/20 p-4 space-y-3.5 text-xs`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/12">
            <div className="flex items-center gap-1.5 font-mono uppercase tracking-[0.12em] text-[10px] text-zinc-400">
              <Cpu className="w-3.5 h-3.5 text-zinc-300" />
              <span>Warehouse Dashboard</span>
            </div>
            <button
              type="button"
              onClick={() => setDashboardOpen(false)}
              aria-label="Close warehouse dashboard"
              className="p-1 text-zinc-400 hover:text-white border border-white/15 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Key Counters */}
          <div className="grid grid-cols-3 gap-2 border border-white/12 bg-[#050505] p-2.5">
            <div>
              <span className="block text-[9px] font-mono uppercase text-zinc-500">
                Active Cars
              </span>
              <span className="font-mono text-lg text-white tabular-nums">
                {String(activeWorkers).padStart(2, '0')}
              </span>
            </div>
            <div>
              <span className="block text-[9px] font-mono uppercase text-zinc-500">
                Pending
              </span>
              <span className="font-mono text-lg text-white tabular-nums">
                {String(pendingTasks.length).padStart(2, '0')}
              </span>
            </div>
            <div>
              <span className="block text-[9px] font-mono uppercase text-zinc-500">
                Completed
              </span>
              <span className="font-mono text-lg text-white tabular-nums">
                {String(sim.master.completedTasks).padStart(2, '0')}
              </span>
            </div>
          </div>

          {/* 6-Step Coordination Strip */}
          <div className="grid grid-cols-3 gap-1">
            {WORKFLOW_STEPS.map((label, idx) => (
              <div
                key={label}
                className={`px-2 py-1 border text-[10px] font-mono truncate ${
                  sim.master.workflowStep === idx
                    ? 'bg-white text-black border-white font-medium'
                    : 'border-white/10 text-zinc-500'
                }`}
              >
                0{idx + 1}. {label}
              </div>
            ))}
          </div>

          {/* Selected Agent Intelligence Inspector */}
          <div className="border border-white/15 bg-[#050505] p-3 space-y-2">
            {selectedEntity === 'master' ? (
              <>
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-400">
                  <span>Master Car Intelligence</span>
                  <span className="text-white">{sim.master.status}</span>
                </div>
                <p className="text-[11px] text-zinc-200 leading-relaxed">
                  {sim.master.currentDecision}
                </p>
                <div className="space-y-1 pt-1.5 border-t border-white/10">
                  {sim.master.decisionsLog.slice(0, 3).map((entry, idx) => (
                    <div
                      key={idx}
                      className="text-[10px] font-mono text-zinc-400 truncate"
                      title={entry}
                    >
                      — {entry}
                    </div>
                  ))}
                </div>
              </>
            ) : selectedSlave ? (
              <>
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-400">
                  <span>
                    {selectedSlave.id} · {selectedSlave.roleLabel}
                  </span>
                  <span className="text-white tabular-nums">
                    {selectedSlave.progress}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-zinc-500 block text-[10px]">Location</span>
                    <span className="text-zinc-200">{selectedSlave.currentLocation}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">Destination</span>
                    <span className="text-zinc-200">{selectedSlave.destination}</span>
                  </div>
                </div>
                <div className="text-[11px] pt-1 border-t border-white/10">
                  <span className="text-zinc-500 block text-[10px]">Assigned Task</span>
                  <span className="text-white">{selectedSlave.assignedTaskText}</span>
                </div>
              </>
            ) : null}
          </div>

          {/* Live Slave Car Fleet Assignments */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-500">
              Current Assignments
            </div>
            <div className="space-y-1.5">
              {sim.slaves.map((car) => {
                const isSel = selectedEntity === car.id;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => handleSelectEntity(car.id)}
                    className={`w-full text-left p-2 border transition-colors cursor-pointer ${
                      isSel
                        ? 'border-white bg-[#141416]'
                        : 'border-white/12 bg-[#050505] hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-white font-medium">
                        {car.id}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-300">
                        {car.phase === 'idle' ? 'Standby' : `${car.progress}%`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-400 mt-0.5">
                      <span className="truncate">{car.status}</span>
                      <span className="font-mono text-zinc-500 shrink-0 ml-2">
                        {car.destination}
                      </span>
                    </div>
                    <div className="mt-1 h-0.5 w-full bg-white/10">
                      <div
                        className="h-full bg-white transition-all duration-150"
                        style={{ width: `${car.progress}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[min(960px,calc(100%-24px))] flex flex-col items-center">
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
            {/* Simulation Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleRun}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono bg-white text-black hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {running ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Start</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleGenerateTasks}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border border-white/25 text-white hover:bg-white hover:text-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Generate Tasks</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border border-white/15 text-zinc-300 hover:border-white hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {/* Agent Selector */}
            <div className="flex flex-wrap items-center gap-1">
              {(
                ['master', 'Car 01', 'Car 02', 'Car 03', 'Car 04'] as SelectedAgentEntity[]
              ).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectEntity(id)}
                  className={`px-2 py-1 text-[10px] font-mono border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedEntity === id
                      ? 'bg-white text-black border-white font-medium'
                      : 'border-white/15 text-zinc-400 hover:text-white'
                  }`}
                >
                  {id === 'master' ? 'Master' : id}
                </button>
              ))}
            </div>

            {/* Camera Views */}
            <div className="flex items-center gap-1 border-l border-white/15 pl-2">
              <Camera className="w-3.5 h-3.5 text-zinc-500 mr-1 hidden sm:inline" />
              {(
                [
                  { id: 'overview', label: 'Floor' },
                  { id: 'follow', label: 'Follow' },
                  { id: 'master', label: 'Master' },
                  { id: 'dispatch', label: 'Docks' },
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
