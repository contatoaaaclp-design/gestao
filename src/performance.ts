// Local diagnostics only. Counts delivered documents, never claims billed reads.
type Sample = { kind: string; ms: number; documents?: number };
const samples: Sample[] = [];
export function recordPerformance(kind: string, started: number, documents?: number) {
  if (!import.meta.env.DEV) return;
  const sample = { kind, ms: Math.round((performance.now() - started) * 10) / 10, ...(documents === undefined ? {} : { documents }) };
  samples.push(sample);
  if (samples.length > 300) samples.shift();
  console.debug("[farol:performance]", sample);
}
export const performanceSamples = () => [...samples];
