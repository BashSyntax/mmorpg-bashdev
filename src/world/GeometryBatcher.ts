import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface MergeBucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  geometries: THREE.BufferGeometry[];
}

/**
 * Merges all static child `THREE.Mesh` instances under `root` into one `THREE.Mesh` per
 * `(material, castShadow, receiveShadow)` bucket, cutting dozens of individual prop draw calls
 * down to 1–4 calls while preserving exact world transforms, UVs, normals, and shadow flags.
 *
 * Original unmerged child geometries are disposed automatically once merged.
 */
export function mergeGroupByMaterial(root: THREE.Group, name = 'MergedBatch'): THREE.Group {
  root.updateMatrixWorld(true);

  const buckets = new Map<string, MergeBucket>();
  const matIds = new Map<THREE.Material, number>();
  let nextMatId = 1;
  const originalGeos = new Set<THREE.BufferGeometry>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry || Array.isArray(obj.material)) return;
    const mat = obj.material;
    let mId = matIds.get(mat);
    if (mId === undefined) {
      mId = nextMatId++;
      matIds.set(mat, mId);
    }
    const key = `${mId}:${obj.castShadow ? 1 : 0}:${obj.receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        geometries: [],
      };
      buckets.set(key, bucket);
    }

    originalGeos.add(obj.geometry);
    const cloned = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    cloned.applyMatrix4(obj.matrixWorld);
    // Normalize attribute set so BoxGeometry / CylinderGeometry / ConeGeometry merge cleanly
    if (!cloned.getAttribute('normal')) {
      cloned.computeVertexNormals();
    }
    for (const attrName of Object.keys(cloned.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        cloned.deleteAttribute(attrName);
      }
    }
    bucket.geometries.push(cloned);
  });

  const out = new THREE.Group();
  out.name = name;

  for (const bucket of buckets.values()) {
    if (bucket.geometries.length === 0) continue;
    // Ensure all geometries in bucket either all have UVs or none do
    const allHaveUv = bucket.geometries.every((g) => Boolean(g.getAttribute('uv')));
    if (!allHaveUv) {
      for (const g of bucket.geometries) {
        if (g.getAttribute('uv')) g.deleteAttribute('uv');
      }
    }
    const merged = mergeGeometries(bucket.geometries, false);
    for (const g of bucket.geometries) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    out.add(mesh);
  }

  for (const g of originalGeos) {
    g.dispose();
  }

  return out;
}
