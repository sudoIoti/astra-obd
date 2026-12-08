import Dexie, { type EntityTable } from 'dexie';

export type FuelKind = 'gasolina' | 'etanol' | 'diesel' | 'gnv';

export interface Vehicle {
  id?: number;
  nickname: string;
  make: string;
  model: string;
  version: string;
  year: number;
  plate: string;
  color: string;
  fuel: 'flex' | 'gasolina' | 'etanol' | 'diesel';
  tankL: number;
  initialKm: number;
  photo?: string;
  createdAt: string;
}

export interface OdoReading { id?: number; vehicleId: number; date: string; km: number; source: 'manual' | 'obd' }

export interface Service {
  id?: number;
  vehicleId: number;
  date: string;
  km: number;
  items: string[];
  title?: string;
  cost: number;
  shop: string;
  notes: string;
  photos?: string[];
}

export interface FuelLog {
  id?: number;
  vehicleId: number;
  date: string;
  km: number;
  liters: number;
  pricePerL: number;
  total: number;
  fuel: FuelKind;
  full: boolean;
  station: string;
}

export interface Expense { id?: number; vehicleId: number; date: string; category: string; description: string; amount: number }

export interface CarDoc {
  id?: number;
  vehicleId: number;
  type: string;
  title: string;
  dueDate: string;
  amount: number;
  paid: boolean;
  paidAt?: string;
  repeatYearly: boolean;
  notes: string;
  photo?: string;
}

export interface Plan { id?: number; vehicleId: number; typeKey: string; everyKm: number; everyMonths: number; enabled: boolean }

export interface Reminder { id?: number; vehicleId: number; title: string; dueDate?: string; dueKm?: number; notes: string; done: boolean }

export interface Diag {
  id?: number;
  vehicleId: number;
  date: string;
  km?: number;
  stored: string[];
  pending: string[];
  cleared: boolean;
  protocol?: string;
  readings?: Record<string, number>;
  notes: string;
}

export interface Setting { key: string; value: unknown }

export const db = new Dexie('meu-mecanico') as Dexie & {
  vehicles: EntityTable<Vehicle, 'id'>;
  odometer: EntityTable<OdoReading, 'id'>;
  services: EntityTable<Service, 'id'>;
  fuel: EntityTable<FuelLog, 'id'>;
  expenses: EntityTable<Expense, 'id'>;
  docs: EntityTable<CarDoc, 'id'>;
  plans: EntityTable<Plan, 'id'>;
  reminders: EntityTable<Reminder, 'id'>;
  diags: EntityTable<Diag, 'id'>;
  settings: EntityTable<Setting, 'key'>;
};

db.version(1).stores({
  vehicles: '++id',
  odometer: '++id, vehicleId, date',
  services: '++id, vehicleId, date',
  fuel: '++id, vehicleId, date',
  expenses: '++id, vehicleId, date',
  docs: '++id, vehicleId, dueDate',
  plans: '++id, vehicleId, typeKey',
  reminders: '++id, vehicleId',
  diags: '++id, vehicleId, date',
  settings: 'key',
});

export const DATA_TABLES = ['vehicles', 'odometer', 'services', 'fuel', 'expenses', 'docs', 'plans', 'reminders', 'diags'] as const;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key);
  return (s?.value as T) ?? fallback;
}
export function setSetting(key: string, value: unknown) {
  return db.settings.put({ key, value });
}

/** Tudo de um veículo, para cálculos. */
export interface VehicleData {
  vehicle: Vehicle;
  odometer: OdoReading[];
  services: Service[];
  fuel: FuelLog[];
  expenses: Expense[];
  docs: CarDoc[];
  plans: Plan[];
  reminders: Reminder[];
  diags: Diag[];
}

export async function loadVehicleData(vehicleId: number): Promise<VehicleData | null> {
  const vehicle = await db.vehicles.get(vehicleId);
  if (!vehicle) return null;
  const by = <T>(name: string) => db.table(name).where('vehicleId').equals(vehicleId).toArray() as Promise<T[]>;
  const [odometer, services, fuel, expenses, docs, plans, reminders, diags] = await Promise.all([
    by<OdoReading>('odometer'), by<Service>('services'), by<FuelLog>('fuel'), by<Expense>('expenses'),
    by<CarDoc>('docs'), by<Plan>('plans'), by<Reminder>('reminders'), by<Diag>('diags'),
  ]);
  return { vehicle, odometer, services, fuel, expenses, docs, plans, reminders, diags };
}

export async function deleteVehicle(id: number) {
  await db.transaction('rw', DATA_TABLES.map((t) => db.table(t)), async () => {
    for (const t of DATA_TABLES) {
      if (t === 'vehicles') continue;
      await db.table(t).where('vehicleId').equals(id).delete();
    }
    await db.vehicles.delete(id);
  });
}
