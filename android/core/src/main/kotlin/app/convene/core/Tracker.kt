package app.convene.core

import java.time.Instant
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

private val NAIVE = Regex("""^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$""")
private val ISO_MILLIS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss'.000Z'").withZone(ZoneOffset.UTC)

/** Canonical UTC form, so ids match across sources. Naive times are server time. */
fun normalizeTime(raw: String, utcOffset: Int = 8): String {
    val instant: Instant = if (NAIVE.matches(raw)) {
        LocalDateTime.parse(raw.replace(' ', 'T')).toInstant(ZoneOffset.ofHours(utcOffset))
    } else {
        OffsetDateTime.parse(raw).toInstant()
    }
    return ISO_MILLIS.format(instant.truncatedTo(ChronoUnit.SECONDS))
}

/**
 * Kuro's API omits the position inside a 10-pull. Input is newest first, so among
 * equal timestamps the later entry was pulled first.
 */
fun deriveGroups(records: List<Record>): List<Record> {
    val order = records.indices.sortedWith(
        compareBy<Int> { records[it].time }.thenByDescending { it },
    )
    val groups = IntArray(records.size)
    var batch: String? = null
    var next = 1
    for (i in order) {
        if (records[i].time != batch) {
            batch = records[i].time
            next = 1
        }
        groups[i] = next++
    }
    return records.mapIndexed { i, r -> r.copy(group = groups[i]) }
}

/** Works out pity, ids and 50/50 results. `records` is newest first. */
fun processRecords(records: List<Record>, type: BannerType, utcOffset: Int = 8): BannerStats {
    val ordered = records.mapNotNull { r ->
        runCatching { r.copy(time = normalizeTime(r.time, utcOffset)) }.getOrNull()
    }.asReversed()

    val occurrences = HashMap<String, Int>()
    fun nextOccurrence(key: String): Int {
        val n = occurrences.getOrDefault(key, 0)
        occurrences[key] = n + 1
        return n
    }

    var pity = 0
    var guaranteed = false
    val pulls = ordered.mapIndexed { index, r ->
        pity++
        val fiveStar = r.qualityLevel == 5
        val standard = r.name in STANDARD_5STAR_NAMES
        val won = when {
            !fiveStar || !type.has5050 -> null
            standard -> false
            guaranteed -> null
            else -> true
        }
        val id = when {
            r.resourceId != 0L && r.group != null -> "${r.time}-${r.resourceId}-${r.group}"
            r.resourceId != 0L -> "${r.time}-${r.resourceId}-occ${nextOccurrence("${r.time}-${r.resourceId}")}"
            else -> "fallback-${r.time}-${r.name}-${nextOccurrence("n:${r.time}-${r.name}")}"
        }
        val pull = Pull(
            id, r.name, r.resourceType, r.qualityLevel, r.resourceId, r.time,
            pullNumber = ordered.size - index, pityNumber = pity, bannerType = type,
            group = r.group, wonFiftyFifty = won,
        )
        if (fiveStar) {
            if (type.has5050) guaranteed = standard
            pity = 0
        }
        pull
    }
    return BannerStats(type, pulls.asReversed(), pity, guaranteed)
}

/** Recomputes a merged history, keeping ids so later imports still dedupe. */
fun replayPulls(pulls: List<Pull>, type: BannerType): BannerStats {
    val stats = processRecords(
        pulls.map { Record(it.name, it.qualityLevel, it.time, it.resourceId, it.resourceType, it.group) },
        type,
    )
    if (stats.pulls.size != pulls.size) return stats
    return stats.copy(pulls = stats.pulls.mapIndexed { i, p -> p.copy(id = pulls[i].id) })
}
