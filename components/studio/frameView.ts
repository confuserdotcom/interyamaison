/**
 * The room camera's lens and framing in one place: the lens follows the view's shape
 * (lib/closeup.ts lensFov), and on a phone the picture moves up above the bottom controls
 * (lib/camera.ts frameAbove, CON-63). The photo export draws without the controls, so it asks
 * for the plain lens (`plain`) and puts the framing back afterwards (`applyFrame`). At the far end
 * of the zoom the lens is wider (lib/camera.ts widen), in the view and in the photo alike.
 */
import * as THREE from "three";
import { frameAbove } from "@/lib/camera";
import { lensFov } from "@/lib/closeup";

type Frame = { fov: number; covered: number; wide: number };

const frameOf = (camera: THREE.Camera): Frame | undefined => camera.userData.frame as Frame | undefined;

/** the lens and framing for a view `width` × `height` px whose bottom `covered` px sit under controls */
export function applyFrame(camera: THREE.Camera, width: number, height: number, covered = frameOf(camera)?.covered ?? 0, wide = frameOf(camera)?.wide ?? 1): boolean {
  if (!(camera instanceof THREE.PerspectiveCamera)) return false;
  const usual = lensFov(width / Math.max(1, height));
  const base = (2 * Math.atan(wide * Math.tan((usual * Math.PI) / 360)) * 180) / Math.PI;
  const { zoom, shift } = frameAbove(height, covered);
  const fov = (2 * Math.atan(zoom * Math.tan((base * Math.PI) / 360)) * 180) / Math.PI;
  const prev = frameOf(camera);
  const view = camera.view;
  const same = Math.abs(camera.fov - fov) < 0.01 && prev?.covered === covered
    && (shift === 0 ? !view?.enabled : !!view?.enabled && view.fullHeight === height && view.fullWidth === width && Math.abs(view.offsetY - shift) < 0.5);
  camera.userData.frame = { fov: base, covered, wide } satisfies Frame;
  if (same) return false;
  camera.fov = fov;
  if (shift === 0) camera.clearViewOffset();
  else camera.setViewOffset(width, height, 0, shift, width, height);
  camera.updateProjectionMatrix();
  return true;
}

/** the plain lens, no framing: for the exported photo, which has no controls over it */
export function plain(camera: THREE.Camera) {
  if (!(camera instanceof THREE.PerspectiveCamera)) return;
  const f = frameOf(camera);
  if (f) camera.fov = f.fov;
  camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
