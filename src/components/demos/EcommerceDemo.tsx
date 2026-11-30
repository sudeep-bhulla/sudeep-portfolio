import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  Database,
  Network,
  Package,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Upload,
  Warehouse,
} from 'lucide-react';
import {
  buildEcommerceDatasetFromRows,
  CustomerSegment,
  EcommerceRelationalDataset,
  getEcommerceDataset,
  ProductCategory,
} from '@/src/lib/ecommerceDataset';
import { parseUploadedSpreadsheet } from '@/src/lib/spreadsheetParser';
import {
  Ecommerce3DViewMode,
  EcommerceStudio3D,
  FULFILLMENT_STAGES,
  NetworkCustomerSample,
} from '@/src/components/three/EcommerceStudio3D';

type DatePeriod =
  | 'all'
  | '2024'
  | '2025'
  | '2024-H1'
  | '2024-H2'
  | '2025-H1'
  | '2025-H2';

type SqlTabKey =
  | 'revenue_summary'
  | 'top_products'
  | 'customer_segmentation'
  | 'monthly_sales';

const SQL_QUERIES: Record<
  SqlTabKey,
  { title: string; explanation: string; sql: string }
> = {
  revenue_summary: {
    title: 'Revenue by Category',
    explanation:
      'Joins order_items with products and orders to aggregate gross revenue, units sold, and distinct order count across every SKU category.',
    sql: `SELECT p.category,
       COUNT(DISTINCT oi.order_id) AS orders_count,
       SUM(oi.quantity) AS units_sold,
       ROUND(SUM(oi.line_total), 2) AS gross_revenue
FROM order_items oi
JOIN products p ON oi.product_id = p.product_id
JOIN orders o ON oi.order_id = o.order_id
WHERE o.order_date BETWEEN :start_date AND :end_date
GROUP BY p.category
ORDER BY gross_revenue DESC;`,
  },
  top_products: {
    title: 'Best-Selling SKUs',
    explanation:
      'Ranks products by total revenue and unit volume inside the active date and segment slice.',
    sql: `SELECT p.sku,
       p.product_name,
       p.category,
       SUM(oi.quantity) AS units_sold,
       ROUND(SUM(oi.line_total), 2) AS revenue
FROM order_items oi
JOIN products p ON oi.product_id = p.product_id
JOIN orders o ON oi.order_id = o.order_id
GROUP BY p.product_id, p.sku, p.product_name, p.category
ORDER BY revenue DESC
LIMIT 8;`,
  },
  customer_segmentation: {
    title: 'Customer Segmentation & Frequency',
    explanation:
      'Computes customer count, order volume, purchase frequency, and revenue contribution grouped by segment tier.',
    sql: `SELECT c.segment,
       COUNT(DISTINCT c.customer_id) AS customers,
       COUNT(o.order_id) AS total_orders,
       ROUND(AVG(o.total_amount), 2) AS avg_order_value,
       ROUND(SUM(o.total_amount), 2) AS segment_revenue
FROM customers c
JOIN orders o ON c.customer_id = o.customer_id
GROUP BY c.segment
ORDER BY segment_revenue DESC;`,
  },
  monthly_sales: {
    title: 'Monthly Order & Revenue Series',
    explanation:
      'Summarizes monthly commerce cadence across the 2024–2025 horizon to expose seasonal peaks.',
    sql: `SELECT DATE_FORMAT(o.order_date, '%Y-%m') AS year_month,
       COUNT(o.order_id) AS orders_count,
       ROUND(SUM(o.total_amount), 2) AS monthly_revenue
FROM orders o
GROUP BY year_month
ORDER BY year_month ASC;`,
  },
};

export function EcommerceDemo({ compact = false }: { compact?: boolean }) {
  const defaultDataset = useMemo(() => getEcommerceDataset(), []);
  const [customDataset, setCustomDataset] = useState<EcommerceRelationalDataset | null>(null);
  const [uploadLabel, setUploadLabel] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  const dataset = customDataset ?? defaultDataset;

  const [viewMode, setViewMode] = useState<Ecommerce3DViewMode>('warehouse');
  const [datePeriod, setDatePeriod] = useState<DatePeriod>('all');
  const [category, setCategory] = useState<ProductCategory | 'All'>('All');
  const [segment, setSegment] = useState<CustomerSegment | 'All'>('All');
  const [selectedProductId, setSelectedProductId] = useState<number | 'All'>('All');

  // Interactive 3D Order Workflow Simulation State
  const [autoFlow, setAutoFlow] = useState(true);
  const [stageIdx, setStageIdx] = useState(2);
  const [simOrderCat, setSimOrderCat] = useState<ProductCategory>('Compute & Edge');
  const [simOrderSeq, setSimOrderSeq] = useState(3001);

  // Interactive 3D Customer Network Selection
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(1);
  const [sqlTab, setSqlTab] = useState<SqlTabKey>('revenue_summary');

  useEffect(() => {
    if (!autoFlow || viewMode !== 'warehouse') return;
    const t = window.setInterval(() => {
      setStageIdx((prev) => {
        if (prev >= FULFILLMENT_STAGES.length - 1) {
          const cats: ProductCategory[] = [
            'Compute & Edge',
            'Audio Hardware',
            'Workstation',
            'Optics & Sensors',
            'Accessories',
          ];
          setSimOrderSeq((s) => s + 1);
          setSimOrderCat((c) => cats[(cats.indexOf(c) + 1) % cats.length]);
          return 0;
        }
        return prev + 1;
      });
    }, 1650);
    return () => window.clearInterval(t);
  }, [autoFlow, viewMode]);

  const handleTriggerNewOrder = (catOverride?: ProductCategory) => {
    setViewMode('warehouse');
    setSimOrderSeq((s) => s + 1);
    if (catOverride) {
      setSimOrderCat(catOverride);
    } else if (category !== 'All') {
      setSimOrderCat(category);
    }
    setStageIdx(0);
    setAutoFlow(true);
  };

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr(null);
    try {
      const parsed = await parseUploadedSpreadsheet(file);
      const nextDs = buildEcommerceDatasetFromRows(parsed.rows);
      setCustomDataset(nextDs);
      setUploadLabel(file.name);
      setSelectedCustomerId(nextDs.customers[0]?.customerId ?? null);
      setCategory('All');
      setSelectedProductId('All');
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Unable to parse commerce CSV.');
    }
    e.target.value = '';
  };

  // Filtered Orders & Items
  const filtered = useMemo(() => {
    const orders = dataset.orders.filter((o) => {
      if (segment !== 'All' && o.segment !== segment) return false;
      if (datePeriod === '2024' && o.year !== 2024) return false;
      if (datePeriod === '2025' && o.year !== 2025) return false;
      if (datePeriod === '2024-H1' && !(o.year === 2024 && (o.quarter === 'Q1' || o.quarter === 'Q2')))
        return false;
      if (datePeriod === '2024-H2' && !(o.year === 2024 && (o.quarter === 'Q3' || o.quarter === 'Q4')))
        return false;
      if (datePeriod === '2025-H1' && !(o.year === 2025 && (o.quarter === 'Q1' || o.quarter === 'Q2')))
        return false;
      if (datePeriod === '2025-H2' && !(o.year === 2025 && (o.quarter === 'Q3' || o.quarter === 'Q4')))
        return false;
      return true;
    });

    const validOrderIds = new Set(orders.map((o) => o.orderId));
    const items = dataset.orderItems.filter((oi) => {
      if (!validOrderIds.has(oi.orderId)) return false;
      if (category !== 'All' && oi.category !== category) return false;
      if (selectedProductId !== 'All' && oi.productId !== selectedProductId) return false;
      return true;
    });

    const matchingOrderIds = new Set(items.map((i) => i.orderId));
    const matchedOrders = orders.filter((o) => matchingOrderIds.has(o.orderId));
    const matchedCustIds = new Set(matchedOrders.map((o) => o.customerId));

    return { matchedOrders, items, matchedCustIds };
  }, [dataset, datePeriod, category, segment, selectedProductId]);

  const kpis = useMemo(() => {
    const rev = filtered.items.reduce((s, i) => s + i.lineTotal, 0);
    const units = filtered.items.reduce((s, i) => s + i.quantity, 0);
    const ordCount = filtered.matchedOrders.length;
    const custCount = filtered.matchedCustIds.size;
    return {
      rev,
      units,
      ordCount,
      custCount,
      aov: ordCount > 0 ? Math.round(rev / ordCount) : 0,
    };
  }, [filtered]);

  // Customer Samples for 3D Relational Network
  const customerSamples: NetworkCustomerSample[] = useMemo(() => {
    const orderByCust = new Map<number, typeof filtered.matchedOrders>();
    filtered.matchedOrders.forEach((o) => {
      const list = orderByCust.get(o.customerId) ?? [];
      list.push(o);
      orderByCust.set(o.customerId, list);
    });

    const itemsByOrder = new Map<number, number[]>();
    filtered.items.forEach((it) => {
      const arr = itemsByOrder.get(it.orderId) ?? [];
      arr.push(it.productId);
      itemsByOrder.set(it.orderId, arr);
    });

    const enriched: NetworkCustomerSample[] = [];
    dataset.customers.forEach((c) => {
      const ords = orderByCust.get(c.customerId);
      if (!ords || ords.length === 0) return;
      const pSet = new Set<number>();
      let rev = 0;
      ords.forEach((o) => {
        rev += o.totalAmount;
        (itemsByOrder.get(o.orderId) ?? []).forEach((pid) => pSet.add(pid));
      });
      enriched.push({
        customer: c,
        orders: ords,
        productIds: Array.from(pSet),
        totalRevenue: rev,
      });
    });

    return enriched.sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 18);
  }, [dataset.customers, filtered]);

  const activeNetworkCustomer =
    customerSamples.find((s) => s.customer.customerId === selectedCustomerId) ??
    customerSamples[0] ??
    null;

  // Aggregations for Charts & SQL Explorer
  const monthlySeries = useMemo(() => {
    const map = new Map<string, { month: string; orders: number; revenue: number }>();
    const ordItemsMap = new Map<number, number>();
    filtered.items.forEach((i) => {
      ordItemsMap.set(i.orderId, (ordItemsMap.get(i.orderId) ?? 0) + i.lineTotal);
    });
    filtered.matchedOrders.forEach((o) => {
      const entry = map.get(o.yearMonth) ?? { month: o.yearMonth, orders: 0, revenue: 0 };
      entry.orders += 1;
      entry.revenue += ordItemsMap.get(o.orderId) ?? 0;
      map.set(o.yearMonth, entry);
    });
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filtered]);

  const maxMonthlyRev = Math.max(1, ...monthlySeries.map((m) => m.revenue));

  const sqlResult = useMemo(() => {
    if (sqlTab === 'revenue_summary') {
      const map = new Map<
        ProductCategory,
        { orders: Set<number>; units: number; revenue: number }
      >();
      filtered.items.forEach((i) => {
        const cur = map.get(i.category) ?? {
          orders: new Set<number>(),
          units: 0,
          revenue: 0,
        };
        cur.orders.add(i.orderId);
        cur.units += i.quantity;
        cur.revenue += i.lineTotal;
        map.set(i.category, cur);
      });
      return {
        headers: ['category', 'orders_count', 'units_sold', 'gross_revenue'],
        rows: Array.from(map.entries())
          .sort((a, b) => b[1].revenue - a[1].revenue)
          .map(([cat, v]) => [
            cat,
            String(v.orders.size),
            String(v.units),
            `$${Math.round(v.revenue).toLocaleString('en-US')}`,
          ]),
      };
    }
    if (sqlTab === 'top_products') {
      const pMap = new Map<number, { units: number; rev: number }>();
      filtered.items.forEach((i) => {
        const cur = pMap.get(i.productId) ?? { units: 0, rev: 0 };
        cur.units += i.quantity;
        cur.rev += i.lineTotal;
        pMap.set(i.productId, cur);
      });
      return {
        headers: ['sku', 'product_name', 'category', 'units_sold', 'revenue'],
        rows: Array.from(pMap.entries())
          .sort((a, b) => b[1].rev - a[1].rev)
          .slice(0, 8)
          .map(([pid, v]) => {
            const p = dataset.products.find((x) => x.productId === pid);
            return [
              p?.sku ?? `SKU-${pid}`,
              p?.name ?? 'Product',
              p?.category ?? '-',
              String(v.units),
              `$${Math.round(v.rev).toLocaleString('en-US')}`,
            ];
          }),
      };
    }
    if (sqlTab === 'customer_segmentation') {
      const segMap = new Map<
        CustomerSegment,
        { custs: Set<number>; orders: number; rev: number }
      >();
      const ordRev = new Map<number, number>();
      filtered.items.forEach((i) => {
        ordRev.set(i.orderId, (ordRev.get(i.orderId) ?? 0) + i.lineTotal);
      });
      filtered.matchedOrders.forEach((o) => {
        const cur = segMap.get(o.segment) ?? {
          custs: new Set<number>(),
          orders: 0,
          rev: 0,
        };
        cur.custs.add(o.customerId);
        cur.orders += 1;
        cur.rev += ordRev.get(o.orderId) ?? 0;
        segMap.set(o.segment, cur);
      });
      return {
        headers: ['segment', 'customers', 'total_orders', 'avg_order', 'segment_revenue'],
        rows: Array.from(segMap.entries())
          .sort((a, b) => b[1].rev - a[1].rev)
          .map(([seg, v]) => [
            seg,
            String(v.custs.size),
            String(v.orders),
            `$${Math.round(v.rev / Math.max(1, v.orders)).toLocaleString('en-US')}`,
            `$${Math.round(v.rev).toLocaleString('en-US')}`,
          ]),
      };
    }

    return {
      headers: ['year_month', 'orders_count', 'monthly_revenue'],
      rows: monthlySeries.slice(0, 12).map((m) => [
        m.month,
        String(m.orders),
        `$${Math.round(m.revenue).toLocaleString('en-US')}`,
      ]),
    };
  }, [sqlTab, filtered, dataset.products, monthlySeries]);

  return (
    <div className="border border-white/15 bg-[#09090A]">
      {/* Header & View Mode Switcher */}
      <div className="p-4 sm:p-5 border-b border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
            E-Commerce Digital Twin ·{' '}
            {uploadLabel
              ? `Uploaded CSV (${uploadLabel})`
              : `${dataset.customers.length} Customers · ${dataset.products.length} Products · ${dataset.orders.length.toLocaleString()} Orders · ${dataset.orderItems.length.toLocaleString()} Items`}
          </div>
          <div className="text-xs text-zinc-500">
            Tabbed 3D Warehouse Fulfillment &amp; 3D Customer Relational Network · Simulated MySQL
            2024–2025 structure
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tabbed Switcher inside Unified 3D Canvas */}
          <div className="inline-flex border border-white/25 bg-[#050505] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('warehouse')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono cursor-pointer ${
                viewMode === 'warehouse'
                  ? 'bg-white text-black font-medium'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Warehouse className="w-3.5 h-3.5" />
              <span>3D Warehouse Workflow</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('network')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono cursor-pointer ${
                viewMode === 'network'
                  ? 'bg-white text-black font-medium'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span>3D Customer Network</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase border border-white/20 text-zinc-300 hover:text-white hover:border-white cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload CSV</span>
            <input
              type="file"
              accept=".csv,.tsv,.xlsx,.json"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>
          {customDataset && (
            <button
              type="button"
              onClick={() => {
                setCustomDataset(null);
                setUploadLabel(null);
                setSelectedCustomerId(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-mono border border-white/20 text-zinc-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore 3,000-Order Data</span>
            </button>
          )}
        </div>
      </div>

      {uploadErr && (
        <div className="px-4 py-2 border-b border-white/15 bg-white/10 text-xs text-white">
          {uploadErr}
        </div>
      )}

      {/* Contextual Controls Strip for Active 3D Mode */}
      {viewMode === 'warehouse' ? (
        <div className="px-4 sm:px-5 py-3 border-b border-white/12 bg-[#070708] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoFlow((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase bg-white text-black hover:bg-zinc-200 cursor-pointer"
            >
              {autoFlow ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoFlow ? 'Pause Workflow' : 'Resume Workflow'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleTriggerNewOrder()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase border border-white/25 text-white hover:bg-white hover:text-black cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Trigger New Order</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoFlow(false);
                setStageIdx((s) => (s + 1) % FULFILLMENT_STAGES.length);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase border border-white/20 text-zinc-300 hover:text-white cursor-pointer"
            >
              <StepForward className="w-3.5 h-3.5" />
              <span>Step Stage</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono">
            {FULFILLMENT_STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setAutoFlow(false);
                  setStageIdx(idx);
                }}
                className={`px-2 py-1 border cursor-pointer ${
                  idx === stageIdx
                    ? 'bg-white text-black border-white font-medium'
                    : idx < stageIdx
                    ? 'border-white/30 text-zinc-200'
                    : 'border-white/10 text-zinc-500'
                }`}
              >
                {idx + 1}. {st.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="px-4 sm:px-5 py-3 border-b border-white/12 bg-[#070708] flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="text-zinc-400">
            Click any Customer node on the outer 3D ring to inspect orders &amp; purchased SKUs
          </div>
          {activeNetworkCustomer && (
            <div className="text-zinc-200">
              Selected: <span className="text-white">{activeNetworkCustomer.customer.name}</span> (
              {activeNetworkCustomer.customer.segment}) ·{' '}
              <span className="tabular-nums">{activeNetworkCustomer.orders.length}</span> orders ·{' '}
              <span className="tabular-nums">
                ${Math.round(activeNetworkCustomer.totalRevenue).toLocaleString('en-US')}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Unified 3D Canvas + Right Context Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-white/12">
        <div
          className={`lg:col-span-8 relative border-b lg:border-b-0 lg:border-r border-white/12 ${
            compact ? 'h-[370px] sm:h-[410px]' : 'h-[440px] sm:h-[500px]'
          }`}
        >
          <EcommerceStudio3D
            viewMode={viewMode}
            selectedCategory={category}
            activeStageIndex={stageIdx}
            activeOrderCategory={simOrderCat}
            customerSamples={customerSamples}
            products={dataset.products}
            selectedCustomerId={activeNetworkCustomer?.customer.customerId ?? null}
            onSelectCategory={(cat) => {
              setCategory(cat);
              if (cat !== 'All') setSimOrderCat(cat);
            }}
            onSelectCustomer={(cid) => setSelectedCustomerId(cid)}
          />

          <div className="pointer-events-none absolute top-3 left-3 bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-[11px] font-mono text-zinc-300">
            {viewMode === 'warehouse'
              ? `Order #ORD-${simOrderSeq} · ${simOrderCat} → ${FULFILLMENT_STAGES[stageIdx]?.label}`
              : 'Outer Ring: Customers · Inner Ring: 30 Product SKUs'}
          </div>
        </div>

        {/* Right Side: Live Filters + Selected Customer / Warehouse Breakdown */}
        <div className="lg:col-span-4 p-4 sm:p-5 bg-[#08080A] space-y-4">
          <div className="space-y-3 border-b border-white/12 pb-4">
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500">
              Dataset Slice Filters
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <select
                value={datePeriod}
                onChange={(e) => setDatePeriod(e.target.value as DatePeriod)}
                aria-label="Date range"
                className="px-2.5 py-2 bg-[#050505] border border-white/20 text-zinc-200 focus:outline-none focus:border-white"
              >
                <option value="all">2024–2025 (All)</option>
                <option value="2024">2024 Full Year</option>
                <option value="2025">2025 Full Year</option>
                <option value="2024-H1">2024 H1</option>
                <option value="2024-H2">2024 H2</option>
                <option value="2025-H1">2025 H1</option>
                <option value="2025-H2">2025 H2</option>
              </select>

              <select
                value={segment}
                onChange={(e) => setSegment(e.target.value as CustomerSegment | 'All')}
                aria-label="Customer segment"
                className="px-2.5 py-2 bg-[#050505] border border-white/20 text-zinc-200 focus:outline-none focus:border-white"
              >
                <option value="All">All Segments</option>
                <option value="Enterprise">Enterprise</option>
                <option value="Returning">Returning</option>
                <option value="New">New</option>
              </select>

              <select
                value={category}
                onChange={(e) => {
                  const next = e.target.value as ProductCategory | 'All';
                  setCategory(next);
                  setSelectedProductId('All');
                  if (next !== 'All') setSimOrderCat(next);
                }}
                aria-label="Category"
                className="px-2.5 py-2 bg-[#050505] border border-white/20 text-zinc-200 focus:outline-none focus:border-white"
              >
                <option value="All">All 5 Categories</option>
                <option value="Compute & Edge">Compute &amp; Edge</option>
                <option value="Audio Hardware">Audio Hardware</option>
                <option value="Workstation">Workstation</option>
                <option value="Optics & Sensors">Optics &amp; Sensors</option>
                <option value="Accessories">Accessories</option>
              </select>

              <select
                value={selectedProductId}
                onChange={(e) =>
                  setSelectedProductId(e.target.value === 'All' ? 'All' : Number(e.target.value))
                }
                aria-label="Specific product"
                className="px-2.5 py-2 bg-[#050505] border border-white/20 text-zinc-200 focus:outline-none focus:border-white"
              >
                <option value="All">All {dataset.products.length} SKUs</option>
                {dataset.products
                  .filter((p) => category === 'All' || p.category === category)
                  .map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.sku} · {p.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Filtered KPIs */}
          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
            <div className="border border-white/12 p-3 bg-[#050505]">
              <div className="text-[10px] uppercase text-zinc-500">Revenue</div>
              <div className="text-xl text-white tabular-nums mt-0.5">
                ${Math.round(kpis.rev).toLocaleString('en-US')}
              </div>
            </div>
            <div className="border border-white/12 p-3 bg-[#050505]">
              <div className="text-[10px] uppercase text-zinc-500">Orders / Units</div>
              <div className="text-xl text-white tabular-nums mt-0.5">
                {kpis.ordCount.toLocaleString()} / {kpis.units.toLocaleString()}
              </div>
            </div>
            <div className="border border-white/12 p-3 bg-[#050505]">
              <div className="text-[10px] uppercase text-zinc-500">Active Customers</div>
              <div className="text-lg text-zinc-200 tabular-nums mt-0.5">{kpis.custCount}</div>
            </div>
            <div className="border border-white/12 p-3 bg-[#050505]">
              <div className="text-[10px] uppercase text-zinc-500">Avg Order Value</div>
              <div className="text-lg text-zinc-200 tabular-nums mt-0.5">${kpis.aov}</div>
            </div>
          </div>

          {/* Customer Selector for 3D Network */}
          {activeNetworkCustomer && (
            <div className="border border-white/12 bg-[#050505] p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span>Customer Relationship Spotlight</span>
                <button
                  type="button"
                  onClick={() => setViewMode('network')}
                  className="underline underline-offset-2 text-white cursor-pointer"
                >
                  Focus in 3D
                </button>
              </div>
              <select
                value={activeNetworkCustomer.customer.customerId}
                onChange={(e) => {
                  setSelectedCustomerId(Number(e.target.value));
                  setViewMode('network');
                }}
                aria-label="Inspect customer network"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#09090A] border border-white/20 text-white"
              >
                {customerSamples.map((s) => (
                  <option key={s.customer.customerId} value={s.customer.customerId}>
                    {s.customer.name} · {s.orders.length} orders · $
                    {Math.round(s.totalRevenue).toLocaleString('en-US')}
                  </option>
                ))}
              </select>
              <div className="text-[11px] font-mono text-zinc-400 leading-relaxed">
                Purchased SKUs:{' '}
                {activeNetworkCustomer.productIds
                  .slice(0, 4)
                  .map((pid) => dataset.products.find((p) => p.productId === pid)?.name)
                  .filter(Boolean)
                  .join(', ')}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Half: Monthly Sales Trend + Interactive SQL Explorer */}
      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#070708]">
        {/* Monthly Revenue Trend Chart */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
              Monthly Sales Trajectory (2024–2025)
            </span>
            <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
              {monthlySeries.length} months
            </span>
          </div>
          <div className="h-[180px] border border-white/12 bg-[#050505] p-3 flex items-end gap-1">
            {monthlySeries.slice(-18).map((m) => {
              const hPct = Math.max(8, Math.round((m.revenue / maxMonthlyRev) * 100));
              return (
                <div
                  key={m.month}
                  title={`${m.month}: $${Math.round(m.revenue).toLocaleString()} (${m.orders} orders)`}
                  className="flex-1 flex flex-col items-center justify-end h-full group"
                >
                  <div
                    style={{ height: `${hPct}%` }}
                    className="w-full bg-zinc-500 group-hover:bg-white transition-colors"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] font-mono text-zinc-500">
            <span>{monthlySeries[0]?.month ?? '2024-01'}</span>
            <span>Hover bars for monthly revenue &amp; order totals</span>
            <span>{monthlySeries[monthlySeries.length - 1]?.month ?? '2025-12'}</span>
          </div>
        </div>

        {/* Interactive SQL Explorer */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
              <Database className="w-3.5 h-3.5 text-white" />
              <span>SQL Explorer</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(SQL_QUERIES) as SqlTabKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSqlTab(key)}
                  className={`px-2.5 py-1 text-[11px] font-mono border cursor-pointer ${
                    sqlTab === key
                      ? 'bg-white text-black border-white font-medium'
                      : 'border-white/15 text-zinc-400 hover:text-white'
                  }`}
                >
                  {SQL_QUERIES[key].title}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 border border-white/12 bg-[#050505] p-3 space-y-2">
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {SQL_QUERIES[sqlTab].explanation}
              </p>
              <pre className="text-[10px] font-mono text-zinc-200 overflow-x-auto leading-relaxed">
                <code>{SQL_QUERIES[sqlTab].sql}</code>
              </pre>
            </div>

            <div className="md:col-span-6 border border-white/12 bg-[#050505] overflow-x-auto max-h-[210px]">
              <table className="w-full text-left text-[11px] font-mono">
                <thead className="bg-[#0D0D0F] text-zinc-500 border-b border-white/12 uppercase">
                  <tr>
                    {sqlResult.headers.map((h) => (
                      <th key={h} className="py-2 px-2.5">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {sqlResult.rows.map((r, ri) => (
                    <tr key={ri} className="hover:bg-white/5">
                      {r.map((cell, ci) => (
                        <td
                          key={ci}
                          className={`py-1.5 px-2.5 ${
                            ci === 0 ? 'text-white' : 'text-zinc-300 tabular-nums'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
