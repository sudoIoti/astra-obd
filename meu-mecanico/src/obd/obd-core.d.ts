/* eslint-disable @typescript-eslint/no-explicit-any */
export const PIDS: Record<number, { name: string; unit: string; max: number; decode: (a: number, b: number) => number }>;
export const ELM327: any;
export function parseDTCs(lines: string[], isCAN: boolean, modeByte?: number): string[];
export function decodePid(lines: string[], pid: number): number | null;
