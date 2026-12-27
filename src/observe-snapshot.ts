import { onSnapshot } from "firebase/firestore";
import { recordPerformance } from "./performance";

// Preserve SDK overloads. This wrapper observes the existing callbacks; it
// creates no additional listener, request or metadata subscription.
export const observeSnapshot: typeof onSnapshot = ((reference: unknown, ...args: unknown[]) => {
  const started = performance.now();
  const index = args.findIndex(value => typeof value === "function");
  if (import.meta.env.DEV && index >= 0) {
    const next = args[index] as (snapshot: unknown) => void;
    args[index] = (snapshot: { metadata: { fromCache: boolean }; docChanges?: () => unknown[]; exists?: () => boolean }) => {
      if (!snapshot.metadata.fromCache)
        recordPerformance("firestore:delivered-documents", started, snapshot.docChanges ? snapshot.docChanges().length : snapshot.exists?.() ? 1 : 0);
      next(snapshot);
    };
  }
  return (onSnapshot as (...values: any[]) => () => void)(reference, ...args);
}) as typeof onSnapshot;
