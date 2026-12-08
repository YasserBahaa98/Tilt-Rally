// Freeing a race's GPU resources when it ends. Things built once and reused by every race
// (shared materials, canvas textures, cached geometry) are marked shared() and kept.
import type * as THREE from 'three';

/** Mark a resource as shared between races, so disposeTree() leaves it alone. Returns it. */
export function shared<T extends { userData: Record<string, unknown> }>(r: T): T {
  r.userData.shared = true;
  return r;
}

const own = (r: { userData: Record<string, unknown> } | null | undefined) => !!r && !r.userData.shared;

/** Dispose every non-shared geometry, material and material texture under root. */
export function disposeTree(root: THREE.Object3D) {
  const seen = new Set<object>();
  const drop = (r: { dispose(): void; userData: Record<string, unknown> } | null | undefined) => {
    if (!own(r) || seen.has(r!)) return;
    seen.add(r!);
    r!.dispose();
  };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); // frees its instance buffers on the GPU
    drop(m.geometry);
    for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) {
      if (!own(mat)) continue;
      for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) drop(v as THREE.Texture);
      const u = (mat as THREE.ShaderMaterial).uniforms;
      if (u) for (const x of Object.values(u)) if ((x.value as THREE.Texture)?.isTexture) drop(x.value as THREE.Texture);
      drop(mat);
    }
  });
}
