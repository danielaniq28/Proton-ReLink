import { lookup } from "dns/promises";
import { isIP } from "net";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { isLikelyImageUrl } from "@/lib/vehicle-art";

export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === "::1" || normalized === "::" || normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }
  const v4 = normalized.startsWith("::ffff:") ? normalized.slice(7) : normalized;
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) {
    return isIP(normalized) === 6 ? false : true;
  }
  const [a, b] = v4.split(".").map(Number);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Unsupported protocol");
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
    throw new Error("Disallowed host");
  }
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error("Disallowed IP");
    return parsed;
  }
  const resolved = await lookup(host, { all: true });
  if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error("Disallowed resolved IP");
  }
  return parsed;
}

function sniffImageMime(bytes: Uint8Array, headerType: string | null): string | null {
  const ct = (headerType || "").split(";")[0].trim().toLowerCase();
  if (ct.startsWith("image/") && !ct.includes("svg+xml")) {
    return ct;
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return "image/gif";
  }
  return null;
}

async function fetchUpstreamImage(target: URL, accessToken: string): Promise<{ body: Uint8Array; mime: string } | null> {
  let current = target;
  for (let hop = 0; hop < 4; hop++) {
    const safeUrl = await assertSafePublicUrl(current.toString());
    const headers = new Headers();
    const host = safeUrl.hostname.toLowerCase();
    if ((host === "acotech.my" || host.endsWith(".acotech.my")) && accessToken && accessToken !== "demo") {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
    const res = await fetch(safeUrl.toString(), {
      headers,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return null;
      current = new URL(location, safeUrl);
      continue;
    }

    if (!res.ok) return null;
    const lenHeader = Number(res.headers.get("content-length") || "0");
    if (lenHeader > MAX_IMAGE_BYTES) return null;

    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) return null;

    const mime = sniffImageMime(buf, res.headers.get("content-type"));
    if (!mime) return null;
    return { body: buf, mime };
  }
  return null;
}

export async function GET(request: Request) {
  const session = await readSession();
  if (!session) {
    return NextResponse.json({ message: "Sign in required" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url")?.trim() || "";
  if (!rawUrl || !isLikelyImageUrl(rawUrl)) {
    return NextResponse.json({ message: "Invalid image URL" }, { status: 400 });
  }

  try {
    const parsed = await assertSafePublicUrl(rawUrl);
    let result = await fetchUpstreamImage(parsed, session.accessToken);

    // If an HTTP URL failed, try HTTPS on the same URL as fallback
    if (!result && parsed.protocol === "http:") {
      const httpsUrl = new URL(parsed.toString());
      httpsUrl.protocol = "https:";
      result = await fetchUpstreamImage(httpsUrl, session.accessToken);
    }

    if (!result) {
      return NextResponse.json({ message: "Vehicle image unavailable" }, { status: 404 });
    }

    return new NextResponse(Buffer.from(result.body), {
      status: 200,
      headers: {
        "Content-Type": result.mime,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ message: "Invalid or unreachable image URL" }, { status: 400 });
  }
}
