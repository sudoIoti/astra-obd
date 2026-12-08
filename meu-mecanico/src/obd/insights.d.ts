export interface Insight { level: 'ok' | 'info' | 'warn' | 'danger'; title: string; detail: string }
export const CAUSES: Record<string, string[]>;
export function analyze(values?: Record<string, number>, dtcs?: { stored: string[]; pending: string[] } | null): Insight[];
