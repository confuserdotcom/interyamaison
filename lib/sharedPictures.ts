import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * A copy of a texture with its own repeat and turn, on the same pixels. three's own clone() marks
 * those pixels as changed, so each "light" copy sent the whole picture to the graphics card again.
 */
export function sharing<T extends THREE.Texture>(t: T): T {
  const sent = t.source.version, c = t.clone() as T;
  t.source.version = sent;
  return c;
}

/** pictures of the room files by their bytes, let go once no room uses them */
const seen = new Map<string, Promise<THREE.Texture["source"]> | WeakRef<THREE.Texture["source"]>>();

/**
 * The room files repeat each other: the same oak, linen and brass, packed again in each (774 pictures
 * in the 25 full sets, 240 different). A picture an earlier room already brought is neither decoded
 * nor sent to the graphics card again. The fingerprint is taken off the page's thread; without one
 * (a page that is not https) each file keeps its own, as before.
 */
export function sharePictures(loader: GLTFLoader): GLTFLoader {
  return loader.register((parser) => {
    const own = parser.loadImageSource.bind(parser);
    const defs = (parser.json as { images?: { bufferView?: number; mimeType?: string }[] }).images ?? [];
    const load = async (i: number, by: THREE.Loader): Promise<THREE.Texture> => {
      const view = defs[i]?.bufferView;
      if (view === undefined || !globalThis.crypto?.subtle || typeof WeakRef !== "function") return own(i, by) as Promise<THREE.Texture>;
      const bytes = await parser.getDependency("bufferView", view) as ArrayBuffer;
      const print = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).join();
      const known = seen.get(print), source = known instanceof WeakRef ? known.deref() : await known?.catch(() => undefined);
      if (source) {
        const t = new THREE.Texture();
        t.source = source;
        t.version++;
        t.userData.mimeType = defs[i].mimeType;
        return t;
      }
      const mine = own(i, by) as Promise<THREE.Texture>, coming = mine.then((t) => t.source);
      seen.set(print, coming);
      coming.then((s) => { seen.set(print, new WeakRef(s)); }, () => { seen.delete(print); });
      return mine;
    };
    parser.loadImageSource = load as typeof parser.loadImageSource;
    return { name: "INTERYA_shared_pictures" };
  });
}
