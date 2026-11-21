export interface Span {
  start: number;
  end: number;
}

/**
 * Side-by-side columns for events that overlap in time: each event gets a
 * `lane`, and `lanes` is how many its cluster of overlapping events needs.
 */
export function assignLanes<T extends Span>(
  items: T[],
): (T & { lane: number; lanes: number })[] {
  const sorted = items.toSorted((a, b) => a.start - b.start || a.end - b.end);
  const placed: (T & { lane: number; lanes: number })[] = [];
  let cluster: (T & { lane: number; lanes: number })[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;

  const close = () => {
    for (const item of cluster) item.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.start >= clusterEnd) close();
    let lane = laneEnds.findIndex((end) => end <= item.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.end);
    } else {
      laneEnds[lane] = item.end;
    }
    const entry = { ...item, lane, lanes: 1 };
    cluster.push(entry);
    placed.push(entry);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  close();
  return placed;
}
