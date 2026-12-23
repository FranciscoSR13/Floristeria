export type CustomerReview = {
  id: number;
  name: string;
  rating: number;
  comment: string;
  image_url: string;
  florist_reply: string | null;
  created_at: string;
};

type StoredCustomerReview = Omit<CustomerReview, "image_url"> & {
  image_url: string | null;
  image_path: string | null;
};

export type CustomerReviewLike = {
  review_id: number;
};

export type SiteVisitorDevice = "mobile" | "desktop";

export type SiteVisitorCount = {
  visit_date: string;
  device_type: SiteVisitorDevice;
  visitor_count: number;
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

function requireConfig() {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("El formulario estará disponible cuando se conecte la base de datos de la floristería.");
  }
  return { url: supabaseUrl, key: supabaseAnonKey };
}

function publicHeaders(token?: string) {
  const { key } = requireConfig();
  return { apikey: key, Authorization: `Bearer ${token || key}` };
}

function getPublicReviewPhotoUrl(imagePath: string | null, legacyUrl: string | null, baseUrl: string) {
  const bucketPath = "/storage/v1/object/public/ramilletes-clientes/";
  const objectNamePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

  if (imagePath && objectNamePattern.test(imagePath)) {
    return `${baseUrl}${bucketPath}${encodeURIComponent(imagePath)}`;
  }

  try {
    const candidate = new URL(legacyUrl ?? "");
    const configuredOrigin = new URL(baseUrl).origin;
    const objectName = candidate.pathname.startsWith(bucketPath)
      ? candidate.pathname.slice(bucketPath.length)
      : "";
    if (candidate.origin === configuredOrigin && objectNamePattern.test(objectName) && !candidate.search && !candidate.hash) {
      return candidate.href;
    }
  } catch {
    // Fall through to the local placeholder if a stored URL is invalid.
  }

  return "/images/Gerberas.jpg";
}

async function readError(response: Response) {
  const body = await response.text();
  try {
    const parsed = JSON.parse(body) as { message?: string; error_description?: string; error?: string };
    return parsed.message || parsed.error_description || parsed.error || "No se pudo completar la solicitud.";
  } catch {
    return body || "No se pudo completar la solicitud.";
  }
}

export async function getCustomerReviews(): Promise<CustomerReview[]> {
  const { url } = requireConfig();
  const response = await fetch(`${url}/rest/v1/customer_reviews?select=*&order=created_at.desc`, {
    headers: publicHeaders(),
  });
  if (!response.ok) throw new Error(await readError(response));
  const rows = await response.json() as StoredCustomerReview[];
  return rows.map(({ image_path, image_url, ...review }) => ({
    ...review,
    image_url: getPublicReviewPhotoUrl(image_path, image_url, url),
  }));
}

export async function getCustomerReviewLikes(reviewIds: number[]): Promise<CustomerReviewLike[]> {
  const { url } = requireConfig();
  const ids = reviewIds.filter((id) => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return [];
  const response = await fetch(`${url}/rest/v1/customer_review_likes?select=review_id&review_id=in.(${ids.join(",")})`, {
    headers: publicHeaders(),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json() as Promise<CustomerReviewLike[]>;
}

export async function recordSiteVisitor(deviceType: SiteVisitorDevice): Promise<void> {
  const { url } = requireConfig();
  const response = await fetch(`${url}/rest/v1/rpc/record_site_visitor`, {
    method: "POST",
    headers: { ...publicHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ p_device_type: deviceType }),
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function getSiteVisitorCounts(token: string): Promise<SiteVisitorCount[]> {
  const { url } = requireConfig();
  const response = await fetch(`${url}/rest/v1/rpc/get_site_visitor_counts`, {
    method: "POST",
    headers: { ...publicHeaders(token), "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error(await readError(response));
  const rows = await response.json() as Array<Omit<SiteVisitorCount, "visitor_count"> & { visitor_count: number | string }>;
  return rows.map((row) => ({ ...row, visitor_count: Number(row.visitor_count) }));
}

export async function likeCustomerReview(reviewId: number, visitorId: string): Promise<boolean> {
  const { url } = requireConfig();
  const response = await fetch(`${url}/rest/v1/customer_review_likes?on_conflict=review_id,visitor_id&select=review_id`, {
    method: "POST",
    headers: {
      ...publicHeaders(),
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates,return=representation",
    },
    body: JSON.stringify({ review_id: reviewId, visitor_id: visitorId }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const rows = await response.json() as CustomerReviewLike[];
  return rows.length > 0;
}

export async function submitCustomerReview(input: {
  name: string;
  rating: number;
  comment: string;
  photo: File;
}): Promise<CustomerReview> {
  const { url } = requireConfig();
  const extByType: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const extension = extByType[input.photo.type];
  if (!extension) throw new Error("La foto debe estar en formato JPG, PNG o WEBP.");
  if (input.photo.size > 5 * 1024 * 1024) throw new Error("La foto debe pesar menos de 5 MB.");

  const objectPath = `${crypto.randomUUID()}.${extension}`;
  const upload = await fetch(`${url}/storage/v1/object/ramilletes-clientes/${objectPath}`, {
    method: "POST",
    headers: { ...publicHeaders(), "Content-Type": input.photo.type, "x-upsert": "false" },
    body: input.photo,
  });
  if (!upload.ok) throw new Error(await readError(upload));

  const response = await fetch(`${url}/rest/v1/customer_reviews?select=*`, {
    method: "POST",
    headers: { ...publicHeaders(), "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ name: input.name.trim(), rating: input.rating, comment: input.comment.trim(), image_path: objectPath }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const rows = await response.json() as StoredCustomerReview[];
  const { image_path, image_url, ...review } = rows[0];
  return { ...review, image_url: getPublicReviewPhotoUrl(image_path, image_url, url) };
}

export async function signInFlorist(email: string, password: string): Promise<string> {
  const { url, key } = requireConfig();
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const session = await response.json() as { access_token: string; user?: { app_metadata?: { role?: string } } };
  if (session.user?.app_metadata?.role !== "floristeria") throw new Error("Esta cuenta no tiene permisos para responder reseñas.");
  return session.access_token;
}

export async function replyToCustomerReview(id: number, reply: string, token: string): Promise<void> {
  const { url } = requireConfig();
  const response = await fetch(`${url}/rest/v1/customer_reviews?id=eq.${id}`, {
    method: "PATCH",
    headers: { ...publicHeaders(token), "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ florist_reply: reply.trim() }),
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function deleteCustomerReview(
  id: number,
  imageUrl: string,
  token: string,
): Promise<boolean> {
  const { url } = requireConfig();
  const response = await fetch(`${url}/rest/v1/customer_reviews?id=eq.${id}&select=id`, {
    method: "DELETE",
    headers: { ...publicHeaders(token), Prefer: "return=representation" },
  });
  if (!response.ok) throw new Error(await readError(response));

  const deletedRows = await response.json() as Array<{ id: number }>;
  if (deletedRows.length === 0) {
    throw new Error("No se pudo eliminar la rese\u00F1a. Comprueba los permisos de la cuenta.");
  }

  const objectName = new URL(imageUrl).pathname.split("/").filter(Boolean).pop();
  if (!objectName) return true;

  const photoResponse = await fetch(
    `${url}/storage/v1/object/ramilletes-clientes/${encodeURIComponent(objectName)}`,
    { method: "DELETE", headers: publicHeaders(token) },
  );
  return photoResponse.ok;
}
