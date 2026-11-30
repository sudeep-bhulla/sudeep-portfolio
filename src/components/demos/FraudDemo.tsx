import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  BANK_CUSTOMERS,
  BANK_SPECS,
  BankId,
  FraudGraph3D,
  NetworkTransferRenderItem,
} from '@/src/components/three/FraudGraph3D';
import { parseUploadedSpreadsheet } from '@/src/lib/spreadsheetParser';

type SimulationStatus = 'in_transit' | 'completed' | 'flagged' | 'under_review' | 'blocked';
type FraudScenarioType = 'spike' | 'velocity' | 'repeated' | 'layering';

interface LiveTransaction {
  id: string;
  timestamp: string;
  sourceCustomerId: string;
  sourceCustomerName: string;
  sourceBankId: BankId;
  targetBankId: BankId;
  targetCustomerId: string;
  targetCustomerName: string;
  amount: number;
  status: SimulationStatus;
  progress: number;
  ruleReason: string | null;
  scenarioLabel: string;
  rawLabel: boolean | null; // null if unlabeled uploaded CSV/XLSX
  isOutlier: boolean;
}

const BANK_LABEL: Record<BankId, string> = {
  BANK_A: 'Bank A (Axis)',
  BANK_B: 'Bank B (Crest)',
  BANK_C: 'Bank C (Deccan)',
  BANK_D: 'Bank D (Bharat)',
};

function formatInr(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

function nowStamp(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function createInitialTransactions(): LiveTransaction[] {
  const seed: LiveTransaction[] = [
    {
      id: 'TX-4101',
      timestamp: '09:12:04',
      sourceCustomerId: 'CUST-101',
      sourceCustomerName: 'Customer 101',
      sourceBankId: 'BANK_A',
      targetBankId: 'BANK_B',
      targetCustomerId: 'CUST-205',
      targetCustomerName: 'Customer 205',
      amount: 2150,
      status: 'completed',
      progress: 1,
      ruleReason: null,
      scenarioLabel: 'Routine Retail Settlement',
      rawLabel: false,
      isOutlier: false,
    },
    {
      id: 'TX-4102',
      timestamp: '09:12:19',
      sourceCustomerId: 'CUST-206',
      sourceCustomerName: 'Customer 206',
      sourceBankId: 'BANK_B',
      targetBankId: 'BANK_C',
      targetCustomerId: 'CUST-301',
      targetCustomerName: 'Customer 301',
      amount: 3400,
      status: 'completed',
      progress: 1,
      ruleReason: null,
      scenarioLabel: 'Scheduled Bill Remittance',
      rawLabel: false,
      isOutlier: false,
    },
    {
      id: 'TX-4103',
      timestamp: '09:12:31',
      sourceCustomerId: 'CUST-101',
      sourceCustomerName: 'Customer 101',
      sourceBankId: 'BANK_A',
      targetBankId: 'BANK_D',
      targetCustomerId: 'CUST-402',
      targetCustomerName: 'Customer 402',
      amount: 95000,
      status: 'flagged',
      progress: 0.62,
      ruleReason:
        'Rule 01 (Amount Deviation): Transfer of ₹95,000 is 47.5× Customer 101 historical ₹2,000 average.',
      scenarioLabel: 'Amount Spike Anomaly',
      rawLabel: true,
      isOutlier: true,
    },
    {
      id: 'TX-4104',
      timestamp: '09:12:48',
      sourceCustomerId: 'CUST-302',
      sourceCustomerName: 'Customer 302',
      sourceBankId: 'BANK_C',
      targetBankId: 'BANK_A',
      targetCustomerId: 'CUST-102',
      targetCustomerName: 'Customer 102',
      amount: 1890,
      status: 'completed',
      progress: 1,
      ruleReason: null,
      scenarioLabel: 'Peer Account Transfer',
      rawLabel: false,
      isOutlier: false,
    },
    {
      id: 'TX-4105',
      timestamp: '09:13:02',
      sourceCustomerId: 'CUST-401',
      sourceCustomerName: 'Customer 401',
      sourceBankId: 'BANK_D',
      targetBankId: 'BANK_B',
      targetCustomerId: 'CUST-207',
      targetCustomerName: 'Customer 207',
      amount: 4650,
      status: 'in_transit',
      progress: 0.35,
      ruleReason: null,
      scenarioLabel: 'Inter-Bank Clearing',
      rawLabel: false,
      isOutlier: false,
    },
  ];
  return seed;
}

export function FraudDemo({ compact = false }: { compact?: boolean }) {
  const [dataMode, setDataMode] = useState<'simulation' | 'uploaded'>('simulation');
  const [isRunning, setIsRunning] = useState(true);
  const [followMoney, setFollowMoney] = useState(false);

  const [transactions, setTransactions] = useState<LiveTransaction[]>(() =>
    createInitialTransactions()
  );
  const [selectedTxId, setSelectedTxId] = useState<string>('TX-4103');
  const [selectedBank, setSelectedBank] = useState<BankId | 'ALL'>('ALL');
  const [selectedCustomer, setSelectedCustomer] = useState<string | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'suspicious' | 'completed'>('all');

  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [uploadedHasLabels, setUploadedHasLabels] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const nextSeqRef = useRef(4106);

  // Continuous live transaction progression & autonomous transfer spawning
  useEffect(() => {
    if (dataMode !== 'simulation' || !isRunning) return;

    const timer = window.setInterval(() => {
      setTransactions((prev) => {
        let changed = false;
        const updated = prev.map((tx) => {
          if (tx.status === 'in_transit' || (tx.status === 'flagged' && tx.progress < 0.99)) {
            changed = true;
            const nextProg = Math.min(1, tx.progress + (tx.status === 'flagged' ? 0.045 : 0.08));
            if (nextProg >= 1 && tx.status === 'in_transit') {
              return { ...tx, progress: 1, status: 'completed' as const };
            }
            return { ...tx, progress: nextProg };
          }
          return tx;
        });

        // Periodically spawn a routine baseline transfer if few in-transit
        const activeCount = updated.filter((t) => t.status === 'in_transit').length;
        if (activeCount < 2 && Math.random() < 0.45) {
          const sIdx = Math.floor(Math.random() * BANK_CUSTOMERS.length);
          let tIdx = Math.floor(Math.random() * BANK_CUSTOMERS.length);
          if (tIdx === sIdx) tIdx = (sIdx + 4) % BANK_CUSTOMERS.length;
          const src = BANK_CUSTOMERS[sIdx];
          const dst = BANK_CUSTOMERS[tIdx];
          const jitter = 0.72 + Math.random() * 0.58;
          const amt = Math.round(src.baselineAmount * jitter);

          const newTx: LiveTransaction = {
            id: `TX-${nextSeqRef.current++}`,
            timestamp: nowStamp(),
            sourceCustomerId: src.id,
            sourceCustomerName: src.label,
            sourceBankId: src.bankId,
            targetBankId: dst.bankId,
            targetCustomerId: dst.id,
            targetCustomerName: dst.label,
            amount: amt,
            status: 'in_transit',
            progress: 0.05,
            ruleReason: null,
            scenarioLabel: 'Standard Account Transfer',
            rawLabel: false,
            isOutlier: false,
          };
          return [newTx, ...updated].slice(0, 60);
        }

        return changed ? updated : prev;
      });
    }, 380);

    return () => window.clearInterval(timer);
  }, [dataMode, isRunning]);

  const handleGenerateRoutine = () => {
    setDataMode('simulation');
    const batch: LiveTransaction[] = [];
    for (let i = 0; i < 4; i++) {
      const sIdx = (nextSeqRef.current + i * 3) % BANK_CUSTOMERS.length;
      const tIdx = (sIdx + 5) % BANK_CUSTOMERS.length;
      const src = BANK_CUSTOMERS[sIdx];
      const dst = BANK_CUSTOMERS[tIdx];
      const amt = Math.round(src.baselineAmount * (0.75 + ((i * 19) % 45) / 100));
      batch.push({
        id: `TX-${nextSeqRef.current++}`,
        timestamp: nowStamp(),
        sourceCustomerId: src.id,
        sourceCustomerName: src.label,
        sourceBankId: src.bankId,
        targetBankId: dst.bankId,
        targetCustomerId: dst.id,
        targetCustomerName: dst.label,
        amount: amt,
        status: 'in_transit',
        progress: 0.06 + i * 0.14,
        ruleReason: null,
        scenarioLabel: 'Generated Baseline Transfer',
        rawLabel: false,
        isOutlier: false,
      });
    }
    setTransactions((prev) => [...batch, ...prev].slice(0, 60));
    setSelectedTxId(batch[0].id);
  };

  const handleTriggerFraudScenario = (scenario: FraudScenarioType) => {
    setDataMode('simulation');
    const created: LiveTransaction[] = [];

    if (scenario === 'spike') {
      const src = BANK_CUSTOMERS[0]; // Customer 101 baseline ₹2,000
      const dst = BANK_CUSTOMERS[3]; // Customer 205
      created.push({
        id: `TX-${nextSeqRef.current++}`,
        timestamp: nowStamp(),
        sourceCustomerId: src.id,
        sourceCustomerName: src.label,
        sourceBankId: src.bankId,
        targetBankId: dst.bankId,
        targetCustomerId: dst.id,
        targetCustomerName: dst.label,
        amount: 95000,
        status: 'flagged',
        progress: 0.12,
        ruleReason:
          'Rule 01 (Amount Spike): ₹95,000 outbound transfer is 47.5× Customer 101 normal ₹2,000 baseline.',
        scenarioLabel: 'Unusual Transaction Amount',
        rawLabel: true,
        isOutlier: true,
      });
    } else if (scenario === 'velocity') {
      const src = BANK_CUSTOMERS[4]; // Customer 206
      const targets = [BANK_CUSTOMERS[6], BANK_CUSTOMERS[9], BANK_CUSTOMERS[1]];
      targets.forEach((dst, idx) => {
        created.push({
          id: `TX-${nextSeqRef.current++}`,
          timestamp: nowStamp(),
          sourceCustomerId: src.id,
          sourceCustomerName: src.label,
          sourceBankId: src.bankId,
          targetBankId: dst.bankId,
          targetCustomerId: dst.id,
          targetCustomerName: dst.label,
          amount: 18500 + idx * 4200,
          status: 'flagged',
          progress: 0.08 + idx * 0.18,
          ruleReason:
            'Rule 02 (Rapid Velocity): 3 cross-bank transfers triggered inside <60s burst window.',
          scenarioLabel: 'Multiple Rapid Transfers',
          rawLabel: true,
          isOutlier: true,
        });
      });
    } else if (scenario === 'repeated') {
      const src = BANK_CUSTOMERS[6]; // Customer 301
      const dst = BANK_CUSTOMERS[10]; // Customer 402
      for (let i = 0; i < 2; i++) {
        created.push({
          id: `TX-${nextSeqRef.current++}`,
          timestamp: nowStamp(),
          sourceCustomerId: src.id,
          sourceCustomerName: src.label,
          sourceBankId: src.bankId,
          targetBankId: dst.bankId,
          targetCustomerId: dst.id,
          targetCustomerName: dst.label,
          amount: 49500,
          status: 'flagged',
          progress: 0.14 + i * 0.22,
          ruleReason:
            'Rule 03 (Repeated Structuring): Back-to-back ₹49,500 transfers just below ₹50,000 threshold.',
          scenarioLabel: 'Repeated Structuring Pattern',
          rawLabel: true,
          isOutlier: true,
        });
      }
    } else {
      const src = BANK_CUSTOMERS[9]; // Customer 401
      const dst = BANK_CUSTOMERS[2]; // Customer 103
      created.push({
        id: `TX-${nextSeqRef.current++}`,
        timestamp: nowStamp(),
        sourceCustomerId: src.id,
        sourceCustomerName: src.label,
        sourceBankId: src.bankId,
        targetBankId: dst.bankId,
        targetCustomerId: dst.id,
        targetCustomerName: dst.label,
        amount: 74200,
        status: 'flagged',
        progress: 0.1,
        ruleReason:
          'Rule 04 (Cross-Bank Layering): High-value pass-through routed across opposite clearing vaults.',
        scenarioLabel: 'Unusual Multi-Bank Pattern',
        rawLabel: true,
        isOutlier: true,
      });
    }

    setTransactions((prev) => [...created, ...prev].slice(0, 60));
    setSelectedTxId(created[0].id);
    setFollowMoney(true);
  };

  const handleReset = () => {
    setDataMode('simulation');
    setUploadedName(null);
    setUploadedHasLabels(true);
    setUploadError(null);
    setSelectedBank('ALL');
    setSelectedCustomer('ALL');
    setFollowMoney(false);
    const fresh = createInitialTransactions();
    setTransactions(fresh);
    setSelectedTxId(fresh[2].id);
  };

  const handleStatusDecision = (id: string, nextStatus: 'under_review' | 'blocked' | 'completed') => {
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === id ? { ...tx, status: nextStatus } : tx))
    );
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const parsed = await parseUploadedSpreadsheet(file);
      const labelCol =
        parsed.headers.find((h) =>
          /^(is_?fraud|fraud|fraudulent|label|class|target|flagged)$/i.test(h.trim())
        ) ?? null;

      const amtCol =
        parsed.headers.find((h) => /amount|amt|value|total|sum|price/i.test(h)) ??
        parsed.headers[0];
      const srcCol = parsed.headers.find((h) =>
        /source|sender|from|account|cust|orig/i.test(h)
      );
      const dstCol = parsed.headers.find((h) =>
        /target|dest|receiver|merchant|to/i.test(h)
      );
      const idCol = parsed.headers.find((h) => /tx|id|ref|hash/i.test(h));
      const tsCol = parsed.headers.find((h) => /time|date|step/i.test(h));

      const rawAmounts = parsed.rows.map((r) =>
        Math.abs(Number(String(r[amtCol] ?? '0').replace(/[^0-9.-]/g, '')) || 0)
      );
      const mean = rawAmounts.reduce((a, b) => a + b, 0) / Math.max(1, rawAmounts.length);
      const variance =
        rawAmounts.reduce((a, b) => a + (b - mean) ** 2, 0) /
        Math.max(1, rawAmounts.length);
      const outlierCutoff = mean + 2 * Math.sqrt(variance);

      const mapped: LiveTransaction[] = parsed.rows.slice(0, 100).map((r, idx) => {
        const amt = rawAmounts[idx] || 0;
        const srcIdx = idx % BANK_CUSTOMERS.length;
        const dstIdx = (idx + 4) % BANK_CUSTOMERS.length;
        const srcCust = BANK_CUSTOMERS[srcIdx];
        const dstCust = BANK_CUSTOMERS[dstIdx];

        let rawLabel: boolean | null = null;
        if (labelCol) {
          const val = String(r[labelCol] ?? '').trim().toLowerCase();
          rawLabel = ['1', 'true', 'yes', 'fraud', 'fraudulent', 'flagged'].includes(val);
        }

        const isOutlier = amt > outlierCutoff && amt > 0;
        const status: SimulationStatus =
          rawLabel === true ? 'flagged' : 'completed';

        return {
          id: idCol && r[idCol] ? String(r[idCol]).slice(0, 16) : `ROW-${idx + 1}`,
          timestamp: tsCol && r[tsCol] ? String(r[tsCol]).slice(0, 19) : nowStamp(),
          sourceCustomerId: srcCust.id,
          sourceCustomerName:
            srcCol && r[srcCol] ? `${r[srcCol]} (${srcCust.id})` : srcCust.label,
          sourceBankId: srcCust.bankId,
          targetBankId: dstCust.bankId,
          targetCustomerId: dstCust.id,
          targetCustomerName:
            dstCol && r[dstCol] ? `${r[dstCol]} (${dstCust.id})` : dstCust.label,
          amount: Number(amt.toFixed(2)),
          status,
          progress: 1,
          ruleReason:
            rawLabel === true
              ? `Dataset Ground-Truth Label (${labelCol} = 1 / Fraudulent)`
              : isOutlier
              ? `Empirical Statistical Outlier: Amount exceeds dataset 2σ threshold (${formatInr(outlierCutoff)}). No fraud label claimed.`
              : null,
          scenarioLabel: labelCol
            ? rawLabel
              ? 'Labeled Fraud Record'
              : 'Labeled Legitimate Record'
            : 'Uploaded Unlabeled Record',
          rawLabel,
          isOutlier,
        };
      });

      setDataMode('uploaded');
      setUploadedName(file.name);
      setUploadedHasLabels(Boolean(labelCol));
      setTransactions(mapped);
      if (mapped[0]) setSelectedTxId(mapped[0].id);
      setFollowMoney(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse spreadsheet.');
    }
    e.target.value = '';
  };

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (
        selectedBank !== 'ALL' &&
        tx.sourceBankId !== selectedBank &&
        tx.targetBankId !== selectedBank
      ) {
        return false;
      }
      if (
        selectedCustomer !== 'ALL' &&
        tx.sourceCustomerId !== selectedCustomer &&
        tx.targetCustomerId !== selectedCustomer
      ) {
        return false;
      }
      if (statusFilter === 'suspicious') {
        const isSusp =
          tx.status === 'flagged' || tx.status === 'under_review' || tx.status === 'blocked' || tx.isOutlier;
        if (!isSusp) return false;
      } else if (statusFilter === 'completed' && tx.status !== 'completed') {
        return false;
      }
      if (
        q &&
        !tx.id.toLowerCase().includes(q) &&
        !tx.sourceCustomerName.toLowerCase().includes(q) &&
        !tx.targetCustomerName.toLowerCase().includes(q) &&
        !tx.scenarioLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, selectedBank, selectedCustomer, statusFilter, searchQuery]);

  const activeTx =
    transactions.find((t) => t.id === selectedTxId) ??
    filteredTransactions[0] ??
    transactions[0] ??
    null;

  const stats = useMemo(() => {
    const total = transactions.length;
    const totalVol = transactions.reduce((s, t) => s + t.amount, 0);
    const flagged = transactions.filter(
      (t) => t.status === 'flagged' || t.status === 'under_review' || t.status === 'blocked'
    ).length;
    const outliers = transactions.filter((t) => t.isOutlier).length;
    return { total, totalVol, flagged, outliers };
  }, [transactions]);

  const graphItems: NetworkTransferRenderItem[] = useMemo(
    () =>
      filteredTransactions.slice(0, 22).map((t) => ({
        id: t.id,
        sourceCustomerId: t.sourceCustomerId,
        sourceBankId: t.sourceBankId,
        targetBankId: t.targetBankId,
        targetCustomerId: t.targetCustomerId,
        amount: t.amount,
        status: t.status,
        progress: t.progress,
        suspicious:
          t.status === 'flagged' ||
          t.status === 'under_review' ||
          t.status === 'blocked' ||
          (dataMode === 'uploaded' && !uploadedHasLabels && t.isOutlier),
      })),
    [filteredTransactions, dataMode, uploadedHasLabels]
  );

  return (
    <div className="border border-white/15 bg-[#09090A]">
      {/* Control Header & Simulation Bar */}
      <div className="p-4 sm:p-5 border-b border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
            3D Financial Banking Network ·{' '}
            {dataMode === 'simulation'
              ? isRunning
                ? 'Live Transfer Simulation Active'
                : 'Simulation Paused'
              : `Dataset: ${uploadedName}`}
          </div>
          <div className="text-xs text-zinc-500">
            4 institutional bank vaults · Central Fraud Monitoring Core · 12 account nodes · Click
            any bank, customer, or transfer conduit
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dataMode === 'simulation' && (
            <>
              <button
                type="button"
                onClick={() => setIsRunning((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isRunning ? 'Pause' : 'Start'}</span>
              </button>
              <button
                type="button"
                onClick={handleGenerateRoutine}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-white/25 text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Generate Transfers</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setFollowMoney((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
              followMoney
                ? 'bg-white text-black border-white font-medium'
                : 'border-white/25 text-zinc-300 hover:text-white'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Follow Money</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-white/20 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-white/20 text-zinc-300 hover:text-white hover:border-white cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload CSV / XLSX</span>
            <input
              type="file"
              accept=".csv,.tsv,.xlsx,.xls,.json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Suspicious Scenario Triggers + Bank Filters */}
      <div className="px-4 sm:px-5 py-3 border-b border-white/12 bg-[#070708] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 mr-1">
            Trigger Suspicious Scenario:
          </span>
          <button
            type="button"
            onClick={() => handleTriggerFraudScenario('spike')}
            className="px-2.5 py-1.5 text-[11px] font-mono border border-white/25 text-zinc-200 hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            ₹95,000 Spike (vs ₹2,000)
          </button>
          <button
            type="button"
            onClick={() => handleTriggerFraudScenario('velocity')}
            className="px-2.5 py-1.5 text-[11px] font-mono border border-white/25 text-zinc-200 hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            Rapid Velocity Burst
          </button>
          <button
            type="button"
            onClick={() => handleTriggerFraudScenario('repeated')}
            className="px-2.5 py-1.5 text-[11px] font-mono border border-white/25 text-zinc-200 hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            Repeated Transfers
          </button>
          <button
            type="button"
            onClick={() => handleTriggerFraudScenario('layering')}
            className="px-2.5 py-1.5 text-[11px] font-mono border border-white/25 text-zinc-200 hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            Cross-Bank Layering
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedBank}
            onChange={(e) => setSelectedBank(e.target.value as BankId | 'ALL')}
            aria-label="Filter by bank institution"
            className="px-2.5 py-1.5 text-[11px] font-mono bg-[#050505] border border-white/20 text-zinc-200 focus:outline-none focus:border-white"
          >
            <option value="ALL">All Banks (A–D)</option>
            {BANK_SPECS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={selectedCustomer}
            onChange={(e) => setSelectedCustomer(e.target.value)}
            aria-label="Filter by customer account"
            className="px-2.5 py-1.5 text-[11px] font-mono bg-[#050505] border border-white/20 text-zinc-200 focus:outline-none focus:border-white"
          >
            <option value="ALL">All Customers (12)</option>
            {BANK_CUSTOMERS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.bankId.replace('_', ' ')})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Unlabeled Upload Notice or Error */}
      {uploadError && (
        <div className="px-4 py-2.5 border-b border-white/15 bg-white/10 text-xs text-white flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}
      {dataMode === 'uploaded' && !uploadedHasLabels && (
        <div className="px-4 py-2.5 border-b border-white/15 bg-[#121215] text-xs text-zinc-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-white" />
          <span>
            Unlabeled spreadsheet mode: no fraud label column detected. No synthetic fraud flags
            were invented—showing mapped bank transfers and empirical &gt;2σ amount outliers only.
          </span>
        </div>
      )}

      {/* Main Split: Interactive 3D Banking Network + Fraud Investigation Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div
          className={`lg:col-span-8 relative border-b lg:border-b-0 lg:border-r border-white/12 ${
            compact ? 'h-[380px] sm:h-[420px]' : 'h-[450px] sm:h-[520px]'
          }`}
        >
          <FraudGraph3D
            transfers={graphItems}
            selectedTxId={activeTx?.id ?? null}
            selectedBankId={selectedBank}
            selectedCustomerId={selectedCustomer}
            followMoney={followMoney}
            isRunning={isRunning}
            onSelectTx={(id) => {
              setSelectedTxId(id);
            }}
            onSelectBank={(b) => setSelectedBank((prev) => (prev === b ? 'ALL' : b))}
            onSelectCustomer={(c) => setSelectedCustomer((prev) => (prev === c ? 'ALL' : c))}
          />

          <div className="pointer-events-none absolute top-3 left-3 bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-[11px] font-mono text-zinc-300">
            Drag to orbit · Scroll to zoom · Click Bank / Customer / Transfer
          </div>

          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-zinc-300">
              <span>Transfers: </span>
              <span className="text-white tabular-nums">{stats.total}</span>
              <span className="mx-2 text-zinc-600">·</span>
              <span>Volume: </span>
              <span className="text-white tabular-nums">{formatInr(stats.totalVol)}</span>
              {uploadedHasLabels && (
                <>
                  <span className="mx-2 text-zinc-600">·</span>
                  <span>Flagged Rules: </span>
                  <span className="text-white tabular-nums">{stats.flagged}</span>
                </>
              )}
            </div>
            <div className="bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-zinc-400">
              White bright rail = Flagged / Highlighted · Thin rail = Routine
            </div>
          </div>
        </div>

        {/* Fraud Investigation Panel */}
        <div className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between bg-[#08080A] space-y-4">
          {activeTx ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-white/12 pb-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500">
                    Fraud Investigation Panel
                  </div>
                  <div className="font-editorial text-2xl text-white mt-0.5">{activeTx.id}</div>
                  <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                    {activeTx.timestamp} · {activeTx.scenarioLabel}
                  </div>
                </div>
                <span
                  className={`px-2 py-1 text-[10px] font-mono uppercase tracking-wider border ${
                    activeTx.status === 'flagged' || activeTx.status === 'blocked'
                      ? 'bg-white text-black border-white font-semibold'
                      : activeTx.status === 'under_review'
                      ? 'border-white text-white'
                      : 'border-white/25 text-zinc-300'
                  }`}
                >
                  {activeTx.status.replace('_', ' ')}
                </span>
              </div>

              {/* Multi-Hop Routing Visualization */}
              <div className="border border-white/12 bg-[#050505] p-3 space-y-1.5 text-xs font-mono">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Network Route Path
                </div>
                <div className="text-zinc-200 leading-relaxed">
                  {activeTx.sourceCustomerName} → {BANK_LABEL[activeTx.sourceBankId]} → Central
                  Monitor → {BANK_LABEL[activeTx.targetBankId]} → {activeTx.targetCustomerName}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                <div className="border border-white/12 p-2.5 bg-[#050505]">
                  <div className="text-[10px] uppercase text-zinc-500">Amount</div>
                  <div className="text-lg text-white tabular-nums mt-0.5">
                    {formatInr(activeTx.amount)}
                  </div>
                </div>
                <div className="border border-white/12 p-2.5 bg-[#050505]">
                  <div className="text-[10px] uppercase text-zinc-500">Sender Account</div>
                  <div className="text-sm text-zinc-200 mt-1 truncate">
                    {activeTx.sourceCustomerName}
                  </div>
                </div>
              </div>

              {/* Rule Explanation */}
              <div className="border border-white/15 bg-[#0C0C0E] p-3 space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Detection Rule Evaluation
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  {activeTx.ruleReason ??
                    'Within configured baseline parameters. No suspicious velocity, structuring, or spike rule triggered.'}
                </p>
              </div>

              {/* Simulation Actions */}
              {dataMode === 'simulation' && (
                <div className="space-y-2 pt-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Simulated Triage Action
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleStatusDecision(activeTx.id, 'under_review')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-[11px] font-mono border border-white/25 text-zinc-200 hover:bg-white hover:text-black transition-colors cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      <span>Review</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusDecision(activeTx.id, 'blocked')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-[11px] font-mono border border-white text-white bg-white/10 hover:bg-white hover:text-black transition-colors cursor-pointer"
                    >
                      <ShieldAlert className="w-3 h-3" />
                      <span>Block</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusDecision(activeTx.id, 'completed')}
                      className="inline-flex items-center justify-center gap-1 py-2 px-2 text-[11px] font-mono border border-white/20 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-zinc-500 font-mono">
              Select a transaction in the 3D banking network or ledger below to inspect details.
            </div>
          )}

          <div className="text-[11px] font-mono text-zinc-500 border-t border-white/12 pt-3">
            Note: Uses transparent rule-based scenarios unless a labeled CSV/XLSX dataset is
            uploaded.
          </div>
        </div>
      </div>

      {/* Live Ledger & Search Bar */}
      <div className="border-t border-white/12 p-4 space-y-3 bg-[#070708]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 text-[11px] font-mono uppercase cursor-pointer border ${
                statusFilter === 'all'
                  ? 'bg-white text-black border-white font-medium'
                  : 'border-white/15 text-zinc-400 hover:text-white'
              }`}
            >
              All ({transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('suspicious')}
              className={`px-3 py-1 text-[11px] font-mono uppercase cursor-pointer border ${
                statusFilter === 'suspicious'
                  ? 'bg-white text-black border-white font-medium'
                  : 'border-white/15 text-zinc-400 hover:text-white'
              }`}
            >
              Flagged / Outliers
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('completed')}
              className={`px-3 py-1 text-[11px] font-mono uppercase cursor-pointer border ${
                statusFilter === 'completed'
                  ? 'bg-white text-black border-white font-medium'
                  : 'border-white/15 text-zinc-400 hover:text-white'
              }`}
            >
              Completed
            </button>
          </div>

          <div className="relative min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, customer, rule..."
              className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-[#050505] border border-white/20 text-white placeholder:text-zinc-600 focus:outline-none focus:border-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[210px] border border-white/12 bg-[#050505]">
          <table className="w-full text-left text-xs font-mono">
            <thead className="sticky top-0 bg-[#0D0D0F] text-zinc-500 border-b border-white/12 text-[11px] uppercase">
              <tr>
                <th className="py-2 px-3">TX ID</th>
                <th className="py-2 px-3">Route</th>
                <th className="py-2 px-3 text-right">Amount</th>
                <th className="py-2 px-3">Scenario</th>
                <th className="py-2 px-3">Time</th>
                <th className="py-2 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {filteredTransactions.slice(0, compact ? 8 : 20).map((tx) => {
                const isSel = tx.id === activeTx?.id;
                const isAlert =
                  tx.status === 'flagged' || tx.status === 'blocked' || tx.status === 'under_review';
                return (
                  <tr
                    key={tx.id}
                    onClick={() => setSelectedTxId(tx.id)}
                    className={`cursor-pointer transition-colors ${
                      isSel ? 'bg-white/15' : 'hover:bg-white/5'
                    }`}
                  >
                    <td className="py-2 px-3 text-white">{tx.id}</td>
                    <td className="py-2 px-3 text-zinc-300">
                      {tx.sourceBankId.replace('_', ' ')} ({tx.sourceCustomerId}) →{' '}
                      {tx.targetBankId.replace('_', ' ')} ({tx.targetCustomerId})
                    </td>
                    <td className="py-2 px-3 text-right text-white tabular-nums">
                      {formatInr(tx.amount)}
                    </td>
                    <td className="py-2 px-3 text-zinc-400">{tx.scenarioLabel}</td>
                    <td className="py-2 px-3 text-zinc-500 tabular-nums">{tx.timestamp}</td>
                    <td className="py-2 px-3 text-right">
                      <span
                        className={
                          isAlert
                            ? 'text-white font-semibold underline underline-offset-2'
                            : 'text-zinc-400'
                        }
                      >
                        {tx.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
