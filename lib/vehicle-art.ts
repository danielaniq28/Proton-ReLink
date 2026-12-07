/**
 * Proton Vehicle Art & Image Resolution Helper
 * Provides curated authentic photographic assets and safe URL resolution
 * for Proton models (S70, X70, X50, etc.) across various colors.
 */

const NON_IMAGE_EXTENSIONS = /\.(zip|rar|7z|tar|gz|glb|gltf|obj|fbx|dae|bundle|pak|json|xml|txt|bin|html|htm|js|css)$/i;

export function isLikelyImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined" || trimmed === "--") return false;

  const cleanPath = trimmed.split("?")[0].split("#")[0];
  if (NON_IMAGE_EXTENSIONS.test(cleanPath)) return false;

  return /^(https?:\/\/|\/\/|\/)/i.test(trimmed);
}

export function buildVehicleImageProxyUrl(url: string): string {
  return `/api/vehicles/image?url=${encodeURIComponent(url.trim())}`;
}

export function getDefaultCarImage(carType?: string | null, colorName?: string | null): string | null {
  const model = (carType || "").toUpperCase();
  const color = (colorName || "").toLowerCase();

  if (model.includes("S70")) {
    if (color.includes("blue") || color.includes("marine")) {
      return "/vehicles/s70-blue.jpg";
    }
    // S70 Armour Silver (or default S70)
    return "/vehicles/s70-silver.jpg";
  }

  if (model.includes("X70")) {
    return "/vehicles/x70.jpg";
  }

  if (model.includes("X50")) {
    return "/vehicles/x50.jpg";
  }

  return null;
}

export function sanitizeCarImageUrl(url?: string | null): string | null {
  if (!isLikelyImageUrl(url)) return null;
  const trimmed = url!.trim();

  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }

  // Route insecure HTTP links through the authenticated server image proxy to prevent
  // browser mixed-content blocking across any CDN (Alibaba OSS, ECARX, ACO Tech, etc.)
  if (/^http:\/\//i.test(trimmed)) {
    return buildVehicleImageProxyUrl(trimmed);
  }

  return trimmed;
}
