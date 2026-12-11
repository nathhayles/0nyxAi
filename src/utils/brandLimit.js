// GET /api/brands sends "unlimited" for the Unlimited Brands add-on.
export const parseBrandLimit = (limit) => (limit === "unlimited" ? Infinity : limit || 1);
