export const FAKE_DOOR_PACKAGE_IDS = [
  'mini_3',
  'standard_6',
  'convenienza_12',
] as const;

export type FakeDoorPackageId = (typeof FAKE_DOOR_PACKAGE_IDS)[number];

export const FAKE_DOOR_WAITLIST_SOURCES = [
  'modal',
  'post_generation',
  'exhausted',
] as const;

export type FakeDoorWaitlistSource =
  (typeof FAKE_DOOR_WAITLIST_SOURCES)[number];

export const FAKE_DOOR_TRIAL_MAX_GENERATIONS = 1;
export const FAKE_DOOR_DEFAULT_COOLDOWN_DAYS = 7;
export const FAKE_DOOR_DEFAULT_MAX_TRIALS_PER_IP = 2;
export const FAKE_DOOR_CONSENT_VERSION = '2026-12-fake-door-v1';
export const FAKE_DOOR_ADMIN_DEFAULT_LIMIT = 150;
export const FAKE_DOOR_ADMIN_MAX_LIMIT = 500;

export interface CreditPackageOption {
  id: FakeDoorPackageId;
  name: string;
  credits: number;
  priceCents: number;
  priceEur: number;
  priceLabel: string;
  unitPriceLabel: string;
  badge?: string;
  description: string;
}

export const CREDIT_PACKAGES: readonly CreditPackageOption[] = [
  {
    id: 'mini_3',
    name: 'Mini',
    credits: 3,
    priceCents: 190,
    priceEur: 1.9,
    priceLabel: '1,90 €',
    unitPriceLabel: '0,63 €/pagina',
    description: 'Per provare subito con poche foto',
  },
  {
    id: 'standard_6',
    name: 'Standard',
    credits: 6,
    priceCents: 290,
    priceEur: 2.9,
    priceLabel: '2,90 €',
    unitPriceLabel: '0,48 €/pagina',
    description: 'Ideale per un pomeriggio creativo',
  },
  {
    id: 'convenienza_12',
    name: 'Convenienza',
    credits: 12,
    priceCents: 490,
    priceEur: 4.9,
    priceLabel: '4,90 €',
    unitPriceLabel: '0,41 €/pagina',
    badge: 'Più scelto',
    description: 'Il miglior prezzo per pagina',
  },
] as const;

export function isFakeDoorPackageId(
  value: string
): value is FakeDoorPackageId {
  return (FAKE_DOOR_PACKAGE_IDS as readonly string[]).includes(value);
}

export function isFakeDoorWaitlistSource(
  value: string
): value is FakeDoorWaitlistSource {
  return (FAKE_DOOR_WAITLIST_SOURCES as readonly string[]).includes(value);
}

export function getCreditPackageById(
  id: FakeDoorPackageId
): CreditPackageOption {
  const found = CREDIT_PACKAGES.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Unknown credit package id: ${id}`);
  }
  return found;
}
