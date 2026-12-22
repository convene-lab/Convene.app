package app.convene.core

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.util.concurrent.Executors

data class ConveneParams(
    val serverId: String,
    val playerId: String,
    val recordId: String,
    val languageCode: String,
    val area: String,
) {
    val host: String
        get() = if (serverId.startsWith("76") || area.equals("cn", ignoreCase = true)) {
            "https://gmserver-api.aki-game2.com"
        } else {
            "https://gmserver-api.aki-game2.net"
        }
}

fun parseConveneUrl(raw: String): ConveneParams? {
    val text = raw.trim()
    val url = Regex("""https?://[^\s"'<>]*aki-gm-resources[^\s"'<>]*gacha[^\s"'<>]*""", RegexOption.IGNORE_CASE)
        .findAll(text).lastOrNull()?.value ?: text
    val query = if ('?' in url) url.substringAfter('?').substringBefore('#') else url.substringAfter('#', "")
    val params = query.split('&').filter { '=' in it }.associate {
        it.substringBefore('=') to runCatching { URLDecoder.decode(it.substringAfter('='), "UTF-8") }.getOrDefault("")
    }
    val serverId = params["svr_id"] ?: params["serverId"] ?: return null
    val playerId = params["player_id"] ?: params["playerId"] ?: return null
    val recordId = params["record_id"] ?: params["recordId"] ?: return null
    if (serverId.isEmpty() || !playerId.matches(Regex("""\d{8,12}"""))) return null
    if (!recordId.matches(Regex("""[a-fA-F0-9]{32}"""))) return null
    return ConveneParams(serverId, playerId, recordId, params["lang"] ?: params["languageCode"] ?: "en", params["svr_area"].orEmpty())
}

private const val EXPIRED = "URL expired. Open Convene History in-game for a fresh link."

/** Blocking. Call off the main thread. */
private fun fetchPool(params: ConveneParams, poolId: Int): List<Record> {
    val connection = URL("${params.host}/gacha/record/query").openConnection() as HttpURLConnection
    try {
        connection.requestMethod = "POST"
        connection.connectTimeout = 15_000
        connection.readTimeout = 15_000
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json")
        val body = JSONObject()
            .put("cardPoolId", "")
            .put("cardPoolType", poolId)
            .put("languageCode", params.languageCode)
            .put("playerId", params.playerId)
            .put("recordId", params.recordId)
            .put("serverId", params.serverId)
        connection.outputStream.use { it.write(body.toString().toByteArray()) }

        val status = connection.responseCode
        if (status == 401 || status == 403) throw IOException(EXPIRED)
        if (status !in 200..299) throw IOException("Server returned $status")
        return parseRecords(connection.inputStream.bufferedReader().use { it.readText() })
    } finally {
        connection.disconnect()
    }
}

internal fun parseRecords(response: String): List<Record> {
    val json = JSONObject(response)
    val code = json.optInt("code", -2)
    if (code == -1) throw IOException(EXPIRED)
    if (code != 0) throw IOException(json.optString("message").ifEmpty { "API error $code" })
    val data = json.optJSONArray("data")
        ?: json.optJSONObject("data")?.let { it.optJSONArray("records") ?: it.optJSONArray("list") }
        ?: return emptyList()
    return List(data.length()) {
        val r = data.getJSONObject(it)
        Record(
            name = r.getString("name"),
            qualityLevel = r.getInt("qualityLevel"),
            time = r.getString("time"),
            resourceId = r.optLong("resourceId"),
            resourceType = r.optString("resourceType"),
        )
    }
}

data class FetchResult(
    val playerId: String,
    val banners: Map<BannerType, BannerStats>,
    val warnings: List<String>,
)

/** Blocking. A banner that fails is left out, so merging keeps its old history. */
fun fetchHistory(rawUrl: String): FetchResult {
    val params = parseConveneUrl(rawUrl)
        ?: throw IOException("Invalid URL. Open Convene History in-game and try again.")
    val offset = (Region.fromUid(params.playerId) ?: Region.ASIA).utcOffset
    val banners = LinkedHashMap<BannerType, BannerStats>()
    val errors = mutableListOf<String>()
    val pool = Executors.newFixedThreadPool(BannerType.entries.size)
    try {
        val requests = BannerType.entries.map { type ->
            type to pool.submit<BannerStats> {
                processRecords(deriveGroups(fetchPool(params, type.poolId)), type, offset)
            }
        }
        for ((type, request) in requests) {
            runCatching { request.get() }
                .onSuccess { banners[type] = it }
                .onFailure { errors += it.cause?.message ?: "Fetch failed" }
        }
    } finally {
        pool.shutdown()
    }
    if (banners.isEmpty()) throw IOException(errors.firstOrNull() ?: "Import failed")
    return FetchResult(params.playerId, banners, errors)
}
