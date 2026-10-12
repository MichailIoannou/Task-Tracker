package com.mike.task_tracker

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import kotlin.math.PI
import kotlin.math.sin

/** What the ongoing notification shows (sent by the Rust side at every state change). */
data class OngoingState(
  val title: String,
  val body: String,
  val detail: String?,
  val color: Int,
  /** true: the clock counts down to [whenMs]; false: it counts up from it. */
  val countDown: Boolean,
  val whenMs: Long,
  /** Planned seconds; 0 = no progress bar. */
  val max: Int,
  val done: Int,
  /** The bar starts again when full (a break), counting from [whenMs]. */
  val repeats: Boolean,
  /** "pause", "resume" or "" (no button). */
  val action: String,
  /** What to show from [whenMs] on while counting down (the over-time look, decided by Rust). */
  val afterBody: String?,
  val afterDetail: String?,
  val afterColor: Int?,
)

/**
 * Posts the ongoing tracking notification: a custom layout with a clock Android animates itself
 * (chronometer), a squiggly progress bar drawn here as a bitmap, and a Pause / Resume button
 * (none for a break with nothing to return to). The last state is kept in preferences so a
 * lightweight alarm can refresh the progress bar while the app is frozen or even dead.
 */
object OngoingNotifier {
  const val ID = 1
  private const val CHANNEL = "tracking"
  private const val PREFS = "ongoing_notification"
  const val ACTION_BUTTON = "com.mike.task_tracker.ONGOING_BUTTON"
  const val ACTION_REFRESH = "com.mike.task_tracker.ONGOING_REFRESH"
  const val EXTRA_ACTION = "tt_action"
  private const val ALERT = "#BF616A"
  /** A break is refreshed for this long, then the bar stays as it is. */
  private const val BREAK_REFRESH_MS = 4 * 3600_000L

  /** The Rust library (and its button handler) lives in this process; set when the plugin loads. */
  @Volatile var rustUp = false

  fun show(ctx: Context, s: OngoingState) {
    save(ctx, s)
    post(ctx, s)
  }

  fun clear(ctx: Context) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    cancelRefresh(ctx)
    manager(ctx).cancel(ID)
  }

  private fun manager(ctx: Context) = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun launchIntent(ctx: Context): Intent? = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)

  private fun progressDone(s: OngoingState, now: Long): Int =
    if (s.max <= 0) 0
    else if (s.repeats) ((now - s.whenMs).coerceAtLeast(0) / 1000 % s.max).toInt()
    else if (s.countDown) (s.max - (s.whenMs - now) / 1000).toInt().coerceIn(0, s.max)
    else s.done.coerceIn(0, s.max)

  /**
   * Wave phases per cycle (`R.integer.ongoing_bar_frames`): with a flip every `R.integer.ongoing_bar_flip_ms`
   * (the ViewFlipper's `flipInterval` in notification_ongoing*.xml, both read from res/values/integers.xml),
   * 20 frames x 50 ms = one wavelength a second, as the app's bar.
   */
  private fun framesPerCycle(ctx: Context): Int = ctx.resources.getInteger(R.integer.ongoing_bar_frames)

  /** One still frame (no animation) in battery saver or with system animations off. */
  private fun frameCount(ctx: Context): Int {
    val saver = (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isPowerSaveMode
    val scale = Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
    return if (saver || scale == 0f) 1 else framesPerCycle(ctx)
  }

  /** The app's squiggly bar (SquigglyProgress.svelte): a wave for the done part, a straight faint track for the rest. */
  private fun barBitmap(ctx: Context, fraction: Float, color: Int, phase: Double): Bitmap {
    val dm = ctx.resources.displayMetrics
    val d = dm.density
    val w = (dm.widthPixels - 48 * d).toInt().coerceAtLeast(100)
    val h = (14 * d).toInt()
    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val c = Canvas(bmp)
    val stroke = 2.5f * d
    val thumb = 4f * d
    val amp = 2.5f * d
    val wave = 18f * d
    val mid = h / 2f
    val x = thumb + fraction.coerceIn(0f, 1f) * (w - 2 * thumb)
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = stroke
      strokeCap = Paint.Cap.ROUND
    }
    // Neutral, semi-transparent: readable on both the light and the dark shade.
    p.color = Color.argb(90, 128, 128, 128)
    c.drawLine(x, mid, w - thumb, mid, p)
    p.color = color
    val path = Path()
    var px = thumb
    path.moveTo(px, mid - amp * sin(-phase).toFloat())
    while (px < x) {
      px = minOf(px + 2f * d, x)
      path.lineTo(px, mid - amp * sin(2.0 * PI * (px - thumb) / wave - phase).toFloat())
    }
    c.drawPath(path, p)
    p.style = Paint.Style.FILL
    c.drawCircle(x, mid, thumb, p)
    return bmp
  }

  private fun views(ctx: Context, layout: Int, text: String, s: OngoingState, now: Long, frames: List<Bitmap>): RemoteViews {
    val v = RemoteViews(ctx.packageName, layout)
    v.setTextViewText(R.id.ongoing_title, s.title)
    v.setTextViewText(R.id.ongoing_text, text)
    // The chronometer's base is on the elapsedRealtime clock.
    val base = SystemClock.elapsedRealtime() + (s.whenMs - now)
    v.setChronometer(R.id.ongoing_clock, base, null, true)
    v.setChronometerCountDown(R.id.ongoing_clock, s.countDown)
    // The bar is a ViewFlipper (autoStart, 50 ms) the system runs by itself: it flips through the
    // wave's phases, so the line moves between our own updates.
    v.removeAllViews(R.id.ongoing_bar)
    for (f in frames) {
      val frame = RemoteViews(ctx.packageName, R.layout.notification_ongoing_frame)
      frame.setImageViewBitmap(R.id.ongoing_frame, f)
      v.addView(R.id.ongoing_bar, frame)
    }
    v.setViewVisibility(R.id.ongoing_bar, if (s.max > 0) android.view.View.VISIBLE else android.view.View.GONE)
    return v
  }

  private fun post(ctx: Context, s: OngoingState) {
    val nm = manager(ctx)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // Low: no sound or pop-up, so an update is silent.
      val channel = NotificationChannel(CHANNEL, "Tracking", NotificationManager.IMPORTANCE_LOW)
      channel.description = "What is being timed"
      nm.createNotificationChannel(channel)
    }
    val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    val now = System.currentTimeMillis()
    val fraction = if (s.max > 0) progressDone(s, now).toFloat() / s.max else 0f
    val frames = if (s.max <= 0) emptyList() else (0 until frameCount(ctx)).map {
      barBitmap(ctx, fraction, s.color, 2.0 * PI * it / framesPerCycle(ctx))
    }
    val b = NotificationCompat.Builder(ctx, CHANNEL)
      .setSmallIcon(R.drawable.ic_stat_timer)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(views(ctx, R.layout.notification_ongoing, s.body, s, now, frames))
      .setCustomBigContentView(views(ctx, R.layout.notification_ongoing_big, s.detail ?: s.body, s, now, frames))
      .setContentTitle(s.title)
      .setContentText(s.body)
      .setColor(s.color)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setShowWhen(false)
    if (s.action == "pause" || s.action == "resume") {
      val button = PendingIntent.getBroadcast(
        ctx,
        if (s.action == "pause") 1 else 2,
        Intent(ctx, OngoingReceiver::class.java).setAction(ACTION_BUTTON).putExtra(EXTRA_ACTION, s.action),
        flags,
      )
      b.addAction(0, if (s.action == "pause") "Pause" else "Resume", button)
    }
    launchIntent(ctx)?.let { b.setContentIntent(PendingIntent.getActivity(ctx, 0, it, flags)) }
    nm.notify(ID, b.build())
    if (s.max > 0 && (s.countDown || s.repeats)) scheduleRefresh(ctx, s, now) else cancelRefresh(ctx)
  }

  // ---- progress self-refresh: a non-waking inexact alarm re-posts the bar, no app work needed ----

  private fun refreshIntent(ctx: Context) = PendingIntent.getBroadcast(
    ctx,
    0,
    Intent(ctx, OngoingReceiver::class.java).setAction(ACTION_REFRESH),
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
  )

  private fun scheduleRefresh(ctx: Context, s: OngoingState, now: Long) {
    // A break is refreshed for a bounded time only.
    if (s.repeats && now - s.whenMs > BREAK_REFRESH_MS) {
      cancelRefresh(ctx)
      return
    }
    // About one percent of the bar, between 15 s and 60 s, and no later than the end of a plan.
    val step = (s.max * 1000L / 100).coerceIn(15_000L, 60_000L)
    val delay = (if (s.countDown) minOf(step, s.whenMs - now) else step).coerceAtLeast(1000L)
    try {
      val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + delay, refreshIntent(ctx))
    } catch (e: Exception) {
      // No refresh; the bar is then updated when the app calls.
    }
  }

  private fun cancelRefresh(ctx: Context) {
    (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(refreshIntent(ctx))
  }

  fun refresh(ctx: Context) {
    val s = load(ctx) ?: return
    // Swiped away (Android 14+ allows it): stop refreshing.
    if (manager(ctx).activeNotifications.none { it.id == ID }) {
      clear(ctx)
      return
    }
    if (s.countDown && System.currentTimeMillis() >= s.whenMs) {
      // The plan ran out while the app could not say so: switch to the over-time look Rust sent
      // along, counting up from the same anchor.
      val over = s.copy(
        countDown = false,
        color = s.afterColor ?: s.color,
        body = s.afterBody ?: s.body,
        detail = s.afterDetail ?: s.detail,
        done = s.max,
        afterBody = null,
        afterDetail = null,
        afterColor = null,
      )
      show(ctx, over)
    } else {
      post(ctx, s)
    }
  }

  // ---- the button ----

  /** Runs the pause / resume command in Rust on a background thread. */
  fun perform(action: String, done: () -> Unit) {
    Thread {
      try {
        OngoingNative.action(if (action == "pause") 1 else 2)
      } catch (e: Throwable) {
        // The library is not loaded.
      } finally {
        done()
      }
    }.start()
  }

  /** Opens the app with the action to run once it is up (the process was dead). */
  fun openAppWith(ctx: Context, action: String) {
    val i = launchIntent(ctx) ?: return
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    i.putExtra(EXTRA_ACTION, action)
    try {
      ctx.startActivity(i)
    } catch (e: Exception) {
      // Starting an activity from the background is refused on newer Android versions.
    }
  }

  // ---- last state ----

  private fun save(ctx: Context, s: OngoingState) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString("title", s.title).putString("body", s.body).putString("detail", s.detail)
      .putInt("color", s.color).putBoolean("countDown", s.countDown).putLong("whenMs", s.whenMs)
      .putInt("max", s.max).putInt("done", s.done).putBoolean("repeats", s.repeats)
      .putString("action", s.action).putString("afterBody", s.afterBody)
      .putString("afterDetail", s.afterDetail)
      .putInt("afterColor", s.afterColor ?: 0).putBoolean("hasAfterColor", s.afterColor != null)
      .apply()
  }

  private fun load(ctx: Context): OngoingState? {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val title = p.getString("title", null) ?: return null
    return OngoingState(
      title,
      p.getString("body", "") ?: "",
      p.getString("detail", null),
      p.getInt("color", Color.parseColor(ALERT)),
      p.getBoolean("countDown", false),
      p.getLong("whenMs", 0),
      p.getInt("max", 0),
      p.getInt("done", 0),
      p.getBoolean("repeats", false),
      p.getString("action", "") ?: "",
      p.getString("afterBody", null),
      p.getString("afterDetail", null),
      if (p.getBoolean("hasAfterColor", false)) p.getInt("afterColor", 0) else null,
    )
  }
}
