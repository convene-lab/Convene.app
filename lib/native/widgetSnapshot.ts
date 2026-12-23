import { getIconSrc } from "../assets";
import { BANNER_CONFIGS, type BannerType, type TrackerState } from "../domain/types";

function banner(state: TrackerState, type: BannerType) {
  const stats = state.banners[type];
  const latest = stats?.lastFiveStar;
  return {
    pity: stats?.currentPity ?? 0,
    hard: BANNER_CONFIGS[type].hardPity,
    latest: latest
      ? { name: latest.name, pity: latest.pityNumber, icon: getIconSrc(latest).replace(/^\//, "") }
      : null,
  };
}

export function widgetSnapshot(state: TrackerState) {
  return {
    updatedAt: state.lastImported,
    resonator: banner(state, "featured_resonator"),
    weapon: banner(state, "featured_weapon"),
  };
}
