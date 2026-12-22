package app.convene.core

import org.json.JSONArray
import org.json.JSONObject

/** `replace` is true for this app's own backups, which already hold the merged history. */
data class ParsedImport(
    val playerId: String?,
    val banners: Map<BannerType, BannerStats>,
    val replace: Boolean,
)

private fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }

private fun JSONObject.text(key: String): String? =
    if (isNull(key)) null else optString(key).ifEmpty { null }

private fun typeFromId(resourceId: Long): String? = when {
    resourceId == 0L -> null
    resourceId >= 10_000_000 -> "Weapon"
    else -> "Resonator"
}

private fun fallbackType(type: BannerType) = if (type.isWeapon) "Weapon" else "Resonator"

private fun allBanners(records: Map<BannerType, List<Record>>) =
    BannerType.entries.associateWith { processRecords(records[it].orEmpty(), it) }

private fun parseBackup(root: JSONObject): ParsedImport? {
    val banners = root.optJSONObject("banners") ?: return null
    val records = BannerType.entries.associateWith { type ->
        banners.optJSONObject(type.key)?.optJSONArray("pulls")?.objects().orEmpty().map {
            val id = it.optLong("resourceId")
            Record(
                name = it.getString("name"),
                qualityLevel = it.getInt("qualityLevel"),
                time = it.getString("time"),
                resourceId = id,
                resourceType = it.text("resourceType") ?: typeFromId(id) ?: fallbackType(type),
            )
        }
    }
    return ParsedImport(root.text("playerId"), allBanners(records), replace = true)
}

private fun parseWuwaTracker(root: JSONObject): ParsedImport? {
    val pulls = root.optJSONArray("pulls")?.objects() ?: return null
    val records = pulls
        .sortedWith(compareBy({ runCatching { normalizeTime(it.getString("time")) }.getOrDefault("") }, { it.optInt("group") }))
        .mapNotNull { p ->
            val type = BannerType.fromPoolId(p.optInt("cardPoolType")) ?: return@mapNotNull null
            val id = p.optLong("resourceId")
            type to Record(
                name = p.getString("name"),
                qualityLevel = p.getInt("qualityLevel"),
                time = p.getString("time"),
                resourceId = id,
                resourceType = typeFromId(id) ?: fallbackType(type),
                group = if (p.has("group")) p.getInt("group") else null,
            )
        }
        .groupBy({ it.first }, { it.second })
        .mapValues { it.value.asReversed() }
    return ParsedImport(root.text("playerId"), allBanners(records), replace = false)
}

private fun parseWuwaPal(root: JSONObject): ParsedImport? {
    val banners = root.optJSONArray("banners")?.objects() ?: return null
    val records = HashMap<BannerType, MutableList<Record>>()
    for (banner in banners) {
        val name = banner.optString("name")
        val type = when (name) {
            "beginner" -> BannerType.BEGINNER_CHOICE
            "giveback_event" -> BannerType.GIVEBACK
            else -> BannerType.fromKey(name)
        } ?: continue
        for (item in banner.optJSONArray("items")?.objects().orEmpty()) {
            records.getOrPut(type) { mutableListOf() } += Record(
                name = item.getString("n"),
                qualityLevel = item.getInt("q"),
                time = item.getString("t"),
                resourceType = if (item.optString("c") == "r") "Resonator" else "Weapon",
            )
        }
    }
    return ParsedImport(root.text("active"), allBanners(records.mapValues { it.value.asReversed() }), replace = false)
}

/** Null when the text is none of the three supported formats. */
fun parseImport(text: String): ParsedImport? {
    val root = runCatching { JSONObject(text) }.getOrNull() ?: return null
    return listOf(::parseBackup, ::parseWuwaTracker, ::parseWuwaPal)
        .firstNotNullOfOrNull { parse -> runCatching { parse(root) }.getOrNull() }
}

fun applyImport(existing: TrackerState, parsed: ParsedImport, now: String): TrackerState {
    val banners = BannerType.entries.associateWith { type ->
        val fresh = parsed.banners.getValue(type)
        if (parsed.replace || existing.lastImported == null) fresh
        else mergeBanner(existing.banner(type), fresh)
    }
    return TrackerState(parsed.playerId ?: existing.playerId, now, banners)
}

/** Same v2 layout as the web app, so backups move between the two. */
fun exportBackup(state: TrackerState, date: String): String {
    val banners = JSONObject()
    for (type in BannerType.entries) {
        val pulls = state.banner(type).pulls
        if (pulls.isEmpty()) continue
        banners.put(
            type.key,
            JSONObject().put(
                "pulls",
                JSONArray(
                    pulls.map {
                        JSONObject()
                            .put("name", it.name)
                            .put("qualityLevel", it.qualityLevel)
                            .put("resourceId", it.resourceId)
                            .put("resourceType", it.resourceType)
                            .put("time", it.time)
                            .put("bannerType", type.key)
                    },
                ),
            ),
        )
    }
    return JSONObject()
        .put("v", 2)
        .put("exportedAt", date)
        .put("playerId", state.playerId ?: JSONObject.NULL)
        .put("banners", banners)
        .toString()
}
