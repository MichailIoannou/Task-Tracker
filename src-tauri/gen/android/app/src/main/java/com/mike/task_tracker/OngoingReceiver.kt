package com.mike.task_tracker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The notification's Pause / Resume button and the progress refresh alarm. Not exported. */
class OngoingReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      OngoingNotifier.ACTION_REFRESH -> OngoingNotifier.refresh(context.applicationContext)
      OngoingNotifier.ACTION_BUTTON -> {
        val action = intent.getStringExtra(OngoingNotifier.EXTRA_ACTION) ?: return
        if (OngoingNotifier.rustUp) {
          // The app process is alive (maybe frozen in the background): run it right here.
          val pending = goAsync()
          OngoingNotifier.perform(action) { pending.finish() }
        } else {
          // The process was started just for this press: open the app, which then runs it.
          OngoingNotifier.openAppWith(context, action)
        }
      }
    }
  }
}
