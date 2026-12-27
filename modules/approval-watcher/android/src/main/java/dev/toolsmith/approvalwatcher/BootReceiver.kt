package dev.toolsmith.approvalwatcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Restarts the watcher after a reboot or an app update, if it was enabled. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (WatcherStore.load(context) == null) return
    try { ApprovalWatcherService.start(context) } catch (_: Exception) {}
  }
}
