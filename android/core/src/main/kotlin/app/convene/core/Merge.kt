package app.convene.core

/**
 * Two sources can give the same pull different ids, so after the id match, pulls
 * are matched on content. Counts keep real repeats inside one 10-pull apart.
 */
fun mergePulls(old: List<Pull>, incoming: List<Pull>): List<Pull> {
    val oldIds = old.mapTo(HashSet()) { it.id }
    val incomingIds = incoming.mapTo(HashSet()) { it.id }

    // Some exports carry no resource id, so borrow it from a pull of the same name.
    val knownIds = (old + incoming).filter { it.resourceId != 0L }.associate { it.name to it.resourceId }
    fun base(p: Pull): String {
        val resource = if (p.resourceId != 0L) p.resourceId else knownIds[p.name] ?: p.name
        return "${p.time}-$resource-${p.qualityLevel}"
    }
    fun grouped(p: Pull) = p.group?.let { "${base(p)}-$it" }

    val byBase = HashMap<String, Int>()
    val byGroup = HashMap<String, Int>()
    for (p in old) {
        if (p.id in incomingIds) continue
        byBase.merge(base(p), 1, Int::plus)
        grouped(p)?.let { byGroup.merge(it, 1, Int::plus) }
    }

    fun HashMap<String, Int>.take(key: String): Boolean {
        val left = this[key] ?: 0
        if (left > 0) this[key] = left - 1
        return left > 0
    }

    val added = incoming.filter { p ->
        if (p.id in oldIds) return@filter false
        val group = grouped(p)
        if (group != null && byGroup.take(group)) {
            byBase.take(base(p))
            return@filter false
        }
        !byBase.take(base(p))
    }
    return (old + added).sortedByDescending { it.time }
}

fun mergeBanner(old: BannerStats, incoming: BannerStats): BannerStats =
    replayPulls(mergePulls(old.pulls, incoming.pulls), incoming.bannerType)

/** Banners missing from `incoming` (a failed fetch) keep what they had. */
fun mergeState(
    old: TrackerState,
    incoming: Map<BannerType, BannerStats>,
    playerId: String?,
    now: String,
): TrackerState {
    val banners = BannerType.entries.associateWith { type ->
        val fresh = incoming[type]
        when {
            fresh == null -> old.banner(type)
            old.lastImported == null -> fresh
            else -> mergeBanner(old.banner(type), fresh)
        }
    }
    return TrackerState(playerId?.ifEmpty { null } ?: old.playerId, now, banners)
}
