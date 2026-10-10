package com.mike.task_tracker

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.webkit.WebView
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class OngoingArgs {
  lateinit var title: String
  lateinit var body: String
  var detail: String? = null
  lateinit var color: String
  var whenMs: Long = 0
  var countDown: Boolean = false
  var progressMax: Int = 0
  var progressDone: Int = 0
  var progressRepeats: Boolean = false
  /** "pause", "resume" or "" (no button). */
  lateinit var action: String
  var afterBody: String? = null
  var afterDetail: String? = null
  var afterColor: String? = null
}

/** App-local Tauri plugin (registered from `src/ongoing_notification.rs`). */
@TauriPlugin
class OngoingNotificationPlugin(private val activity: Activity) : Plugin(activity) {
  override fun load(webView: WebView) {
    super.load(webView)
    OngoingNotifier.rustUp = true
    handle(activity.intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    handle(intent)
  }

  /** A button pressed while the process was dead opened the app with its action. */
  private fun handle(intent: Intent?) {
    val action = intent?.getStringExtra(OngoingNotifier.EXTRA_ACTION) ?: return
    intent.removeExtra(OngoingNotifier.EXTRA_ACTION)
    OngoingNotifier.perform(action) {}
  }

  @Command
  fun show(invoke: Invoke) {
    val a = invoke.parseArgs(OngoingArgs::class.java)
    OngoingNotifier.show(
      activity.applicationContext,
      OngoingState(
        a.title, a.body, a.detail, Color.parseColor(a.color), a.countDown, a.whenMs,
        a.progressMax, a.progressDone, a.progressRepeats, a.action,
        a.afterBody, a.afterDetail, a.afterColor?.let { Color.parseColor(it) },
      ),
    )
    invoke.resolve()
  }

  @Command
  fun clear(invoke: Invoke) {
    OngoingNotifier.clear(activity.applicationContext)
    invoke.resolve()
  }
}
