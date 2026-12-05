import * as THREE from "three";

type CachedTexture = {
  texture: THREE.Texture;
  imageWidth: number;
  imageHeight: number;
  frameWidth?: number;
  frameHeight?: number;
};

const cache = new Map<string, CachedTexture>();

/** 2D image assets were removed. Procedural meshes do not sample these keys. */
export function getCachedTexture(_key: string): CachedTexture | null {
  return null;
}

export function preloadTexture(_key: string): Promise<CachedTexture | null> {
  return Promise.resolve(null);
}

export function preloadKnownAssets(): void {}

export function makeFrameTexture(
  _key: string,
  _frameIndex = 0
): THREE.Texture | null {
  return null;
}

export function disposeTextureCache(): void {
  for (const entry of cache.values()) {
    entry.texture.dispose();
  }
  cache.clear();
}
