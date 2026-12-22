package app.convene.core

enum class BannerType(
    val key: String,
    val label: String,
    val poolId: Int,
    val hardPity: Int = 80,
    val softPityStart: Int = 65,
    val has5050: Boolean = false,
    val hidden: Boolean = false,
    val isWeapon: Boolean = false,
) {
    FEATURED_RESONATOR("featured_resonator", "Featured Resonator", 1, has5050 = true),
    FEATURED_WEAPON("featured_weapon", "Featured Weapon", 2, isWeapon = true),
    STANDARD_RESONATOR("standard_resonator", "Standard Resonator", 3),
    STANDARD_WEAPON("standard_weapon", "Standard Weapon", 4, isWeapon = true),
    NOVICE("novice", "Novice Convene", 5, hardPity = 50, softPityStart = 40, hidden = true),
    BEGINNER_CHOICE("beginner_choice", "Beginner's Choice Convene", 6, hidden = true),
    GIVEBACK("giveback", "Giveback Event Convene", 7, hidden = true),
    NEW_VOYAGE_RESONATOR("new_voyage_resonator", "New Voyage Resonator Convene", 8, hidden = true),
    NEW_VOYAGE_WEAPON("new_voyage_weapon", "New Voyage Weapon Convene", 9, hidden = true, isWeapon = true),
    COLLAB_RESONATOR("collab_resonator", "Collab Resonator", 10, has5050 = true),
    COLLAB_WEAPON("collab_weapon", "Collab Weapon", 11, isWeapon = true),
    REVERB_RESONATOR("reverb_resonator", "Reverb Resonator", 12, has5050 = true),
    REVERB_WEAPON("reverb_weapon", "Reverb Weapon", 13, isWeapon = true);

    companion object {
        fun fromKey(key: String): BannerType? = entries.firstOrNull { it.key == key }
        fun fromPoolId(id: Int): BannerType? = entries.firstOrNull { it.poolId == id }
    }
}

/** Pulling one of these on a 50/50 banner is a loss. Update when the standard pool grows. */
val STANDARD_5STAR_NAMES = setOf("Verina", "Jianxin", "Calcharo", "Encore", "Lingyang")

/** A pull as it arrives from the API or a file, before pity is worked out. */
data class Record(
    val name: String,
    val qualityLevel: Int,
    val time: String,
    val resourceId: Long = 0,
    val resourceType: String = "Resonator",
    val group: Int? = null,
)

data class Pull(
    val id: String,
    val name: String,
    val resourceType: String,
    val qualityLevel: Int,
    val resourceId: Long,
    val time: String,
    val pullNumber: Int,
    val pityNumber: Int,
    val bannerType: BannerType,
    val group: Int? = null,
    /** Null when no 50/50 applied (guaranteed, or a banner without one). */
    val wonFiftyFifty: Boolean? = null,
)

/** `pulls` is newest first. */
data class BannerStats(
    val bannerType: BannerType,
    val pulls: List<Pull> = emptyList(),
    val currentPity: Int = 0,
    val isGuaranteed: Boolean = false,
) {
    val totalPulls get() = pulls.size
    val fiveStars get() = pulls.filter { it.qualityLevel == 5 }
    val lastFiveStar get() = pulls.firstOrNull { it.qualityLevel == 5 }
}

data class TrackerState(
    val playerId: String? = null,
    val lastImported: String? = null,
    val banners: Map<BannerType, BannerStats> = BannerType.entries.associateWith { BannerStats(it) },
) {
    fun banner(type: BannerType) = banners[type] ?: BannerStats(type)
    val totalPulls get() = banners.values.sumOf { it.totalPulls }
}
