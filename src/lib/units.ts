export type MassUnit = 'g' | 'kg';
export type VolumeUnit = 'ml' | 'L';
export type SupportedPackageUnit = MassUnit | VolumeUnit;

const MASS_TO_GRAMS: Record<string, number> = {
  g: 1,
  gr: 1,
  gram: 1,
  kg: 1000,
};

const VOLUME_TO_ML: Record<string, number> = {
  ml: 1,
  l: 1000,
  liter: 1000,
};

export function normalizePackageUnit(unit: string): SupportedPackageUnit | null {
  const lower = unit.trim().toLowerCase();
  if (lower in MASS_TO_GRAMS) {
    return lower === 'kg' ? 'kg' : 'g';
  }
  if (lower in VOLUME_TO_ML) {
    return lower === 'ml' ? 'ml' : 'L';
  }
  return null;
}

export function getCompatibleUnits(packageUnit: string | null): SupportedPackageUnit[] {
  if (!packageUnit) return [];
  const normalized = normalizePackageUnit(packageUnit);
  if (normalized === 'g' || normalized === 'kg') {
    return ['g', 'kg'];
  }
  if (normalized === 'ml' || normalized === 'L') {
    return ['ml', 'L'];
  }
  return [];
}

/**
 * Mengonversi nilai dari `fromUnit` ke `toUnit` secara akurat.
 * Melempar error jika terjadi konversi lintas dimensi (massa <-> volume).
 */
export function convertUnit(
  amount: number,
  fromUnit: string,
  toUnit: string
): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('Jumlah pemakaian harus berupa angka valid (>= 0).');
  }

  const fromNorm = fromUnit.trim().toLowerCase();
  const toNorm = toUnit.trim().toLowerCase();

  if (fromNorm === toNorm) {
    return amount;
  }

  const fromIsMass = fromNorm in MASS_TO_GRAMS;
  const toIsMass = toNorm in MASS_TO_GRAMS;
  const fromIsVol = fromNorm in VOLUME_TO_ML;
  const toIsVol = toNorm in VOLUME_TO_ML;

  if (fromIsMass && toIsMass) {
    const inGrams = amount * MASS_TO_GRAMS[fromNorm];
    return inGrams / MASS_TO_GRAMS[toNorm];
  }

  if (fromIsVol && toIsVol) {
    const inMl = amount * VOLUME_TO_ML[fromNorm];
    return inMl / VOLUME_TO_ML[toNorm];
  }

  throw new Error(
    `Konversi satuan tidak valid: tidak dapat mengonversi "${fromUnit}" ke "${toUnit}" (lintas dimensi massa/volume).`
  );
}
