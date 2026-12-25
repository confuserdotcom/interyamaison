import { type SurfaceId, paint } from "@/lib/surfaceMaps";

/** paints the surfaces it is asked for, off the page's own thread, and hands the pixels over without copying them */
const worker = self as unknown as { onmessage: (e: MessageEvent<SurfaceId>) => void; postMessage: (m: unknown, t: Transferable[]) => void };
worker.onmessage = ({ data: id }) => {
  const p = paint(id);
  worker.postMessage({ id, p }, [p.color.buffer, p.rough.buffer, p.normal.buffer]);
};
