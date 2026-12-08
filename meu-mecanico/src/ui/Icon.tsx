import {
  Droplet, Funnel, Wind, Fuel, Fan, Zap, Cable, Cog, RefreshCw, Thermometer, Disc, Octagon, Crosshair, RotateCw, CircleDot,
  BatteryCharging, Sparkles, Snowflake, MoveVertical, Settings, ClipboardList, Wrench, Landmark, Shield, TriangleAlert,
  SquareParking, Route, Package, Banknote, Ellipsis, FileCheck, IdCard, File, type LucideProps,
} from 'lucide-react';
import type { ComponentType } from 'react';

const MAP: Record<string, ComponentType<LucideProps>> = {
  droplet: Droplet, filter: Funnel, wind: Wind, fuel: Fuel, fan: Fan, zap: Zap, cable: Cable, cog: Cog, refresh: RefreshCw,
  thermometer: Thermometer, disc: Disc, octagon: Octagon, crosshair: Crosshair, rotate: RotateCw, 'circle-dot': CircleDot,
  battery: BatteryCharging, sparkles: Sparkles, snowflake: Snowflake, 'arrows-v': MoveVertical, settings: Settings,
  clipboard: ClipboardList, wrench: Wrench, landmark: Landmark, shield: Shield, alert: TriangleAlert, parking: SquareParking,
  road: Route, package: Package, banknote: Banknote, more: Ellipsis, 'file-check': FileCheck, 'id-card': IdCard, file: File,
};

export function Icon({ name, ...rest }: { name: string } & LucideProps) {
  const C = MAP[name] ?? Wrench;
  return <C strokeWidth={2} {...rest} />;
}
