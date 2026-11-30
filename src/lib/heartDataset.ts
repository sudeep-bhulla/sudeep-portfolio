export interface HeartRecord {
  id: number;
  age: number;
  sex: 0 | 1; // 0 = Female, 1 = Male
  cp: 0 | 1 | 2 | 3; // Chest pain category
  trestbps: number; // Resting blood pressure (mm Hg)
  chol: number; // Serum cholesterol (mg/dl)
  thalach: number; // Maximum heart rate achieved (bpm)
  exang: 0 | 1; // Exercise induced angina
  oldpeak: number; // ST depression induced by exercise
  target: 0 | 1; // Dataset cohort label (0 / 1)
}

export const CHEST_PAIN_LABELS: Record<number, string> = {
  0: 'Typical Angina (0)',
  1: 'Atypical Angina (1)',
  2: 'Non-Anginal Pain (2)',
  3: 'Asymptomatic (3)',
};

function createSeededRand(seed = 30301) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function gaussianLike(rand: () => number, mean: number, std: number): number {
  const u = (rand() + rand() + rand() + rand() - 2) * 0.85;
  return mean + u * std;
}

let cachedHeart: HeartRecord[] | null = null;

// Generates 303 exploratory records matching the empirical distribution profile of the UCI Cleveland cohort
export function getHeartDataset(): HeartRecord[] {
  if (cachedHeart) return cachedHeart;

  const rand = createSeededRand(30399);
  const records: HeartRecord[] = [];

  for (let i = 1; i <= 303; i++) {
    // 165 Cohort 1, 138 Cohort 0
    const target: 0 | 1 = i <= 165 ? 1 : 0;
    const sex: 0 | 1 = rand() < (target === 1 ? 0.56 : 0.82) ? 1 : 0;

    const cpRoll = rand();
    const cp: 0 | 1 | 2 | 3 =
      target === 1
        ? cpRoll < 0.24
          ? 0
          : cpRoll < 0.49
          ? 1
          : cpRoll < 0.9
          ? 2
          : 3
        : cpRoll < 0.75
        ? 0
        : cpRoll < 0.82
        ? 1
        : cpRoll < 0.95
        ? 2
        : 3;

    const age = Math.round(
      Math.min(77, Math.max(29, gaussianLike(rand, target === 1 ? 52.5 : 56.6, 8.9)))
    );
    const trestbps = Math.round(
      Math.min(200, Math.max(94, gaussianLike(rand, target === 1 ? 129.3 : 134.4, 17.2)))
    );
    const chol = Math.round(
      Math.min(417, Math.max(126, gaussianLike(rand, target === 1 ? 242.2 : 251.1, 46.5)))
    );
    const thalach = Math.round(
      Math.min(202, Math.max(71, gaussianLike(rand, target === 1 ? 158.5 : 139.1, 21.5) - (age - 54) * 0.65))
    );
    const exang: 0 | 1 = rand() < (target === 1 ? 0.14 : 0.55) ? 1 : 0;
    const oldpeakRaw = Math.max(
      0,
      gaussianLike(rand, target === 1 ? 0.58 : 1.58, target === 1 ? 0.68 : 1.15)
    );
    const oldpeak = Number(Math.min(6.2, oldpeakRaw).toFixed(1));

    records.push({
      id: i,
      age,
      sex,
      cp,
      trestbps,
      chol,
      thalach,
      exang,
      oldpeak,
      target,
    });
  }

  cachedHeart = records;
  return cachedHeart;
}

export function computePearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  return den === 0 ? 0 : Number((num / den).toFixed(2));
}

export function parseHeartCsvRows(
  rows: Record<string, string>[]
): { records: HeartRecord[]; hasTarget: boolean } {
  const num = (r: Record<string, string>, keys: string[], fallback: number): number => {
    for (const k of keys) {
      const match = Object.keys(r).find((rk) => rk.toLowerCase().trim() === k);
      if (match !== undefined) {
        const v = Number(String(r[match]).replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(v)) return v;
      }
    }
    return fallback;
  };

  let hasTarget = false;
  const parsed: HeartRecord[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const age = num(r, ['age', 'patient_age'], NaN);
    const chol = num(r, ['chol', 'cholesterol', 'serum_chol'], NaN);
    const trestbps = num(r, ['trestbps', 'resting_bp', 'bp', 'rbp'], NaN);
    const thalach = num(r, ['thalach', 'max_hr', 'thalachh', 'max_heart_rate'], NaN);

    if (!Number.isFinite(age) && !Number.isFinite(chol) && !Number.isFinite(thalach)) {
      continue;
    }

    const sexRaw = Object.entries(r).find(([k]) =>
      /^(sex|gender)$/i.test(k.trim())
    )?.[1];
    const sex: 0 | 1 =
      sexRaw && /^(0|f|female|woman)$/i.test(sexRaw.trim()) ? 0 : 1;

    const cpNum = Math.min(3, Math.max(0, Math.round(num(r, ['cp', 'chest_pain', 'chestpain'], 0)))) as
      | 0
      | 1
      | 2
      | 3;
    const exang: 0 | 1 = num(r, ['exang', 'exercise_angina'], 0) > 0 ? 1 : 0;
    const oldpeak = Number(Math.max(0, num(r, ['oldpeak', 'st_depression'], 0.8)).toFixed(1));

    const tRaw = Object.entries(r).find(([k]) =>
      /^(target|condition|output|num|heart_disease|label)$/i.test(k.trim())
    )?.[1];
    let target: 0 | 1 = 0;
    if (tRaw !== undefined && tRaw.trim() !== '') {
      hasTarget = true;
      target = Number(tRaw) > 0 || /^(true|yes|positive)$/i.test(tRaw.trim()) ? 1 : 0;
    }

    parsed.push({
      id: parsed.length + 1,
      age: Number.isFinite(age) ? Math.round(age) : 54,
      sex,
      cp: cpNum,
      trestbps: Number.isFinite(trestbps) ? Math.round(trestbps) : 130,
      chol: Number.isFinite(chol) ? Math.round(chol) : 240,
      thalach: Number.isFinite(thalach) ? Math.round(thalach) : 150,
      exang,
      oldpeak,
      target,
    });
  }

  return { records: parsed, hasTarget };
}
