# Real-Time Interactive 3D Rebuild for Portfolio Projects 03–06

This plan rebuilds the interactive demonstrations for **Fraud Detection**, **SkyConnect**, **E-Commerce Analytics**, and **Heart Disease Analysis** into dynamic, code-driven monochrome 3D environments rendered directly in the browser, replacing all static AI-generated project thumbnails for those four case studies inside the existing editorial portfolio.

## User Review & Critical Decisions

> [!IMPORTANT]
> The following architectural and UX choices incorporate your Phase 1 answers and govern how the four rebuilt demonstrations integrate with your existing black-and-white portfolio.

- **Confirmed — Live 3D Viewports Replace Thumbnails (Projects 03–06)**: Both the main Selected Works showcase and the full-screen Project Detail view will render live interactive 3D scenes directly for Projects 03–06 instead of static `.jpg` thumbnails, while preserving SkyFarm and Mungo untouched.
- **Confirmed — Tabbed Dual-Mode 3D Stage for E-Commerce Analytics**: One unified interactive 3D viewport will provide an instant mode switcher between **3D Warehouse Order Fulfillment** and **3D Customer & Product Network** so neither view loses screen scale.
- **Confirmed — Pre-Loaded Datasets Plus Optional CSV Upload**: Heart Disease Analysis and E-Commerce Analytics (in addition to Fraud Detection's CSV/Excel upload) will ship with structured pre-loaded datasets and allow optional CSV uploads that dynamically recompute live statistics and 3D encodings, while clearly distinguishing client-side simulations from external Django/MySQL/ML backends.

---

## 1. Overview & Core Concept

- **What It Delivers**: Upgrades Projects 03–06 from static visuals and minimal geometry into spatial, state-driven 3D worlds where visitors inspect financial transfers across bank buildings, watch 3D office employees collaborate and exchange messages, follow e-commerce orders from warehouse shelf picking to delivery trucks, and orbit a sculpted anatomical heart surrounded by interactive clinical data clouds.
- **Target Audience**: Technical recruiters, hiring managers, and engineering teams evaluating AI/ML engineering depth, full-stack systems thinking, SQL data modeling, and interactive scientific communication.
- **Core Principle**: Visitors **experience** living systems rather than looking at decorative shapes or pictures—every 3D entity responds to selection, simulation triggers, dataset filters, and camera focus transitions.

---

## 2. User Experience & Visual Design

### Visual Identity & Portfolio Preservation
- **Palette & Aesthetic**: Strict black-and-white cinematic editorial palette matching the existing portfolio (`#050505` obsidian canvas, `#09090A` / `#111113` charcoal surfaces, `#F5F5F3` crisp ink, muted zinc hairlines, zero neon colors, zero decorative pulsing dots, zero static metadata pills).
- **Typography**: Preserves existing `Cormorant Garamond` display headings, `Plus Jakarta Sans` UI copy, and `JetBrains Mono` (`tabular-nums`) for telemetry, SQL statements, timestamps, and metrics.
- **Viewport Framing & Controls**: Unobstructed 3D canvases framed inside hairline borders with smooth camera orbit/zoom, semantic 2D DOM HUD overlays positioned cleanly along viewport margins or paired side/bottom panels, and smooth exponential camera focus transitions on selection.

### Project-by-Project Experience Flows

#### 03 — Fraud Detection (3D Banking & Financial Transaction Network)
1. **3D Scene**: Renders 4 distinct monochrome bank buildings arranged around a central **Fraud Monitoring Core** tower, with radial customer account nodes anchored to their home institutions and elevated transfer corridors linking banks and accounts.
2. **Live Transfer & Fraud Events**: Transactions animate continuously as bright monochrome value packets moving along multi-hop paths (e.g., `Bank A → Customer 101 → Bank B → Customer 205`). Visitors click **Start / Pause / Reset**, **Generate Transactions**, or trigger named suspicious scenarios (**₹95,000 Spike vs ₹2,000 Baseline**, **Rapid Velocity Burst**, **Repeated Structuring**, **Cross-Bank Layering**).
3. **Inspection & Honesty**: Clicking any 3D bank building, customer node, or animated transfer follows the transaction in 3D and opens the **Fraud Investigation Panel** showing transparent rule triggers and simulated review/block actions. Uploading a custom `.csv` or `.xlsx` file updates the network live without inventing fraud predictions when ground-truth labels are absent.

#### 04 — SkyConnect (3D Multi-Floor Office & Team Communication)
1. **3D Architecture**: Constructs a two-level corporate office featuring reception desk, open workstation floor with desks and monitors, 4 department bays (`AI & ML`, `Platform`, `Product`, `Operations`), glass-walled conference room, manager cabins, elevator core, and walkways.
2. **Animated 3D Employees**: Sculpted monochrome 3D characters walk corridors, sit typing at illuminated monitors, converse in pairs, and gather around the conference table.
3. **Interactive Office & Messaging**: Clicking any 3D employee or department focuses the camera, opens their profile or conference roster, and highlights live animated 3D message arcs across the office whenever a demonstration message or meeting notification is sent (persisted in browser `localStorage`, clearly marked as a fictional simulation separate from the live Django backend).

#### 05 — E-Commerce Analytics (3D Warehouse Twin, Customer Network & SQL Explorer)
1. **Mode A — 3D Warehouse Fulfillment Workflow**: Multi-bay industrial storage racks stocked with distinct 3D category items (electronics monitors, apparel parcels, audio speakers, optical lenses, accessory crates), animated warehouse workers picking items, conveyor/packing station, dispatch staging bay, and a departing delivery truck. Launching an order animates the full 7-stage lifecycle (`Order Placed → Located → Worker Picked → Packed → Dispatched → Delivered`).
2. **Mode B — 3D Customer & SKU Network**: Interactive spatial graph linking segmented customer hubs, order clusters, and the 30 product SKUs; selecting a customer illuminates their exact order trail, purchased products, frequency, and revenue contribution.
3. **Analytics & SQL Explorer**: Powered by the 500-customer, 30-product, 3,000-order, 7,000+ item dataset (2024–2025) plus optional CSV upload. Features dynamic date/category/segment filters, monthly revenue charts, top-product rankings, and a **SQL Explorer** pairing executable SQL queries with plain-English explanations and live computed results.

#### 06 — Heart Disease Analysis (3D Anatomical Heart & Scientific Data Field)
1. **3D Anatomical Heart**: Procedurally sculpted multi-part monochrome heart (left/right ventricles, atria, ascending aortic arch with arterial branches, vena cava, pulmonary trunk, and coronary vessels) with subtle rhythmic contraction, smooth orbit/zoom, clickable anatomical regions, and projected 3D DOM scientific labels.
2. **Surrounding 3D Scientific Visualization**: Orbiting 3D feature nodes (`Age`, `Cholesterol`, `Resting BP`, `Max Heart Rate`, `Chest Pain`, `ST Depression`), spatial distribution columns/point clusters driven by the dataset, and weighted 3D correlation filaments connecting correlated features.
3. **Exploratory Data Analysis & CSV Upload**: Pre-loaded 303-record clinical dataset plus optional CSV upload. Clicking any feature on the 3D heart, 3D data field, or control bar smoothly focuses the visualization and updates histograms, quartile summaries, bivariate scatter plots, and an interactive 9×9 Pearson correlation heatmap—explicitly framed as educational data exploration with zero medical conclusions or fabricated accuracy claims.

---

## 3. Key Decisions & Trade-Offs

- **Procedural Composite Three.js Engine over External `.glb` Files or R3F Version Drift**
  - *Chosen Approach*: Build all 3D architectures, vehicles, animated characters, warehouse items, and anatomical structures procedurally in Three.js using multi-part `THREE.Group` hierarchies, `InstancedMesh`, studio `RoomEnvironment` reflections, and projected 3D-to-2D semantic DOM labels, while lazy-loading every demo scene via `React.lazy` and `Suspense`.
  - *Why*: Eliminates React 19 peer-dependency mismatches and guarantees zero 404 asset failures, while sharing our software-WebGL (`SwiftShader`/`llvmpipe`) fence-paced rendering pipeline, strict resource disposal, and mobile-optimized geometry budgets.
  - *Alternatives Considered*: Installing external React Three Fiber wrappers or downloading `.glb` assets—rejected due to external asset fragility and duplicated render-loop management.

- **Client-Side State & Dataset Engines with Honest Backend Labeling**
  - *Chosen Approach*: Run deterministic rule-based simulations, `localStorage` chat history, SQL-equivalent aggregation queries, Pearson correlation calculators, and client-side CSV/XLSX parsing directly in the browser, paired with explicit scope notices distinguishing local simulation from Django, MySQL, or trained ML servers.
  - *Why*: Every interactive control, upload, filter, and simulation works instantaneously in a static browser environment without fabricated outputs.
  - *Alternatives Considered*: Mocking fake API latency or fabricating fraud/diagnosis scores on unlabeled data—explicitly avoided to maintain engineering credibility.

---

## 4. Technical Architecture & Data Strategy

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Portfolio Shell (Top Bar · Hero 3D · Mungo · SkyFarm · Practice · Contact)│
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ Inline Viewport & Full-Screen Detail View
                                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ Lazy-Loaded Project Demo Orchestrator (React.lazy + Suspense)             │
└───────┬───────────────────┬─────────────────────┬─────────────────────────┘
        │                   │                     │
        ▼                   ▼                     ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────────┐   ┌───────────┐
│ 03 Fraud Lab  │   │ 04 SkyConnect │   │ 05 E-Commerce Twin│   │ 06 Heart  │
├───────────────┤   ├───────────────┤   ├───────────────────┤   ├───────────┤
│• 3D Banks &   │   │• Multi-Floor  │   │• Tab 1: 3D Ware-  │   │• 3D Heart │
│  Vault Core   │   │  3D Office    │   │  house & Delivery │   │  Anatomy  │
│• Multi-Hop    │   │• Animated 3D  │   │• Tab 2: 3D Custom-│   │• 3D Data  │
│  Packet Flow  │   │  Employees    │   │  er/Order Graph   │   │  Aura &   │
│• Rule-Based   │   │• Live Message │   │• 500/30/3000/7k+  │   │  Labels   │
│  Fraud Engine │   │  Arcs + Local │   │  Engine + SQL     │   │• 303-Row  │
│• CSV/XLSX     │   │  Chat Storage │   │  Explorer + CSV   │   │  EDA + CSV│
└───────────────┘   └───────────────┘   └───────────────────┘   └───────────┘
        │                   │                     │                   │
        └───────────────────┴─────────────────────┴───────────────────┘
                                    │
                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│ Shared 3D Runtime Utilities                                               │
│ • Studio RoomEnvironment IBL · Fence-Synced Software WebGL Pacing         │
│ • Pre-Allocated Math Vectors · InstancedMesh · Raycast Layering & Cleanup │
└───────────────────────────────────────────────────────────────────────────┘
```

### Data Model & Interactive State Mapping
- **Case Study Media Routing**: Case studies for Projects 03–06 bypass `.jpg` thumbnails and mount their lazy-loaded interactive 3D workspace directly inside both the case-study showcase card and the full-screen Project Detail view, with mobile-friendly compact heights and controls.
- **Fraud Network State**: Maintains banks, account registries, active in-flight transfer hops (`source -> origin bank -> clearing/target bank -> destination`), simulation play/pause/speed flags, active rule-trigger explanations (`flagged`, `under_review`, `blocked`, `cleared`), and uploaded CSV/XLSX schema state (separating labeled datasets from unlabeled empirical inspection).
- **SkyConnect Office State**: Tracks employee coordinates/routines (walking, desk typing, paired conversation, conference attendance), active department filter, selected employee profile, conference room participant roster, active 3D signal arcs queued by outgoing messages/meeting alerts, and `localStorage` thread persistence.
- **E-Commerce Digital Twin State**: Holds relational entities (`customers`, `products`, `orders`, `order_items`), active 3D mode tab (`warehouse` vs `network`), step-by-step animated order simulation queue (`orderPlaced` through `delivered`), selected customer highlight graph, date/category/segment filters, CSV override ingestion, and active SQL Explorer query results.
- **Heart Disease Research State**: Holds parsed dataset records (default 303-row sample or uploaded CSV rows), active cohort filters (sex, chest-pain type, age range), active selected feature/anatomical region driving camera focus & 3D data-field emphasis, computed feature histogram bins, bivariate scatter series, and live $9\times 9$ Pearson correlation coefficients.
