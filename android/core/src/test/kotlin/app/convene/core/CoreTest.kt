package app.convene.core

import java.time.Instant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

private fun at(minute: Int) = Instant.ofEpochSecond(1_767_225_600L + minute * 60L).toString()

/** Oldest first in, newest first out, like the importers. */
private fun history(count: Int, five: (Int) -> String?) = List(count) { i ->
    val name = five(i)
    Record(name ?: "Filler", if (name != null) 5 else 3, at(i), resourceId = 1000L + i, group = 1)
}.asReversed()

private val featured = BannerType.FEATURED_RESONATOR

class CoreTest {
    @Test
    fun pityResetsOnFiveStar() {
        val stats = processRecords(history(10) { if (it == 4) "Jinhsi" else null }, featured)
        val oldest = stats.pulls.asReversed()
        assertEquals(5, oldest[4].pityNumber)
        assertEquals(1, oldest[5].pityNumber)
        assertEquals(5, stats.currentPity)
    }

    @Test
    fun losingMakesTheNextGuaranteed() {
        val names = mapOf(0 to "Jinhsi", 2 to "Verina", 4 to "Jinhsi")
        val oldest = processRecords(history(5) { names[it] }, featured).pulls.asReversed()
        assertEquals(true, oldest[0].wonFiftyFifty)
        assertEquals(false, oldest[2].wonFiftyFifty)
        assertNull(oldest[4].wonFiftyFifty)
    }

    @Test
    fun unreadableTimesAreSkipped() {
        val records = history(3) { null }.toMutableList()
        records[1] = records[1].copy(time = "not a date")
        assertEquals(2, processRecords(records, featured).totalPulls)
    }

    @Test
    fun serverTimeBecomesUtc() {
        assertEquals("2026-12-21T20:15:00.000Z", normalizeTime("2026-12-22 04:15:00", 8))
    }

    @Test
    fun groupsFollowPullOrder() {
        val batch = listOf("tenth", "ninth", "first").map { Record(it, 3, at(0), resourceId = 1) }
        assertEquals(listOf(3, 2, 1), deriveGroups(batch).map { it.group })
    }

    @Test
    fun mergingAPartialWindowKeepsPity() {
        val all = history(300) { if ((it + 1) % 37 == 0) (if (it % 2 == 1) "Jinhsi" else "Verina") else null }
        val truth = processRecords(all, featured)
        val merged = mergeBanner(processRecords(all.drop(100), featured), processRecords(all.take(180), featured))
        assertEquals(truth.pulls.map { it.pityNumber to it.wonFiftyFifty }, merged.pulls.map { it.pityNumber to it.wonFiftyFifty })
        assertEquals(truth.currentPity, merged.currentPity)
        assertEquals(truth.isGuaranteed, merged.isGuaranteed)
    }

    @Test
    fun backupRoundTripDoesNotDuplicateOnRefetch() {
        val fetched = processRecords(history(100) { null }, featured)
        val state = TrackerState("900000001", "x", mapOf(featured to fetched))
        val parsed = assertNotNull(parseImport(exportBackup(state, "2026-12-22")))
        val restored = applyImport(TrackerState(), parsed, "y")
        assertEquals(100, restored.totalPulls)
        assertEquals(100, mergeState(restored, mapOf(featured to fetched), "900000001", "z").totalPulls)
    }

    @Test
    fun pullsWithoutResourceIdsDoNotDuplicate() {
        val records = history(50) { null }.map { it.copy(name = "Item ${it.resourceId}") }
        val withIds = processRecords(records, featured)
        val withoutIds = processRecords(records.map { it.copy(resourceId = 0, group = null) }, featured)
        assertEquals(50, mergeBanner(withIds, withoutIds).totalPulls)
        assertEquals(50, mergeBanner(withoutIds, withIds).totalPulls)
    }

    @Test
    fun newestPullIsNumberOne() {
        assertEquals(1, processRecords(history(3) { null }, featured).pulls.first().pullNumber)
    }

    private fun encode(text: String) = text.toByteArray().map {
        val plain = it.toInt() and 0xff
        val even = plain xor 0xef
        (if (even % 2 == 0) even else plain xor 0xa5).toByte()
    }.toByteArray()

    @Test
    fun newestLinkIsFoundInAnEncodedOrPlainLog() {
        fun link(n: Int) = "https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?n=$n"
        val log = "noise\nopen ${link(1)} end\n${"x".repeat(70_000)}\n\"url\":\"${link(2)}\"\n"
        assertEquals(link(2), UrlScanner.find { encode(log).inputStream() })
        assertEquals(link(2), UrlScanner.find { log.byteInputStream() })
        assertNull(UrlScanner.find { "nothing here".byteInputStream() })
    }

    @Test
    fun conveneUrlIsParsed() {
        val url = "https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record" +
            "?svr_id=abc&player_id=900000001&record_id=0123456789abcdef0123456789abcdef&lang=en"
        assertEquals("900000001", parseConveneUrl(url)?.playerId)
        assertNull(parseConveneUrl("https://example.com"))
    }
}
