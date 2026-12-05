import type { ArenaFrameState } from "./ArenaFrameState";
import type { Arena3DView } from "./Arena3DView";

let view: Arena3DView | null = null;
let frameSeq = 0;

export function attachArena3DView(next: Arena3DView | null): void {
  view = next;
  frameSeq = 0;
}

export function getArena3DView(): Arena3DView | null {
  return view;
}

export function nextFrameSeq(): number {
  frameSeq += 1;
  return frameSeq;
}

export function publishArenaFrame(frame: ArenaFrameState): void {
  view?.pushFrame(frame);
}
