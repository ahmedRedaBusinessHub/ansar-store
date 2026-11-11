import { upstream, upstreamBody, UpstreamError, absoluteAssetUrl } from "./upstream";
import {
  isUuid,
  type RentalCategory,
  type RentalServiceListItem,
  type RentalServiceDetail,
  type RentalTerms,
} from "./rentals";

/**
 * Checks if facility rentals are enabled on the platform.
 * Returns false on any error or when disabled.
 */
export async function fetchRentalsEnabled(): Promise<boolean> {
  try {
    const raw = await upstreamBody<Record<string, unknown>>("/api/v2/app-config", {
      revalidate: 60,
    });
    if (!raw || typeof raw !== "object") return false;
    const data =
      "data" in raw && raw.data && typeof raw.data === "object"
        ? (raw.data as Record<string, unknown>)
        : raw;
    return data.rentals_enabled === true;
  } catch {
    return false;
  }
}

/**
 * Fetches all active rental categories in display order.
 */
export async function fetchRentalCategories(): Promise<RentalCategory[]> {
  const { data } = await upstream<RentalCategory[]>("/api/v2/rentals/categories", {
    revalidate: 60,
  });
  const list = Array.isArray(data) ? data : [];
  return list.map((cat) => ({
    ...cat,
    image_url: absoluteAssetUrl(cat.image_url) ?? cat.image_url,
  }));
}

/**
 * Fetches bookable rental services, optionally filtered by category or branch.
 */
export async function fetchRentalServices(
  params: { categoryId?: string; branchId?: string } = {},
): Promise<RentalServiceListItem[]> {
  const search = new URLSearchParams();
  if (params.categoryId) search.set("category_id", params.categoryId);
  if (params.branchId) search.set("branch_id", params.branchId);
  const query = search.toString() ? `?${search.toString()}` : "";

  const { data } = await upstream<RentalServiceListItem[]>(
    `/api/v2/rentals/services${query}`,
    { revalidate: 60 },
  );
  const list = Array.isArray(data) ? data : [];
  return list.map((svc) => ({
    ...svc,
    cover: svc.cover
      ? {
          ...svc.cover,
          url: absoluteAssetUrl(svc.cover.url) ?? svc.cover.url,
        }
      : null,
  }));
}

/**
 * Fetches full detail for a single rental service.
 * Returns null if id is not a UUID (without fetching) or if upstream returns 404/400.
 */
export async function fetchRentalService(id: string): Promise<RentalServiceDetail | null> {
  if (!isUuid(id)) return null;

  try {
    const { data } = await upstream<RentalServiceDetail>(
      `/api/v2/rentals/services/${id}`,
      { revalidate: 60 },
    );
    if (!data) return null;

    return {
      ...data,
      cover: data.cover
        ? {
            ...data.cover,
            url: absoluteAssetUrl(data.cover.url) ?? data.cover.url,
          }
        : null,
      images: (data.images ?? []).map((img) => ({
        ...img,
        url: absoluteAssetUrl(img.url) ?? img.url,
      })),
      categories: (data.categories ?? []).map((cat) => ({
        ...cat,
        image_url: absoluteAssetUrl(cat.image_url) ?? cat.image_url,
      })),
      addons: (data.addons ?? []).map((addon) => ({
        ...addon,
        image_url: absoluteAssetUrl(addon.image_url) ?? addon.image_url,
      })),
    };
  } catch (error) {
    if (error instanceof UpstreamError && (error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
}

/**
 * Fetches the current published rental terms.
 * Returns null on 404 (not published yet).
 */
export async function fetchRentalTerms(): Promise<RentalTerms | null> {
  try {
    const { data } = await upstream<RentalTerms>("/api/v2/rentals/terms", {
      revalidate: 60,
    });
    return data ?? null;
  } catch (error) {
    if (error instanceof UpstreamError && (error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
}
