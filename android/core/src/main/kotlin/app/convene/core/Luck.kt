package app.convene.core

enum class Tone { GOOD, MID, BAD, NONE }

data class LuckSummary(
    val total: Int,
    val fiveStarCount: Int,
    val avgPity: Double?,
    val fiveStarRate: Double?,
    val wins: Int,
    val losses: Int,
    val winRate: Double?,
    val avgPityTone: Tone,
    val rateTone: Tone,
    val winRateTone: Tone,
    val verdict: Tone,
) {
    val astrite get() = total * 160
}

fun luckSummary(pulls: List<Pull>, type: BannerType): LuckSummary {
    val fiveStars = pulls.filter { it.qualityLevel == 5 }
    val countable = if (type.has5050) fiveStars.filter { it.wonFiftyFifty != false } else fiveStars
    val pities = countable.map { it.pityNumber }.filter { it > 0 }
    val avg = if (pities.isEmpty()) null else pities.average()
    val rate = if (pulls.isEmpty()) null else fiveStars.size * 100.0 / pulls.size
    val decided = fiveStars.mapNotNull { it.wonFiftyFifty }
    val wins = decided.count { it }
    val winRate = if (decided.isEmpty()) null else wins * 100.0 / decided.size

    val pityTone = when {
        avg == null -> Tone.NONE
        avg <= type.hardPity * 0.7 -> Tone.GOOD
        avg <= type.hardPity * 0.87 -> Tone.MID
        else -> Tone.BAD
    }
    val scale = 80.0 / type.hardPity
    val rateTone = when {
        rate == null || pulls.size < 40 -> Tone.NONE
        rate >= 2.0 * scale -> Tone.GOOD
        rate >= 1.6 * scale -> Tone.MID
        else -> Tone.BAD
    }
    val winTone = when {
        !type.has5050 || winRate == null || decided.size < 3 -> Tone.NONE
        winRate >= 55 -> Tone.GOOD
        winRate >= 45 -> Tone.MID
        else -> Tone.BAD
    }

    val points = listOf(pityTone, rateTone, winTone).mapNotNull {
        when (it) {
            Tone.GOOD -> 2
            Tone.MID -> 1
            Tone.BAD -> 0
            Tone.NONE -> null
        }
    }
    val verdict = when {
        points.isEmpty() -> Tone.NONE
        points.average() >= 1.5 -> Tone.GOOD
        points.average() <= 0.5 -> Tone.BAD
        else -> Tone.MID
    }

    return LuckSummary(
        pulls.size, fiveStars.size, avg, rate, wins, decided.size - wins, winRate,
        pityTone, rateTone, winTone, verdict,
    )
}
