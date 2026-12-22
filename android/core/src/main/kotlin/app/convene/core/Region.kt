package app.convene.core

import java.time.Instant

enum class Region(val key: String, val label: String, val utcOffset: Int) {
    AMERICA("america", "America", -5),
    EUROPE("europe", "Europe", 1),
    ASIA("asia", "Asia", 8),
    HMT("hmt", "HMT", 8),
    SEA("sea", "SEA", 8);

    /** Banner timestamps are published in Asia time; other regions switch later. */
    fun localise(asiaInstant: Instant): Instant =
        asiaInstant.plusSeconds((ASIA.utcOffset - utcOffset) * 3600L)

    companion object {
        fun fromKey(key: String?): Region? = entries.firstOrNull { it.key == key }

        fun fromUid(uid: String?): Region? = when (uid?.trim()?.firstOrNull()) {
            '5' -> AMERICA
            '6' -> EUROPE
            '7' -> ASIA
            '8' -> HMT
            '9' -> SEA
            else -> null
        }
    }
}
