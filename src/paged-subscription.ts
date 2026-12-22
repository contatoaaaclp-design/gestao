type Stop = () => void;

// Each live page owns a stable ID cursor. A changed boundary invalidates its
// successors, so inserts/deletes cannot leave gaps between pages.
export function subscribePages<T extends { id: string }>(
  subscribe: (
    after: string,
    next: (rows: T[]) => void,
    fail: (error: Error) => void,
  ) => Stop,
  receive: (rows: T[], complete: boolean) => void,
  fail: (error: Error) => void,
  size = 100,
): Stop {
  const pages: { rows: T[]; boundary: string; ready: boolean; stop: Stop }[] =
    [];
  let disposed = false,
    failed = false;
  function trim(from: number) {
    pages.splice(from).forEach((page) => page.stop());
  }
  function start(after: string) {
    const page = {
      rows: [] as T[],
      boundary: "",
      ready: false,
      stop: (() => {}) as Stop,
    };
    pages.push(page);
    page.stop = subscribe(
      after,
      (rows) => {
        if (disposed || failed || !pages.includes(page)) return;
        const index = pages.indexOf(page);
        const boundary = rows.length === size ? rows.at(-1)!.id : "";
        page.rows = rows;
        page.ready = true;
        if (
          boundary !== page.boundary ||
          (!boundary && pages.length > index + 1)
        ) {
          trim(index + 1);
          page.boundary = boundary;
          if (boundary) start(boundary);
        }
        const all = new Map(
          pages.flatMap((p) => p.rows.map((row) => [row.id, row] as const)),
        );
        receive(
          [...all.values()],
          pages.every((p) => p.ready) && !pages.at(-1)?.boundary,
        );
      },
      (error) => {
        if (!disposed && !failed && pages.includes(page)) {
          failed = true;
          fail(error);
        }
      },
    );
  }
  start("");
  return () => {
    disposed = true;
    trim(0);
  };
}
