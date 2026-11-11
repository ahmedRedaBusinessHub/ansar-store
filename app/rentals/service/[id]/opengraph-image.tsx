import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fetchRentalService } from "@/lib/rental-data";
import { isUuid, type RentalServiceDetail } from "@/lib/rentals";

export const runtime = "nodejs";
export const alt = "Al Ansar facility rentals";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
// Cover imagery only: never prices or availability, which chat apps would cache for days.
export const revalidate = 3600;

const IMAGE_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_COVER_BYTES = 1_000_000;

/** The cover as a data URI, or null when it is missing, too big or in a format the renderer cannot draw. */
async function coverDataUri(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!IMAGE_TYPES.has(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_COVER_BYTES) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

async function crestDataUri(): Promise<string> {
  const svg = await readFile(path.join(process.cwd(), "public", "images", "crest.svg"));
  return `data:image/svg+xml;base64,${svg.toString("base64")}`;
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let service: RentalServiceDetail | null = null;
  if (isUuid(id)) {
    try { service = await fetchRentalService(id); } catch { service = null; }
  }
  const crest = await crestDataUri();
  const cover = await coverDataUri(service?.cover?.url);

  if (cover) {
    return new ImageResponse(
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
        <img src={cover} width={1200} height={510} style={{ width: "100%", height: 510, objectFit: "cover" }} />
        <div style={{ width: "100%", height: 120, display: "flex", alignItems: "center", justifyContent: "center", gap: 20, background: "#17533d" }}>
          <img src={crest} width={54} height={64} style={{ objectFit: "contain" }} />
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#e7d5ae" }}>AL ANSAR CLUB · FACILITY RENTALS</div>
        </div>
      </div>,
      size,
    );
  }

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#17533d", gap: 24 }}>
      <img src={crest} width={170} height={200} style={{ objectFit: "contain" }} />
      <div style={{ display: "flex", fontSize: 44, fontWeight: 700, color: "#e7d5ae", letterSpacing: 4 }}>AL ANSAR CLUB</div>
      <div style={{ display: "flex", fontSize: 30, color: "#ffffff" }}>FACILITY RENTALS</div>
    </div>,
    size,
  );
}
