export type ProductCategory =
  | 'Compute & Edge'
  | 'Audio Hardware'
  | 'Workstation'
  | 'Optics & Sensors'
  | 'Accessories';

export type CustomerSegment = 'Enterprise' | 'Returning' | 'New';
export type RegionName = 'Bengaluru' | 'Mumbai' | 'Delhi NCR' | 'Hyderabad' | 'Pune';

export interface EcomCustomer {
  customerId: number;
  name: string;
  segment: CustomerSegment;
  region: RegionName;
  signupMonth: string;
}

export interface EcomProduct {
  productId: number;
  sku: string;
  name: string;
  category: ProductCategory;
  unitPrice: number;
  marginPct: number;
}

export interface EcomOrder {
  orderId: number;
  customerId: number;
  orderDate: string; // YYYY-MM-DD
  yearMonth: string; // YYYY-MM
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  year: 2024 | 2025;
  region: RegionName;
  segment: CustomerSegment;
  totalAmount: number;
  itemCount: number;
}

export interface EcomOrderItem {
  orderId: number;
  productId: number;
  category: ProductCategory;
  quantity: number;
  lineTotal: number;
}

export interface EcommerceRelationalDataset {
  customers: EcomCustomer[];
  products: EcomProduct[];
  orders: EcomOrder[];
  orderItems: EcomOrderItem[];
}

// Deterministic PRNG so 500 customers / 30 products / 3,000 orders / 7,400+ items are reproducible
function createRng(seed = 202501) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let cachedDataset: EcommerceRelationalDataset | null = null;

export function getEcommerceDataset(): EcommerceRelationalDataset {
  if (cachedDataset) return cachedDataset;

  const rand = createRng(42024);

  const regions: RegionName[] = [
    'Bengaluru',
    'Mumbai',
    'Delhi NCR',
    'Hyderabad',
    'Pune',
  ];
  const segments: CustomerSegment[] = ['Enterprise', 'Returning', 'New'];

  const firstNames = [
    'Aarav', 'Diya', 'Kabir', 'Ananya', 'Rohan', 'Meera', 'Vikram', 'Neha', 'Siddharth', 'Isha',
    'Arjun', 'Kavya', 'Aditya', 'Priya', 'Nikhil', 'Rhea', 'Dev', 'Tara', 'Karan', 'Shreya',
  ];
  const lastNames = [
    'Sharma', 'Patel', 'Nair', 'Rao', 'Iyer', 'Deshmukh', 'Verma', 'Kulkarni', 'Menon', 'Gupta',
    'Joshi', 'Kapoor', 'Bhat', 'Reddy', 'Malhotra', 'Chopra', 'Sen', 'Das', 'Pillai', 'Krishnan',
  ];

  // 1. 500 Customers
  const customers: EcomCustomer[] = [];
  for (let i = 1; i <= 500; i++) {
    const r = rand();
    const segment: CustomerSegment =
      r < 0.22 ? 'Enterprise' : r < 0.68 ? 'Returning' : 'New';
    const reg = regions[Math.floor(rand() * regions.length)];
    const yr = rand() < 0.65 ? 2024 : 2025;
    const mo = String(1 + Math.floor(rand() * 12)).padStart(2, '0');
    customers.push({
      customerId: i,
      name: `${firstNames[i % firstNames.length]} ${lastNames[(i * 7) % lastNames.length]}`,
      segment,
      region: reg,
      signupMonth: `${yr}-${mo}`,
    });
  }

  // 2. 30 Products across 5 categories
  const productSpecs: Array<{
    name: string;
    category: ProductCategory;
    price: number;
    margin: number;
  }> = [
    { name: 'EdgeTensor Pi Node Kit', category: 'Compute & Edge', price: 240, margin: 36 },
    { name: 'Neural Inference Carrier', category: 'Compute & Edge', price: 420, margin: 38 },
    { name: 'Anodized Rack Chassis 2U', category: 'Compute & Edge', price: 310, margin: 33 },
    { name: 'ARM64 Cluster Backplane', category: 'Compute & Edge', price: 540, margin: 35 },
    { name: 'NVMe Edge Storage Bridge', category: 'Compute & Edge', price: 165, margin: 41 },
    { name: 'Dual-NIC Gateway Module', category: 'Compute & Edge', price: 195, margin: 39 },
    { name: 'Monolith Reference Monitor', category: 'Audio Hardware', price: 480, margin: 42 },
    { name: 'Discrete Studio DAC Amp', category: 'Audio Hardware', price: 360, margin: 45 },
    { name: 'Condenser Field Mic M1', category: 'Audio Hardware', price: 220, margin: 47 },
    { name: 'Balanced Preamp Interface', category: 'Audio Hardware', price: 290, margin: 43 },
    { name: 'Planar Closed Headphones', category: 'Audio Hardware', price: 340, margin: 40 },
    { name: 'Acoustic Isolation Pads', category: 'Audio Hardware', price: 65, margin: 56 },
    { name: 'Machined Aluminum Dock', category: 'Workstation', price: 185, margin: 44 },
    { name: 'Precision Armature Stand', category: 'Workstation', price: 210, margin: 42 },
    { name: 'Tactile Rotary Encoder', category: 'Workstation', price: 125, margin: 51 },
    { name: 'Mechanical Split Keyboard', category: 'Workstation', price: 275, margin: 43 },
    { name: 'Matte Desk Control Rail', category: 'Workstation', price: 145, margin: 48 },
    { name: 'Task Illumination Bar', category: 'Workstation', price: 115, margin: 49 },
    { name: 'Stereo Depth Camera Bar', category: 'Optics & Sensors', price: 295, margin: 39 },
    { name: 'Solid-State 2D LiDAR Unit', category: 'Optics & Sensors', price: 520, margin: 34 },
    { name: 'Low-Light Global Shutter', category: 'Optics & Sensors', price: 260, margin: 40 },
    { name: 'IMU 9-DOF Telemetry Pod', category: 'Optics & Sensors', price: 95, margin: 52 },
    { name: 'IR Cut Calibration Lens', category: 'Optics & Sensors', price: 130, margin: 48 },
    { name: 'Thermal Array Sensor', category: 'Optics & Sensors', price: 390, margin: 37 },
    { name: 'Braided Telemetry Cable', category: 'Accessories', price: 34, margin: 60 },
    { name: 'CNC Keycap Set (Monochrome)', category: 'Accessories', price: 58, margin: 55 },
    { name: 'Magnetic Power Bus 140W', category: 'Accessories', price: 89, margin: 50 },
    { name: 'ESD Field Tool Kit', category: 'Accessories', price: 72, margin: 53 },
    { name: 'Carbon Tripod Quick-Mount', category: 'Accessories', price: 64, margin: 54 },
    { name: 'Shielded USB4 Patch 2m', category: 'Accessories', price: 42, margin: 58 },
  ];

  const products: EcomProduct[] = productSpecs.map((p, i) => ({
    productId: i + 1,
    sku: `SKU-${String(101 + i)}`,
    name: p.name,
    category: p.category,
    unitPrice: p.price,
    marginPct: p.margin,
  }));

  // 3. 3,000 Orders and 7,000+ Order Items across 2024–2025
  const orders: EcomOrder[] = [];
  const orderItems: EcomOrderItem[] = [];

  for (let o = 1; o <= 3000; o++) {
    const cust = customers[Math.floor(rand() * customers.length)];
    // Seasonal bias towards Q4 and 2025 growth
    const year: 2024 | 2025 = rand() < 0.46 ? 2024 : 2025;
    const mSeed = rand();
    const monthNum =
      mSeed < 0.14
        ? 11
        : mSeed < 0.27
        ? 12
        : 1 + Math.floor(rand() * 10);
    const dayNum = 1 + Math.floor(rand() * 28);
    const mm = String(monthNum).padStart(2, '0');
    const dd = String(dayNum).padStart(2, '0');
    const quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' =
      monthNum <= 3 ? 'Q1' : monthNum <= 6 ? 'Q2' : monthNum <= 9 ? 'Q3' : 'Q4';

    // 2 to 4 items per order -> averages ~2.47 items/order -> ~7,410 order items across 3,000 orders
    const rItems = rand();
    const lineCount = rItems < 0.62 ? 2 : rItems < 0.91 ? 3 : 4;

    let orderTotal = 0;
    let totalUnits = 0;
    const usedProds = new Set<number>();

    for (let li = 0; li < lineCount; li++) {
      // Skew popularity slightly towards top SKUs
      const pIdx =
        rand() < 0.45
          ? Math.floor(rand() * 12)
          : Math.floor(rand() * products.length);
      const prod = products[pIdx];
      if (usedProds.has(prod.productId) && li > 0) continue;
      usedProds.add(prod.productId);

      const qty = cust.segment === 'Enterprise' && rand() < 0.45 ? 2 : 1;
      const lineTotal = prod.unitPrice * qty;
      orderTotal += lineTotal;
      totalUnits += qty;

      orderItems.push({
        orderId: o,
        productId: prod.productId,
        category: prod.category,
        quantity: qty,
        lineTotal,
      });
    }

    orders.push({
      orderId: o,
      customerId: cust.customerId,
      orderDate: `${year}-${mm}-${dd}`,
      yearMonth: `${year}-${mm}`,
      quarter,
      year,
      region: cust.region,
      segment: cust.segment,
      totalAmount: orderTotal,
      itemCount: totalUnits,
    });
  }

  cachedDataset = { customers, products, orders, orderItems };
  return cachedDataset;
}

const VALID_CATEGORIES: ProductCategory[] = [
  'Compute & Edge',
  'Audio Hardware',
  'Workstation',
  'Optics & Sensors',
  'Accessories',
];

function matchCategory(raw: string): ProductCategory {
  const s = raw.toLowerCase();
  if (s.includes('audio') || s.includes('headphone') || s.includes('speaker')) return 'Audio Hardware';
  if (s.includes('work') || s.includes('desk') || s.includes('keyboard')) return 'Workstation';
  if (s.includes('optic') || s.includes('sensor') || s.includes('cam') || s.includes('lidar')) return 'Optics & Sensors';
  if (s.includes('acc') || s.includes('cable') || s.includes('apparel')) return 'Accessories';
  if (s.includes('comp') || s.includes('edge') || s.includes('elec')) return 'Compute & Edge';
  return VALID_CATEGORIES[Math.abs(s.length) % VALID_CATEGORIES.length];
}

export function buildEcommerceDatasetFromRows(
  rows: Record<string, string>[]
): EcommerceRelationalDataset {
  const pick = (r: Record<string, string>, keys: string[], fallback = '') => {
    for (const k of keys) {
      const m = Object.keys(r).find((rk) => rk.toLowerCase().trim() === k);
      if (m && r[m]?.trim()) return r[m].trim();
    }
    return fallback;
  };

  const customerMap = new Map<string, EcomCustomer>();
  const productMap = new Map<string, EcomProduct>();
  const orders: EcomOrder[] = [];
  const orderItems: EcomOrderItem[] = [];

  rows.forEach((r, idx) => {
    const custName = pick(r, ['customer', 'customer_name', 'customer_id', 'buyer'], `Customer ${(idx % 45) + 1}`);
    const regionRaw = pick(r, ['region', 'city', 'location'], 'Bengaluru') as RegionName;
    const region: RegionName = (['Bengaluru', 'Mumbai', 'Delhi NCR', 'Hyderabad', 'Pune'] as RegionName[]).includes(regionRaw)
      ? regionRaw
      : 'Bengaluru';
    const segRaw = pick(r, ['segment', 'tier', 'customer_segment'], 'Returning');
    const segment: CustomerSegment = /ent/i.test(segRaw)
      ? 'Enterprise'
      : /new/i.test(segRaw)
      ? 'New'
      : 'Returning';

    if (!customerMap.has(custName)) {
      customerMap.set(custName, {
        customerId: customerMap.size + 1,
        name: custName,
        segment,
        region,
        signupMonth: '2024-03',
      });
    }
    const cust = customerMap.get(custName)!;

    const prodName = pick(r, ['product', 'product_name', 'sku', 'item'], `SKU Item ${(idx % 12) + 1}`);
    const cat = matchCategory(pick(r, ['category', 'product_category', 'dept'], 'Compute & Edge'));
    const qty = Math.max(1, Math.round(Number(pick(r, ['quantity', 'qty', 'units'], '1').replace(/[^0-9.-]/g, '')) || 1));
    const amountRaw = Number(pick(r, ['amount', 'total', 'line_total', 'revenue', 'price'], '180').replace(/[^0-9.-]/g, ''));
    const lineTotal = Number.isFinite(amountRaw) && amountRaw > 0 ? amountRaw : 180;
    const unitPrice = Math.max(1, Math.round(lineTotal / qty));

    if (!productMap.has(prodName)) {
      productMap.set(prodName, {
        productId: productMap.size + 1,
        sku: `CSV-${String(101 + productMap.size)}`,
        name: prodName,
        category: cat,
        unitPrice,
        marginPct: 40,
      });
    }
    const prod = productMap.get(prodName)!;

    const rawDate = pick(r, ['order_date', 'date', 'timestamp'], '2025-01-15');
    const ymMatch = rawDate.match(/(202[45])-(\d{2})/);
    const year: 2024 | 2025 = ymMatch?.[1] === '2024' ? 2024 : 2025;
    const mm = ymMatch?.[2] ?? String(1 + (idx % 12)).padStart(2, '0');
    const monthNum = Math.min(12, Math.max(1, Number(mm) || 1));
    const quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' =
      monthNum <= 3 ? 'Q1' : monthNum <= 6 ? 'Q2' : monthNum <= 9 ? 'Q3' : 'Q4';

    const orderId = idx + 1;
    orderItems.push({
      orderId,
      productId: prod.productId,
      category: prod.category,
      quantity: qty,
      lineTotal,
    });
    orders.push({
      orderId,
      customerId: cust.customerId,
      orderDate: `${year}-${String(monthNum).padStart(2, '0')}-${String(1 + (idx % 28)).padStart(2, '0')}`,
      yearMonth: `${year}-${String(monthNum).padStart(2, '0')}`,
      quarter,
      year,
      region,
      segment,
      totalAmount: lineTotal,
      itemCount: qty,
    });
  });

  if (!orders.length) {
    throw new Error('No readable order rows found in uploaded CSV.');
  }

  return {
    customers: Array.from(customerMap.values()),
    products: Array.from(productMap.values()),
    orders,
    orderItems,
  };
}
