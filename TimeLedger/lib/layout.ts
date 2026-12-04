/**
 * 时间轴布局：把时间上重叠的块并排摆放，而不是叠在一起。
 *
 * 同一簇（互相重叠的一组）里的块共用同一底色，并按"道"均分宽度，
 * 看起来像同一段时间被两个方块并排占住——而不是一张卡里堆几行。
 */

export interface TimedItem {
  id: string;
  /** 当日 00:00 起的毫秒偏移 */
  start: number;
  /** 结束偏移毫秒 */
  end: number;
}

export interface LanePlacement {
  /** 第几道（0 开始） */
  lane: number;
  /** 这一簇一共几道 */
  laneCount: number;
  /** 属于哪一簇（同簇共用底色） */
  clusterId: string;
}

export function computeLanes(items: TimedItem[]): Map<string, LanePlacement> {
  const placements = new Map<string, LanePlacement>();
  if (items.length === 0) return placements;

  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);

  let cluster: TimedItem[] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;
  let clusterIndex = 0;

  const flush = () => {
    if (cluster.length === 0) return;
    const clusterId = `c${clusterIndex}`;
    clusterIndex += 1;

    const laneEnds: number[] = [];
    const assigned = new Map<string, number>();

    for (const item of cluster) {
      let lane = laneEnds.findIndex((end) => end <= item.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.end);
      } else {
        laneEnds[lane] = item.end;
      }
      assigned.set(item.id, lane);
    }

    const laneCount = laneEnds.length;
    for (const item of cluster) {
      placements.set(item.id, {
        lane: assigned.get(item.id) ?? 0,
        laneCount,
        clusterId,
      });
    }
    cluster = [];
  };

  for (const item of sorted) {
    // 首尾相接算两件事，不算重叠
    if (item.start >= clusterEnd) {
      flush();
      clusterEnd = item.end;
    } else {
      clusterEnd = Math.max(clusterEnd, item.end);
    }
    cluster.push(item);
  }
  flush();

  return placements;
}
