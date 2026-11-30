export type ZoneId =
  | 'Command Hub'
  | 'Storage Zone 01'
  | 'Storage Zone 02'
  | 'Storage Zone 03'
  | 'Loading Zone'
  | 'Dispatch Area';

export interface ZoneCoord {
  id: ZoneId;
  x: number;
  z: number;
  aisleZ: number;
}

export const WAREHOUSE_ZONES: Record<ZoneId, ZoneCoord> = {
  'Command Hub': { id: 'Command Hub', x: 0, z: 0, aisleZ: 0 },
  'Storage Zone 01': { id: 'Storage Zone 01', x: -5.2, z: -3.8, aisleZ: -2.2 },
  'Storage Zone 02': { id: 'Storage Zone 02', x: 0, z: -3.8, aisleZ: -2.2 },
  'Storage Zone 03': { id: 'Storage Zone 03', x: 5.2, z: -3.8, aisleZ: -2.2 },
  'Loading Zone': { id: 'Loading Zone', x: -4.8, z: 4.1, aisleZ: 2.2 },
  'Dispatch Area': { id: 'Dispatch Area', x: 4.8, z: 4.1, aisleZ: 2.2 },
};

export interface WarehouseTask {
  id: string;
  packageName: string;
  category:
    | 'Inventory Pickup'
    | 'Package Transportation'
    | 'Storage Organization'
    | 'Loading Zone Delivery';
  description: string;
  pickupZone: ZoneId;
  dropoffZone: ZoneId;
  priority: 'High' | 'Standard';
  status: 'Pending' | 'Active' | 'Completed';
  assignedCarId: string | null;
}

export type CarStatus =
  | 'Waiting for Assignment'
  | 'Picking Inventory'
  | 'Moving Package'
  | 'Organizing Storage'
  | 'Delivering Goods'
  | 'Reporting Completion';

export interface SlaveCarState {
  id: 'Car 01' | 'Car 02' | 'Car 03' | 'Car 04';
  roleLabel: string;
  x: number;
  z: number;
  heading: number;
  currentLocation: string;
  destination: string;
  status: CarStatus;
  assignedTaskId: string | null;
  assignedTaskText: string;
  progress: number;
  carryingPackage: boolean;
  phase: 'idle' | 'to_pickup' | 'loading' | 'to_dropoff' | 'unloading';
  phaseTimer: number;
  waypoints: Array<[number, number]>;
  totalRouteDist: number;
  traveledDist: number;
  signalPulse: number; // 0..1 visual communication pulse with Master Car
}

export interface MasterAgentState {
  x: number;
  z: number;
  heading: number;
  scanAngle: number;
  targetCarId: string | null;
  allocationTimer: number;
  status:
    | 'Analysing Warehouse'
    | 'Generating Task Queue'
    | 'Allocating Tasks'
    | 'Monitoring Agents'
    | 'Updating Inventory State';
  workflowStep: number; // 0..5 corresponding to STEP 1..6
  tasksGenerated: number;
  completedTasks: number;
  currentDecision: string;
  decisionsLog: string[];
  cycleTimer: number;
}

export interface WarehouseSimState {
  running: boolean;
  master: MasterAgentState;
  slaves: SlaveCarState[];
  tasks: WarehouseTask[];
  nextTaskSeq: number;
}

// Compute orthogonal aisle-safe route between two warehouse coordinates
export function computeWarehouseRoute(
  fromX: number,
  fromZ: number,
  toZoneId: ZoneId
): Array<[number, number]> {
  const target = WAREHOUSE_ZONES[toZoneId];
  const pts: Array<[number, number]> = [];

  // Determine nearest horizontal aisle (-2.2, 0, or 2.2)
  const startAisleZ =
    fromZ < -1.1 ? -2.2 : fromZ > 1.1 ? 2.2 : 0;

  if (Math.abs(fromZ - startAisleZ) > 0.15) {
    pts.push([fromX, startAisleZ]);
  }

  // If moving between upper and lower corridors, route through central spine x = -2.4 or +2.4 (avoiding Master Hub at 0,0)
  const crossX = toZoneId === 'Storage Zone 01' || toZoneId === 'Loading Zone' ? -2.6 : 2.6;
  if (Math.abs(startAisleZ - target.aisleZ) > 0.2) {
    pts.push([crossX, startAisleZ]);
    pts.push([crossX, target.aisleZ]);
  }

  pts.push([target.x, target.aisleZ]);
  pts.push([target.x, target.z]);
  return pts;
}

function measureRouteLength(startX: number, startZ: number, pts: Array<[number, number]>): number {
  let len = 0;
  let cx = startX;
  let cz = startZ;
  for (const [px, pz] of pts) {
    len += Math.hypot(px - cx, pz - cz);
    cx = px;
    cz = pz;
  }
  return Math.max(len, 0.1);
}

export function createTaskBatch(startSeq: number): WarehouseTask[] {
  const templates: Array<Omit<WarehouseTask, 'id' | 'status' | 'assignedCarId'>> = [
    {
      packageName: 'Package A',
      category: 'Inventory Pickup',
      description: 'Pick up Package A from Storage Zone 01',
      pickupZone: 'Storage Zone 01',
      dropoffZone: 'Loading Zone',
      priority: 'High',
    },
    {
      packageName: 'Package B',
      category: 'Package Transportation',
      description: 'Transport Package B to Loading Zone',
      pickupZone: 'Storage Zone 02',
      dropoffZone: 'Loading Zone',
      priority: 'High',
    },
    {
      packageName: 'Package C',
      category: 'Storage Organization',
      description: 'Move Package C to Storage Zone 03',
      pickupZone: 'Storage Zone 01',
      dropoffZone: 'Storage Zone 03',
      priority: 'Standard',
    },
    {
      packageName: 'Package D',
      category: 'Loading Zone Delivery',
      description: 'Deliver Package D to the Dispatch Area',
      pickupZone: 'Storage Zone 03',
      dropoffZone: 'Dispatch Area',
      priority: 'High',
    },
  ];

  return templates.map((t, i) => ({
    ...t,
    id: `TSK-${String(startSeq + i).padStart(3, '0')}`,
    status: 'Pending',
    assignedCarId: null,
  }));
}

export function createInitialWarehouseState(): WarehouseSimState {
  const initialTasks = createTaskBatch(1);

  const slaves: SlaveCarState[] = [
    {
      id: 'Car 01',
      roleLabel: 'Inventory Pickup',
      x: -5.2,
      z: -2.2,
      heading: 0,
      currentLocation: 'North Aisle · Zone 01',
      destination: 'Standby Bay',
      status: 'Waiting for Assignment',
      assignedTaskId: null,
      assignedTaskText: 'Awaiting Master assignment',
      progress: 0,
      carryingPackage: false,
      phase: 'idle',
      phaseTimer: 0,
      waypoints: [],
      totalRouteDist: 1,
      traveledDist: 0,
      signalPulse: 0.9,
    },
    {
      id: 'Car 02',
      roleLabel: 'Package Transportation',
      x: -2.6,
      z: 2.2,
      heading: Math.PI / 2,
      currentLocation: 'South Spine · Loading Lane',
      destination: 'Standby Bay',
      status: 'Waiting for Assignment',
      assignedTaskId: null,
      assignedTaskText: 'Awaiting Master assignment',
      progress: 0,
      carryingPackage: false,
      phase: 'idle',
      phaseTimer: 0,
      waypoints: [],
      totalRouteDist: 1,
      traveledDist: 0,
      signalPulse: 0.7,
    },
    {
      id: 'Car 03',
      roleLabel: 'Storage Organization',
      x: 2.6,
      z: -2.2,
      heading: -Math.PI / 2,
      currentLocation: 'East Corridor · Zone 03',
      destination: 'Standby Bay',
      status: 'Waiting for Assignment',
      assignedTaskId: null,
      assignedTaskText: 'Awaiting Master assignment',
      progress: 0,
      carryingPackage: false,
      phase: 'idle',
      phaseTimer: 0,
      waypoints: [],
      totalRouteDist: 1,
      traveledDist: 0,
      signalPulse: 0.5,
    },
    {
      id: 'Car 04',
      roleLabel: 'Loading Zone Delivery',
      x: 4.8,
      z: 2.2,
      heading: Math.PI,
      currentLocation: 'Dispatch Lane · East',
      destination: 'Standby Bay',
      status: 'Waiting for Assignment',
      assignedTaskId: null,
      assignedTaskText: 'Awaiting Master assignment',
      progress: 0,
      carryingPackage: false,
      phase: 'idle',
      phaseTimer: 0,
      waypoints: [],
      totalRouteDist: 1,
      traveledDist: 0,
      signalPulse: 0.8,
    },
  ];

  const state: WarehouseSimState = {
    running: true,
    master: {
      x: 0,
      z: 0,
      heading: 0,
      scanAngle: 0,
      targetCarId: null,
      allocationTimer: 0,
      status: 'Allocating Tasks',
      workflowStep: 2,
      tasksGenerated: initialTasks.length,
      completedTasks: 0,
      currentDecision:
        'Scanned 3 storage zones and dispatch bays; dispatching 4 prioritized tasks across Car 01–04.',
      decisionsLog: [
        'STEP 1: Scanned Storage Zones 01–03, Loading Zone, and Delivery Area.',
        'STEP 2: Identified 4 pending package movements (Packages A, B, C, D).',
      ],
      cycleTimer: 0,
    },
    slaves,
    tasks: initialTasks,
    nextTaskSeq: 5,
  };

  // Immediately allocate initial batch so motion begins right away
  allocatePendingTasks(state);
  return state;
}

export function allocatePendingTasks(state: WarehouseSimState): void {
  const pending = state.tasks.filter((t) => t.status === 'Pending');
  if (pending.length === 0) return;

  // Sort High priority first
  pending.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === 'High' ? -1 : 1));

  for (const task of pending) {
    const idleCars = state.slaves.filter((c) => c.phase === 'idle');
    if (idleCars.length === 0) break;

    const pickup = WAREHOUSE_ZONES[task.pickupZone];
    // Pick nearest idle car to pickup location
    idleCars.sort(
      (a, b) =>
        Math.hypot(a.x - pickup.x, a.z - pickup.z) -
        Math.hypot(b.x - pickup.x, b.z - pickup.z)
    );
    const chosen = idleCars[0];
    const toPickup = computeWarehouseRoute(chosen.x, chosen.z, task.pickupZone);
    const fromPickupToDrop = computeWarehouseRoute(
      pickup.x,
      pickup.z,
      task.dropoffZone
    );
    const totalDist =
      measureRouteLength(chosen.x, chosen.z, toPickup) +
      measureRouteLength(pickup.x, pickup.z, fromPickupToDrop);

    task.status = 'Active';
    task.assignedCarId = chosen.id;

    chosen.assignedTaskId = task.id;
    chosen.assignedTaskText = task.description;
    chosen.destination = task.pickupZone;
    chosen.phase = 'to_pickup';
    chosen.status =
      task.category === 'Inventory Pickup'
        ? 'Picking Inventory'
        : task.category === 'Storage Organization'
        ? 'Organizing Storage'
        : task.category === 'Loading Zone Delivery'
        ? 'Delivering Goods'
        : 'Moving Package';
    chosen.waypoints = toPickup;
    chosen.totalRouteDist = totalDist;
    chosen.traveledDist = 0;
    chosen.progress = 4;
    chosen.carryingPackage = false;
    chosen.signalPulse = 1.0;

    state.master.status = 'Allocating Tasks';
    state.master.workflowStep = 2;
    state.master.targetCarId = chosen.id;
    state.master.allocationTimer = 1.6;
    state.master.currentDecision = `Assigned ${task.id} (${task.packageName}) to ${chosen.id} → ${task.pickupZone} to ${task.dropoffZone}.`;
    state.master.decisionsLog = [
      `Assigned ${task.id}: ${chosen.id} → ${task.pickupZone} → ${task.dropoffZone}`,
      ...state.master.decisionsLog,
    ].slice(0, 6);
  }
}

export function stepWarehouseSimulation(
  state: WarehouseSimState,
  dt: number
): void {
  if (!state.running) return;

  const master = state.master;
  master.cycleTimer += dt;
  master.allocationTimer = Math.max(0, master.allocationTimer - dt);

  // Active Master Car patrol inside central command hub, steering toward assigned Slave Car
  const targetSlave = master.targetCarId
    ? state.slaves.find((s) => s.id === master.targetCarId) || null
    : null;

  const patrolX = Math.sin(master.cycleTimer * 0.55) * 1.45;
  const patrolZ = Math.sin(master.cycleTimer * 1.1) * 0.65;
  const desiredMx =
    master.allocationTimer > 0 && targetSlave
      ? patrolX * 0.55 + Math.max(-1.6, Math.min(1.6, targetSlave.x * 0.35))
      : patrolX;
  const desiredMz =
    master.allocationTimer > 0 && targetSlave
      ? patrolZ * 0.55 + Math.max(-0.8, Math.min(0.8, targetSlave.z * 0.25))
      : patrolZ;

  const mdx = desiredMx - master.x;
  const mdz = desiredMz - master.z;
  const mDist = Math.hypot(mdx, mdz);
  if (mDist > 0.02) {
    const mStep = Math.min(mDist, 1.35 * dt);
    master.x += (mdx / mDist) * mStep;
    master.z += (mdz / mDist) * mStep;
    master.heading = Math.atan2(mdx, mdz);
  }

  if (master.allocationTimer > 0 && targetSlave) {
    master.scanAngle = Math.atan2(
      targetSlave.x - master.x,
      targetSlave.z - master.z
    );
  } else {
    master.scanAngle += dt * 1.55;
  }

  const speed = 2.15; // m/s warehouse speed
  let activeCount = 0;

  for (const car of state.slaves) {
    car.signalPulse = Math.max(0.18, car.signalPulse - dt * 0.35);

    if (car.phase === 'idle') continue;
    activeCount++;

    const task = state.tasks.find((t) => t.id === car.assignedTaskId);

    if (car.phase === 'to_pickup' || car.phase === 'to_dropoff') {
      if (car.waypoints.length > 0) {
        const [tx, tz] = car.waypoints[0];
        const dx = tx - car.x;
        const dz = tz - car.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.08) {
          car.x = tx;
          car.z = tz;
          car.waypoints.shift();
        } else {
          const step = Math.min(dist, speed * dt);
          car.x += (dx / dist) * step;
          car.z += (dz / dist) * step;
          car.traveledDist += step;

          const desiredHeading = Math.atan2(dx, dz);
          let diff = desiredHeading - car.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          car.heading += diff * Math.min(1, dt * 8);
        }

        car.currentLocation = describeCoordLocation(car.x, car.z);
        car.progress = Math.min(
          96,
          Math.max(4, Math.round((car.traveledDist / car.totalRouteDist) * 100))
        );
      } else {
        if (car.phase === 'to_pickup') {
          car.phase = 'loading';
          car.phaseTimer = 0.85;
          car.status = 'Picking Inventory';
          car.signalPulse = 0.95;
        } else {
          car.phase = 'unloading';
          car.phaseTimer = 0.75;
          car.status = 'Reporting Completion';
          car.progress = 99;
          car.signalPulse = 1.0;
        }
      }
    } else if (car.phase === 'loading') {
      car.phaseTimer -= dt;
      if (car.phaseTimer <= 0 && task) {
        car.carryingPackage = true;
        car.phase = 'to_dropoff';
        car.destination = task.dropoffZone;
        car.status =
          task.category === 'Loading Zone Delivery'
            ? 'Delivering Goods'
            : task.category === 'Storage Organization'
            ? 'Organizing Storage'
            : 'Moving Package';
        car.waypoints = computeWarehouseRoute(car.x, car.z, task.dropoffZone);
      }
    } else if (car.phase === 'unloading') {
      car.phaseTimer -= dt;
      if (car.phaseTimer <= 0) {
        car.carryingPackage = false;
        car.progress = 100;

        if (task) {
          task.status = 'Completed';
          master.completedTasks += 1;
          master.workflowStep = 5;
          master.status = 'Updating Inventory State';
          master.currentDecision = `${car.id} completed ${task.id} (${task.packageName} → ${task.dropoffZone}). Warehouse ledger updated.`;
          master.decisionsLog = [
            `Completed ${task.id}: ${car.id} delivered ${task.packageName} to ${task.dropoffZone}`,
            ...master.decisionsLog,
          ].slice(0, 6);
        }

        car.phase = 'idle';
        car.assignedTaskId = null;
        car.assignedTaskText = 'Awaiting Master assignment';
        car.destination = 'Standby Bay';
        car.status = 'Waiting for Assignment';
        car.progress = 0;
        car.signalPulse = 1.0;
      }
    }
  }

  // Re-allocate if pending tasks exist & cars freed up
  const pendingCount = state.tasks.filter((t) => t.status === 'Pending').length;
  if (pendingCount > 0 && state.slaves.some((c) => c.phase === 'idle')) {
    allocatePendingTasks(state);
  } else if (activeCount > 0) {
    master.workflowStep = activeCount >= 2 ? 3 : 4;
    master.status = activeCount >= 2 ? 'Monitoring Agents' : 'Analysing Warehouse';
  } else if (pendingCount === 0 && activeCount === 0) {
    // Auto-generate a fresh warehouse batch after brief pause so continuous demonstration stays alive
    if (master.cycleTimer > 2.5) {
      const freshBatch = createTaskBatch(state.nextTaskSeq);
      state.nextTaskSeq += freshBatch.length;
      state.tasks = [...freshBatch, ...state.tasks].slice(0, 12);
      master.tasksGenerated += freshBatch.length;
      master.workflowStep = 1;
      master.status = 'Generating Task Queue';
      master.currentDecision = `Detected new incoming inventory wave — generated ${freshBatch.length} tasks.`;
      master.cycleTimer = 0;
      allocatePendingTasks(state);
    }
  }
}

function describeCoordLocation(x: number, z: number): string {
  if (z < -2.9) {
    if (x < -2.6) return 'Storage Zone 01';
    if (x > 2.6) return 'Storage Zone 03';
    return 'Storage Zone 02';
  }
  if (z > 2.9) {
    return x < 0 ? 'Loading Zone' : 'Dispatch Area';
  }
  if (z < -1.1) return 'North Corridor';
  if (z > 1.1) return 'South Corridor';
  return x < 0 ? 'West Spine' : 'East Spine';
}
