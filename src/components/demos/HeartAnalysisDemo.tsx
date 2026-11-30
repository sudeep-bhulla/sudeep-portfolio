import { ChangeEvent, useMemo, useState } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import {
  Heart3DPointSample,
  HeartAnatomy3D,
  HeartFeatureKey,
} from '@/src/components/three/HeartAnatomy3D';
import {
  CHEST_PAIN_LABELS,
  computePearson,
  getHeartDataset,
  HeartRecord,
  parseHeartCsvRows,
} from '@/src/lib/heartDataset';
import { parseUploadedSpreadsheet } from '@/src/lib/spreadsheetParser';

type NumericAttr = 'age' | 'trestbps' | 'chol' | 'thalach' | 'oldpeak';

const FEATURE_META: Record<
  HeartFeatureKey,
  {
    title: string;
    unit: string;
    description: string;
    edaPattern: string;
  }
> = {
  thalach: {
    title: 'Maximum Heart Rate Achieved (thalach)',
    unit: 'bpm',
    description:
      'Peak cardiac rate recorded during controlled exercise stress evaluation.',
    edaPattern:
      'Exhibits an expected inverse correlation with age and clear separation across observed dataset cohorts.',
  },
  oldpeak: {
    title: 'Exercise-Induced ST Depression (oldpeak)',
    unit: 'mm',
    description:
      'ST-segment depression induced by exercise relative to resting baseline.',
    edaPattern:
      'Displays pronounced right-skew, with higher readings concentrated above the 1.5 mm quartile.',
  },
  trestbps: {
    title: 'Resting Blood Pressure (trestbps)',
    unit: 'mm Hg',
    description:
      'Resting systolic arterial blood pressure measured upon clinical admission.',
    edaPattern:
      'Clusters around 120–140 mm Hg across all age brackets with mild upward drift by age.',
  },
  age: {
    title: 'Patient Age (age)',
    unit: 'years',
    description:
      'Chronological age distribution across the 303-record clinical dataset.',
    edaPattern:
      'Spans 29 to 77 years with interquartile range centered between 47 and 61 years.',
  },
  chol: {
    title: 'Serum Cholesterol (chol)',
    unit: 'mg/dl',
    description:
      'Total serum cholesterol concentration measured in milligrams per deciliter.',
    edaPattern:
      'Broad spread between 180 and 300 mg/dl with upper-tail outliers visible in the distribution.',
  },
  cp: {
    title: 'Chest Pain Category (cp)',
    unit: 'category (0–3)',
    description:
      'Recorded symptom classification across four discrete clinical categories (0–3).',
    edaPattern:
      'Categorical grouping shows sharp frequency shifts between Typical Angina (0) and Non-Anginal (2).',
  },
};

const MATRIX_COLS: Array<{ key: keyof HeartRecord; label: string }> = [
  { key: 'age', label: 'age' },
  { key: 'sex', label: 'sex' },
  { key: 'cp', label: 'cp' },
  { key: 'trestbps', label: 'trestbps' },
  { key: 'chol', label: 'chol' },
  { key: 'thalach', label: 'thalach' },
  { key: 'exang', label: 'exang' },
  { key: 'oldpeak', label: 'oldpeak' },
  { key: 'target', label: 'cohort' },
];

export function HeartAnalysisDemo({ compact = false }: { compact?: boolean }) {
  const defaultRecords = useMemo(() => getHeartDataset(), []);
  const [customRecords, setCustomRecords] = useState<HeartRecord[] | null>(null);
  const [uploadName, setUploadName] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  const records = customRecords ?? defaultRecords;

  const [selectedFeature, setSelectedFeature] = useState<HeartFeatureKey>('thalach');
  const [sexFilter, setSexFilter] = useState<'all' | '1' | '0'>('all');
  const [cpFilter, setCpFilter] = useState<string>('all');
  const [maxAge, setMaxAge] = useState<number>(77);
  const [scatterX, setScatterX] = useState<NumericAttr>('age');
  const [scatterY, setScatterY] = useState<NumericAttr>('thalach');

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr(null);
    try {
      const parsed = await parseUploadedSpreadsheet(file);
      const { records: nextRows } = parseHeartCsvRows(parsed.rows);
      if (nextRows.length < 5) {
        throw new Error('CSV must contain at least 5 numeric rows (age, chol, trestbps, thalach).');
      }
      setCustomRecords(nextRows);
      setUploadName(file.name);
      const topAge = Math.max(...nextRows.map((r) => r.age), 77);
      setMaxAge(topAge);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Unable to parse heart dataset CSV.');
    }
    e.target.value = '';
  };

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (sexFilter !== 'all' && String(r.sex) !== sexFilter) return false;
      if (cpFilter !== 'all' && String(r.cp) !== cpFilter) return false;
      if (r.age > maxAge) return false;
      return true;
    });
  }, [records, sexFilter, cpFilter, maxAge]);

  const summary = useMemo(() => {
    const n = filtered.length || 1;
    const mean = (fn: (r: HeartRecord) => number) =>
      filtered.reduce((s, r) => s + fn(r), 0) / n;
    return {
      count: filtered.length,
      meanAge: mean((r) => r.age).toFixed(1),
      meanChol: mean((r) => r.chol).toFixed(0),
      meanBp: mean((r) => r.trestbps).toFixed(0),
      meanHr: mean((r) => r.thalach).toFixed(0),
      meanOldpeak: mean((r) => r.oldpeak).toFixed(2),
      cohort1Pct: Math.round((filtered.filter((r) => r.target === 1).length / n) * 100),
      malePct: Math.round((filtered.filter((r) => r.sex === 1).length / n) * 100),
    };
  }, [filtered]);

  // Distribution Bins (12 bins for 3D radial telemetry & 2D histogram)
  const distribution = useMemo(() => {
    if (selectedFeature === 'cp') {
      const counts = [0, 1, 2, 3].map((cat) => {
        const sub = filtered.filter((r) => r.cp === cat);
        return {
          label: CHEST_PAIN_LABELS[cat].split(' (')[0],
          total: sub.length,
          c1: sub.filter((r) => r.target === 1).length,
          c0: sub.filter((r) => r.target === 0).length,
        };
      });
      const maxC = Math.max(1, ...counts.map((c) => c.total));
      // Expand 4 categories to 12 bins cleanly for 3D radial bar ring
      const radial12 = Array.from({ length: 12 }, (_, idx) => {
        const src = counts[idx % 4];
        return src.total / maxC;
      });
      return {
        isCategorical: true as const,
        bins: counts,
        maxC,
        radial12,
        min: 0,
        median: 1,
        mean: Number((filtered.reduce((s, r) => s + r.cp, 0) / Math.max(1, filtered.length)).toFixed(2)),
        max: 3,
      };
    }

    const vals = filtered.map((r) => Number(r[selectedFeature]));
    const sorted = [...vals].sort((a, b) => a - b);
    const min = sorted[0] ?? 0;
    const max = sorted[sorted.length - 1] ?? 1;
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const mean = Number((vals.reduce((s, v) => s + v, 0) / Math.max(1, vals.length)).toFixed(1));
    const binCount = 12;
    const step = (max - min || 1) / binCount;

    const bins = Array.from({ length: binCount }, (_, idx) => {
      const lo = min + idx * step;
      const hi = idx === binCount - 1 ? max + 0.01 : min + (idx + 1) * step;
      const sub = filtered.filter((r) => {
        const v = Number(r[selectedFeature]);
        return v >= lo && v < hi;
      });
      return {
        label: `${selectedFeature === 'oldpeak' ? lo.toFixed(1) : Math.round(lo)}`,
        total: sub.length,
        c1: sub.filter((r) => r.target === 1).length,
        c0: sub.filter((r) => r.target === 0).length,
      };
    });
    const maxC = Math.max(1, ...bins.map((b) => b.total));
    const radial12 = bins.map((b) => b.total / maxC);

    return {
      isCategorical: false as const,
      bins,
      maxC,
      radial12,
      min,
      median,
      mean,
      max,
    };
  }, [filtered, selectedFeature]);

  // 9x9 Pearson Correlation Matrix
  const corrMatrix = useMemo(() => {
    const vectors = MATRIX_COLS.map((c) => filtered.map((r) => Number(r[c.key])));
    return MATRIX_COLS.map((_, i) =>
      MATRIX_COLS.map((__, j) => computePearson(vectors[i], vectors[j]))
    );
  }, [filtered]);

  // Correlation vector relative to selectedFeature for 3D correlation filaments
  const featureCorrelations = useMemo(() => {
    const keys: HeartFeatureKey[] = ['age', 'chol', 'trestbps', 'thalach', 'oldpeak', 'cp'];
    const baseVec = filtered.map((r) => Number(r[selectedFeature]));
    const out = {} as Record<HeartFeatureKey, number>;
    keys.forEach((k) => {
      const vec = filtered.map((r) => Number(r[k]));
      out[k] = computePearson(baseVec, vec);
    });
    return out;
  }, [filtered, selectedFeature]);

  // 3D Scatter Point Samples around the heart
  const scatter3D: Heart3DPointSample[] = useMemo(() => {
    return filtered.slice(0, 80).map((r) => ({
      xNorm: ((r.age - 53) / 24),
      yNorm: ((r.thalach - 145) / 55),
      zNorm: ((r.chol - 245) / 110),
      cohort: r.target,
    }));
  }, [filtered]);

  // 2D Scatter bounds
  const scatterMeta = useMemo(() => {
    const xs = filtered.map((r) => r[scatterX]);
    const ys = filtered.map((r) => r[scatterY]);
    const minX = Math.min(...xs, 0);
    const maxX = Math.max(...xs, 1);
    const minY = Math.min(...ys, 0);
    const maxY = Math.max(...ys, 1);
    const rVal = computePearson(xs, ys);
    return { minX, maxX, minY, maxY, rVal };
  }, [filtered, scatterX, scatterY]);

  const activeMeta = FEATURE_META[selectedFeature];

  return (
    <div className="border border-white/15 bg-[#09090A]">
      {/* Top Bar + Filters + CSV Upload */}
      <div className="p-4 sm:p-5 border-b border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
            Clinical Exploratory Data Analysis · {records.length} Patient Records (
            {uploadName ?? 'UCI Structure Sample'})
          </div>
          <div className="text-xs text-zinc-500">
            3D Anatomical Specimen &amp; Live Statistical Field · Descriptive statistics only —
            not a medical diagnostic tool
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sexFilter}
            onChange={(e) => setSexFilter(e.target.value as 'all' | '1' | '0')}
            aria-label="Filter by gender"
            className="px-2.5 py-1.5 text-xs font-mono bg-[#050505] border border-white/20 text-zinc-200"
          >
            <option value="all">Sex: All ({records.length})</option>
            <option value="1">Male (1)</option>
            <option value="0">Female (0)</option>
          </select>

          <select
            value={cpFilter}
            onChange={(e) => setCpFilter(e.target.value)}
            aria-label="Filter by chest pain category"
            className="px-2.5 py-1.5 text-xs font-mono bg-[#050505] border border-white/20 text-zinc-200"
          >
            <option value="all">Chest Pain: All (0–3)</option>
            {[0, 1, 2, 3].map((cp) => (
              <option key={cp} value={String(cp)}>
                {CHEST_PAIN_LABELS[cp]}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-mono border border-white/20 bg-[#050505] text-zinc-300">
            <span>Age ≤ {maxAge}</span>
            <input
              type="range"
              min={38}
              max={85}
              value={maxAge}
              onChange={(e) => setMaxAge(Number(e.target.value))}
              className="w-20 accent-white cursor-pointer"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase border border-white/20 text-zinc-300 hover:text-white hover:border-white cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload CSV</span>
            <input
              type="file"
              accept=".csv,.tsv,.xlsx,.json"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>

          {customRecords && (
            <button
              type="button"
              onClick={() => {
                setCustomRecords(null);
                setUploadName(null);
                setMaxAge(77);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono border border-white/20 text-zinc-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore 303 Sample</span>
            </button>
          )}
        </div>
      </div>

      {uploadErr && (
        <div className="px-4 py-2 border-b border-white/15 bg-white/10 text-xs text-white">
          {uploadErr}
        </div>
      )}

      {/* Feature Selector Bar synced with 3D Anatomical Heart & 3D Orbiting Feature Nodes */}
      <div className="px-4 sm:px-5 py-3 border-b border-white/12 bg-[#070708] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono uppercase text-zinc-500 mr-1">
            Explore Attribute:
          </span>
          {(
            [
              ['thalach', 'Max Heart Rate'],
              ['age', 'Age'],
              ['chol', 'Cholesterol'],
              ['trestbps', 'Resting BP'],
              ['oldpeak', 'ST Depression'],
              ['cp', 'Chest Pain'],
            ] as Array<[HeartFeatureKey, string]>
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSelectedFeature(k)}
              className={`px-2.5 py-1 text-[11px] font-mono border cursor-pointer transition-colors ${
                selectedFeature === k
                  ? 'bg-white text-black border-white font-medium'
                  : 'border-white/15 text-zinc-300 hover:border-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="text-[11px] font-mono text-zinc-400">
          Filtered Subset: <span className="text-white tabular-nums">{summary.count}</span> rows ·{' '}
          Male <span className="tabular-nums">{summary.malePct}%</span> · Cohort 1{' '}
          <span className="tabular-nums">{summary.cohort1Pct}%</span>
        </div>
      </div>

      {/* Main Split: Interactive 3D Anatomical Heart & Surrounding Data Field + Feature Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-white/12">
        <div
          className={`lg:col-span-7 relative border-b lg:border-b-0 lg:border-r border-white/12 ${
            compact ? 'h-[390px] sm:h-[430px]' : 'h-[470px] sm:h-[530px]'
          }`}
        >
          <HeartAnatomy3D
            selectedFeature={selectedFeature}
            histogramBins={distribution.radial12}
            featureCorrelations={featureCorrelations}
            scatterSamples={scatter3D}
            pulseRateBpm={Number(summary.meanHr) || 72}
            onSelectFeature={(k) => setSelectedFeature(k)}
          />

          <div className="pointer-events-none absolute top-3 left-3 bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-[11px] font-mono text-zinc-300">
            Drag to rotate · Scroll to zoom · Click anatomical pins or orbiting 3D feature nodes
          </div>

          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="bg-[#050505]/85 border border-white/15 px-3 py-1.5 text-zinc-200">
              3D Ring Height = Active Distribution ({selectedFeature}) · Filaments = |Pearson r|
            </div>
          </div>
        </div>

        {/* Active Feature Distribution & Exploratory Summary */}
        <div className="lg:col-span-5 p-4 sm:p-5 bg-[#08080A] space-y-4">
          <div className="border-b border-white/12 pb-3 space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500">
              Selected Feature Exploration
            </div>
            <h3 className="font-editorial text-2xl text-white">{activeMeta.title}</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">{activeMeta.description}</p>
          </div>

          {/* Quartile / Descriptive Stats */}
          <div className="grid grid-cols-4 gap-2 text-xs font-mono">
            <div className="border border-white/12 p-2.5 bg-[#050505]">
              <div className="text-[10px] text-zinc-500 uppercase">Min</div>
              <div className="text-white tabular-nums mt-0.5">{distribution.min}</div>
            </div>
            <div className="border border-white/12 p-2.5 bg-[#050505]">
              <div className="text-[10px] text-zinc-500 uppercase">Median</div>
              <div className="text-white tabular-nums mt-0.5">{distribution.median}</div>
            </div>
            <div className="border border-white/12 p-2.5 bg-[#050505]">
              <div className="text-[10px] text-zinc-500 uppercase">Mean</div>
              <div className="text-white tabular-nums mt-0.5">{distribution.mean}</div>
            </div>
            <div className="border border-white/12 p-2.5 bg-[#050505]">
              <div className="text-[10px] text-zinc-500 uppercase">Max</div>
              <div className="text-white tabular-nums mt-0.5">{distribution.max}</div>
            </div>
          </div>

          {/* Feature Distribution Histogram */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>Frequency Distribution ({activeMeta.unit})</span>
              <span>White = Cohort 1 · Grey = Cohort 0</span>
            </div>
            <div className="h-[155px] border border-white/12 bg-[#050505] p-3 flex items-end gap-1.5">
              {distribution.bins.map((b, i) => {
                const h1 = Math.round((b.c1 / distribution.maxC) * 100);
                const h0 = Math.round((b.c0 / distribution.maxC) * 100);
                return (
                  <div
                    key={i}
                    title={`${b.label}: Total ${b.total} (Cohort 1: ${b.c1}, Cohort 0: ${b.c0})`}
                    className="flex-1 flex flex-col items-center justify-end h-full gap-0.5"
                  >
                    <div className="w-full flex items-end gap-px h-full">
                      <div
                        style={{ height: `${Math.max(4, h1)}%` }}
                        className="flex-1 bg-white transition-all"
                      />
                      <div
                        style={{ height: `${Math.max(4, h0)}%` }}
                        className="flex-1 bg-zinc-600 transition-all"
                      />
                    </div>
                    <span className="text-[9px] font-mono text-zinc-500 truncate max-w-full">
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Empirical Pattern Finding */}
          <div className="border border-white/12 bg-[#0C0C0E] p-3 space-y-1">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Observed Dataset Finding
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">{activeMeta.edaPattern}</p>
          </div>
        </div>
      </div>

      {/* Bottom Half: Interactive 9x9 Pearson Correlation Heatmap + Bivariate Scatter + Educational Note */}
      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#070708]">
        {/* Interactive Correlation Matrix */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
              9×9 Pearson Correlation Matrix (Click cell to compare pair)
            </span>
            <span className="text-[11px] font-mono text-zinc-500">
              Brighter = stronger |r|
            </span>
          </div>

          <div className="overflow-x-auto border border-white/12 bg-[#050505] p-2">
            <table className="w-full text-center text-[10px] font-mono border-collapse">
              <thead>
                <tr>
                  <th className="p-1 text-left text-zinc-500" />
                  {MATRIX_COLS.map((c) => (
                    <th key={c.key} className="p-1 text-zinc-400 font-normal">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX_COLS.map((rowCol, rIdx) => (
                  <tr key={rowCol.key}>
                    <td className="p-1 text-left text-zinc-400 pr-2">{rowCol.label}</td>
                    {MATRIX_COLS.map((colCol, cIdx) => {
                      const val = corrMatrix[rIdx][cIdx];
                      const absV = Math.abs(val);
                      const isDiag = rIdx === cIdx;
                      const numericKeys: NumericAttr[] = [
                        'age',
                        'trestbps',
                        'chol',
                        'thalach',
                        'oldpeak',
                      ];
                      const clickable =
                        !isDiag &&
                        numericKeys.includes(rowCol.key as NumericAttr) &&
                        numericKeys.includes(colCol.key as NumericAttr);

                      const bgAlpha = isDiag ? 0.9 : 0.08 + absV * 0.65;
                      return (
                        <td
                          key={colCol.key}
                          onClick={() => {
                            if (clickable) {
                              setScatterX(rowCol.key as NumericAttr);
                              setScatterY(colCol.key as NumericAttr);
                              setSelectedFeature(rowCol.key as HeartFeatureKey);
                            }
                          }}
                          style={{
                            backgroundColor: `rgba(255, 255, 255, ${bgAlpha.toFixed(2)})`,
                            color: bgAlpha > 0.45 ? '#050505' : '#e4e4e7',
                          }}
                          className={`p-1.5 border border-[#050505] tabular-nums ${
                            clickable ? 'cursor-pointer hover:outline hover:outline-white' : ''
                          }`}
                        >
                          {val.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bivariate Scatter Plot & Understanding the Data */}
        <div className="lg:col-span-5 space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
                Bivariate Scatter (r = {scatterMeta.rVal})
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                <select
                  value={scatterX}
                  onChange={(e) => setScatterX(e.target.value as NumericAttr)}
                  aria-label="Scatter X attribute"
                  className="px-2 py-1 bg-[#050505] border border-white/20 text-zinc-200"
                >
                  <option value="age">X: age</option>
                  <option value="trestbps">X: trestbps</option>
                  <option value="chol">X: chol</option>
                  <option value="thalach">X: thalach</option>
                  <option value="oldpeak">X: oldpeak</option>
                </select>
                <select
                  value={scatterY}
                  onChange={(e) => setScatterY(e.target.value as NumericAttr)}
                  aria-label="Scatter Y attribute"
                  className="px-2 py-1 bg-[#050505] border border-white/20 text-zinc-200"
                >
                  <option value="thalach">Y: thalach</option>
                  <option value="age">Y: age</option>
                  <option value="trestbps">Y: trestbps</option>
                  <option value="chol">Y: chol</option>
                  <option value="oldpeak">Y: oldpeak</option>
                </select>
              </div>
            </div>

            <div className="border border-white/12 bg-[#050505] p-3">
              <svg viewBox="0 0 320 150" className="w-full h-[145px]">
                <line x1="28" y1="128" x2="306" y2="128" stroke="rgba(255,255,255,0.2)" />
                <line x1="28" y1="12" x2="28" y2="128" stroke="rgba(255,255,255,0.2)" />
                {filtered.slice(0, 180).map((r) => {
                  const nx =
                    (r[scatterX] - scatterMeta.minX) /
                    Math.max(0.01, scatterMeta.maxX - scatterMeta.minX);
                  const ny =
                    (r[scatterY] - scatterMeta.minY) /
                    Math.max(0.01, scatterMeta.maxY - scatterMeta.minY);
                  const cx = 34 + nx * 265;
                  const cy = 122 - ny * 102;
                  return (
                    <circle
                      key={r.id}
                      cx={cx}
                      cy={cy}
                      r={2.3}
                      fill={r.target === 1 ? '#ffffff' : '#71717a'}
                      fillOpacity={r.target === 1 ? 0.85 : 0.6}
                    />
                  );
                })}
              </svg>
            </div>
          </div>

          <div className="border border-white/12 bg-[#050505] p-3.5 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              Understanding the Data · Scientific Scope Notice
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              This interactive study inspects descriptive distributions and bivariate Pearson
              correlations within the 303-record clinical dataset (or your uploaded CSV). It is
              strictly an educational data exploration workbench—not a medical diagnostic tool—and
              intentionally presents zero fabricated clinical conclusions or predictive accuracy
              claims.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
