/** Small shared helpers of the damage views. */
import { fmtNum } from '@/lib/format';

export const TYPE_LABEL = { physical: 'physical', magic: 'magic', true: 'true' } as const;
export const TOKEN_NAME: Record<string, string> = { A: 'Auto attack' };
export const dmg = (n: number) => fmtNum(n, 0);
