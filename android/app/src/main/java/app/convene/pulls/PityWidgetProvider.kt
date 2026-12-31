package app.convene.pulls

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import android.text.format.DateFormat
import android.text.format.DateUtils
import android.util.Base64
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.io.IOException
import java.time.Instant
import java.util.Date

private const val PREFS = "pity_widget"
private const val SNAPSHOT = "snapshot"
private const val ACTION_SELECT = "app.convene.pulls.SELECT"
private const val PORTRAIT_PX = 120

class PityWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(context, manager, it) }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_SELECT) return super.onReceive(context, intent)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val banner = intent.data?.lastPathSegment ?: return
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return
        prefs(context).edit().putString("selected_$id", banner).apply()
        render(context, AppWidgetManager.getInstance(context), id)
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        val edit = prefs(context).edit()
        ids.forEach { edit.remove("selected_$it") }
        edit.apply()
    }

    companion object {
        const val ACTION_FETCH = "app.convene.pulls.FETCH"

        @JvmStatic
        fun save(context: Context, snapshot: String) {
            prefs(context).edit().putString(SNAPSHOT, snapshot).apply()
            val manager = AppWidgetManager.getInstance(context)
            manager.getAppWidgetIds(ComponentName(context, PityWidgetProvider::class.java))
                .forEach { render(context, manager, it) }
        }

        private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        private fun render(context: Context, manager: AppWidgetManager, id: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_pity)
            val data = prefs(context).getString(SNAPSHOT, null)?.let { runCatching { JSONObject(it) }.getOrNull() }
            val selected = prefs(context).getString("selected_$id", null) ?: "resonator"

            views.setOnClickPendingIntent(R.id.refresh, openApp(context, ACTION_FETCH))
            views.setOnClickPendingIntent(R.id.latest, openApp(context, Intent.ACTION_MAIN))
            views.setOnClickPendingIntent(R.id.updated, openApp(context, Intent.ACTION_MAIN))

            banner(context, views, data, "resonator", R.id.card_resonator, R.id.pity_resonator, R.id.left_resonator, selected, id)
            banner(context, views, data, "weapon", R.id.card_weapon, R.id.pity_weapon, R.id.left_weapon, selected, id)

            val updated = data?.takeUnless { it.isNull("updatedAt") }?.optString("updatedAt")
            views.setTextViewText(R.id.updated, updated?.let { updatedLabel(context, it) } ?: "Open Convene to import")

            val latest = data?.optJSONObject(selected)?.optJSONObject("latest")
            views.setTextViewText(R.id.latest_kind, "Latest 5★ $selected")
            views.setTextViewText(R.id.latest_name, latest?.optString("name") ?: "None yet")
            views.setTextViewText(R.id.latest_pity, latest?.optInt("pity")?.toString() ?: "")
            views.setViewVisibility(R.id.latest_unit, if (latest == null) View.GONE else View.VISIBLE)

            val portrait = latest?.let { portrait(context, it) }
            views.setViewVisibility(R.id.portrait, if (portrait == null) View.GONE else View.VISIBLE)
            portrait?.let { views.setImageViewBitmap(R.id.portrait, it) }

            manager.updateAppWidget(id, views)
        }

        private fun banner(
            context: Context, views: RemoteViews, data: JSONObject?, key: String,
            card: Int, pityView: Int, leftView: Int, selected: String, id: Int,
        ) {
            val banner = data?.optJSONObject(key)
            val pity = banner?.optInt("pity")
            views.setTextViewText(pityView, pity?.toString() ?: "–")
            views.setTextViewText(leftView, if (banner == null) "" else "${banner.optInt("hard") - banner.optInt("pity")} to hard pity")
            views.setInt(
                card, "setBackgroundResource",
                if (key == selected) R.drawable.widget_card_selected else R.drawable.widget_card,
            )

            val intent = Intent(context, PityWidgetProvider::class.java)
                .setAction(ACTION_SELECT)
                .setData(Uri.parse("convene://widget/$id/$key"))
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            views.setOnClickPendingIntent(
                card,
                PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
            )
        }

        private fun openApp(context: Context, action: String): PendingIntent {
            val intent = Intent(context, MainActivity::class.java)
                .setAction(action)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        private fun updatedLabel(context: Context, iso: String): String? {
            val millis = runCatching { Instant.parse(iso).toEpochMilli() }.getOrNull() ?: return null
            val time = DateFormat.getTimeFormat(context).format(Date(millis))
            if (DateUtils.isToday(millis)) return "Updated $time"
            val date = DateUtils.formatDateTime(context, millis, DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_ABBREV_MONTH)
            return "Updated $date, $time"
        }

        /** The app sends the image itself, so art added by a web update shows too. */
        private fun portrait(context: Context, latest: JSONObject): Bitmap? {
            val art = latest.optString("art")
            val source = try {
                if (art.isNotEmpty()) {
                    val bytes = Base64.decode(art, Base64.DEFAULT)
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                } else {
                    context.assets.open("public/${latest.optString("icon")}").use { BitmapFactory.decodeStream(it) }
                }
            } catch (e: IOException) {
                null
            } catch (e: IllegalArgumentException) {
                null
            } ?: return null

            // Widgets have a small bitmap budget, so scale down while cropping to a circle.
            val result = Bitmap.createBitmap(PORTRAIT_PX, PORTRAIT_PX, Bitmap.Config.ARGB_8888)
            val scale = PORTRAIT_PX.toFloat() / minOf(source.width, source.height)
            val shader = BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
            shader.setLocalMatrix(Matrix().apply {
                setScale(scale, scale)
                postTranslate((PORTRAIT_PX - source.width * scale) / 2, 0f)
            })
            val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
            val canvas = Canvas(result)
            val half = PORTRAIT_PX / 2f
            paint.color = 0xFF2A2F36.toInt()
            canvas.drawCircle(half, half, half, paint)
            paint.shader = shader
            canvas.drawCircle(half, half, half, paint)
            return result
        }
    }
}
