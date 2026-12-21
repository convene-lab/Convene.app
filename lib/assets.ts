import { Pull } from "./domain/types";

/**
 * Resolve a local icon path for a pull.
 * Returns "" when no local asset exists (caller should skip the <img>).
 */
export function getIconSrc(
  pull: Pick<Pull, "name" | "resourceType" | "resourceId">
): string {
  // Weapons: derive filename from resourceId.
  if (pull.resourceType !== "Resonator") {
    if (!pull.resourceId) return "";
    const id = Number(pull.resourceId);
    return `/IconWeapon/T_IconWeapon${id}_UI.webp`;
  }

  // Resonators: portraits named after the character with spaces → underscores
  // (e.g. "Xiangli Yao" → "head_Xiangli_Yao.webp").
  const slug = pull.name.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "");
  return `/IconRoleHead256/head_${slug}.webp`;
}

export type CurrencyKey =
  | "astrite"
  | "radiant-tide"
  | "forging-tide";

export function getCurrencyIconSrc(key: CurrencyKey): string {
  return `/Misc/currency/${key}.webp`;
}
