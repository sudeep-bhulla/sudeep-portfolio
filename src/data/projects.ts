export type ProjectId =
  | 'skyfarm'
  | 'mungo'
  | 'fraud-detection'
  | 'skyconnect'
  | 'ecommerce-analytics'
  | 'heart-disease';

export interface ProjectCaseStudy {
  id: ProjectId;
  index: string;
  title: string;
  subtitle: string;
  domain: string;
  year: string;
  image: string;
  imageAlt: string;
  summary: string;
  architectureNote: string;
  technologies: string[];
  workflowSteps: string[];
  simulationNotice: string;
  has3D: boolean;
  preferLiveDemoAsPrimary?: boolean;
}

export const PROJECTS: ProjectCaseStudy[] = [
  {
    id: 'skyfarm',
    index: '01',
    title: 'SkyFarm',
    subtitle: 'Autonomous Edge-Vision Drone & Plant Pathology Pipeline',
    domain: 'Computer Vision · Embedded AI · Robotics',
    year: '2025',
    image: '',
    imageAlt: '',
    summary:
      'An aerial agricultural inspection system pairing autonomous quadcopter flight paths with onboard Raspberry Pi image capture and plant pathology analysis.',
    architectureNote:
      'Captures foliar frames across agricultural crop rows, routes imagery through the Raspberry Pi compute node, and connects to an upstream vision model when available.',
    technologies: ['Python', 'PyTorch', 'OpenCV', 'Raspberry Pi', 'Three.js'],
    workflowSteps: [
      'Drone',
      'Raspberry Pi',
      'Image Capture',
      'AI Analysis',
      'Disease Detection',
      'Diagnosis Report',
    ],
    simulationNotice:
      'Full-Screen Interactive 3D Agricultural Environment · Live model inference when connected, clearly labeled demonstration otherwise',
    has3D: true,
    preferLiveDemoAsPrimary: true,
  },
  {
    id: 'mungo',
    index: '02',
    title: 'Mungo',
    subtitle: 'Autonomous Multi-Agent Warehouse Management System',
    domain: 'Agentic Systems · Autonomous Robotics · Coordination AI',
    year: '2025',
    image: '',
    imageAlt: '',
    summary:
      'Mungo is a multi-agent warehouse automation system where one central Master Car continuously analyses warehouse zones, evaluates priorities, and visibly assigns tasks to autonomous Slave Cars.',
    architectureNote:
      'Pairs centralized spatial intelligence (Master Car) with decentralized task execution (Slave Cars), routing vehicles along warehouse corridors with real-time completion feedback.',
    technologies: ['Python', 'Multi-Agent Systems', 'Task Allocation', 'Path Planning', 'Three.js'],
    workflowSteps: [
      'Warehouse Environment',
      'Master Agent',
      'Task Allocation',
      'Slave Agents',
      'Task Execution',
      'Master Agent Feedback',
    ],
    simulationNotice:
      'Full-Screen Interactive 3D Warehouse Simulation · Autonomous client-side Master/Slave coordination (no external hardware connected)',
    has3D: true,
    preferLiveDemoAsPrimary: true,
  },
  {
    id: 'fraud-detection',
    index: '03',
    title: 'Fraud Detection',
    subtitle: 'Real-Time 3D Banking Network & Rule-Based Anomaly Inspection',
    domain: 'Machine Learning · Anomaly Detection · FinTech',
    year: '2025',
    image: '',
    imageAlt: '',
    summary:
      'An interactive 3D banking and payment transfer environment linking architectural bank institutions, customer account nodes, and a central monitoring core with continuous live money movement and transparent fraud triggers.',
    architectureNote:
      'Supports real-time rule-based suspicious transfer scenarios (₹95,000 spikes, velocity bursts, repeated structuring) alongside native CSV/XLSX ledger inspection without fabricating missing fraud labels.',
    technologies: ['Python', 'Scikit-learn', 'Pandas', 'Three.js', 'CSV / XLSX Parsing'],
    workflowSteps: [
      'Origin Account',
      'Issuing Bank',
      'Central Monitoring Core',
      'Beneficiary Bank',
      'Rule Audit & Review',
    ],
    simulationNotice:
      'Real-Time 3D Banking Simulation · Transparent rule-based scenarios + CSV/XLSX upload',
    has3D: true,
    preferLiveDemoAsPrimary: true,
  },
  {
    id: 'skyconnect',
    index: '04',
    title: 'SkyConnect',
    subtitle: 'Interactive 3D Multi-Floor Office & Team Communication Twin',
    domain: 'Full-Stack Systems · Django · Team Communication',
    year: '2024',
    image: '',
    imageAlt: '',
    summary:
      'An architectural 3D corporate office environment populated with animated employees walking corridors, working at desks, conferring in meeting rooms, and exchanging live SkyConnect messages.',
    architectureNote:
      'Reconstructs the multi-department Django workspace concept in 3D with clickable employee avatars, real-time 3D message arcs, conference room rosters, and local browser conversation history.',
    technologies: ['Django', 'Python', 'HTML / CSS / JS', 'Three.js', 'Local Persistence'],
    workflowSteps: [
      '3D Office Navigation',
      'Employee Selection',
      'Profile Inspection',
      'Animated Message Arcs',
      'Meeting Coordination',
    ],
    simulationNotice:
      'Interactive 3D Office Prototype · Fictional employees & browser persistence (distinct from live Django backend)',
    has3D: true,
    preferLiveDemoAsPrimary: true,
  },
  {
    id: 'ecommerce-analytics',
    index: '05',
    title: 'E-Commerce Analytics',
    subtitle: '3D Warehouse Fulfillment Twin, Customer Network & MySQL Explorer',
    domain: 'Data Engineering · MySQL Analytics · Business Intelligence',
    year: '2024',
    image: '',
    imageAlt: '',
    summary:
      'A dual-mode 3D commerce twin pairing live warehouse order picking, packing, and truck dispatch animations with a spatial customer-to-product relational graph modeled on a 500-customer, 3,000-order MySQL schema.',
    architectureNote:
      'Connects physical 3D warehouse logistics and customer purchasing networks to live filters, 2024–2025 revenue charts, optional CSV upload, and an interactive Behind-the-Data SQL explorer.',
    technologies: ['MySQL', 'SQL Joins & Aggregations', 'TypeScript', 'Three.js', 'Data Visualization'],
    workflowSteps: [
      'Order Placed',
      'Shelf Picked',
      'Packing Station',
      'Truck Dispatch',
      'SQL Analytics & Cohort Graph',
    ],
    simulationNotice:
      'Interactive 3D Warehouse & Network Twin · Simulated MySQL schema (500 customers · 30 SKUs · 3,000 orders) + CSV upload',
    has3D: true,
    preferLiveDemoAsPrimary: true,
  },
  {
    id: 'heart-disease',
    index: '06',
    title: 'Heart Disease Analysis',
    subtitle: '3D Anatomical Heart & Scientific Clinical Data Exploration Field',
    domain: 'Exploratory Data Analysis · Statistics · Scientific Computing',
    year: '2024',
    image: '',
    imageAlt: '',
    summary:
      'An educational scientific visualization uniting a procedurally sculpted monochrome 3D anatomical heart with an orbiting field of feature nodes, live dataset distribution bars, and weighted correlation filaments.',
    architectureNote:
      'Computes histograms, bivariate scatter plots, and a 9×9 Pearson correlation matrix dynamically from the 303-record clinical sample or user-uploaded CSV without diagnostic or medical claims.',
    technologies: ['Python', 'NumPy', 'Pandas', 'Three.js', 'Statistical EDA'],
    workflowSteps: [
      '3D Heart Inspection',
      'Anatomical Selection',
      '3D Data Field',
      'Pearson Correlation Matrix',
      'Exploratory Findings',
    ],
    simulationNotice:
      'Interactive 3D Scientific Research Lab · Educational EDA only (303 records + optional CSV upload, no medical claims)',
    has3D: true,
    preferLiveDemoAsPrimary: true,
  },
];
