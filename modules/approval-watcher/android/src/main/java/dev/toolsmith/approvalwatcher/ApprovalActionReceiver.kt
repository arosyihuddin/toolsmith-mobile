package dev.toolsmith.approvalwatcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** Handles Izinkan / Tolak on an approval notification. */
class ApprovalActionReceiver : BroadcastReceiver() {
  companion object {
    const val EXTRA_ID = "approvalId"
    const val EXTRA_DECISION = "decision"
    const val EXTRA_TOOL = "tool"
  }

  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra(EXTRA_ID) ?: return
    val decision = intent.getStringExtra(EXTRA_DECISION) ?: return
    val tool = intent.getStringExtra(EXTRA_TOOL) ?: "tool"
    val config = WatcherStore.load(context) ?: return
    val pending = goAsync()
    Thread {
      val nm = NotificationManagerCompat.from(context)
      val nid = ApprovalWatcherService.notificationId(id)
      try {
        RuntimeClient.decide(config, id, decision)
        nm.cancel(nid)
      } catch (e: Exception) {
        val str = Strings(config.lang)
        val n = NotificationCompat.Builder(context, ApprovalWatcherService.CHANNEL_APPROVALS)
          .setSmallIcon(R.drawable.tsm_ic_approval)
          .setContentTitle(str.decisionFailed)
          .setContentText(str.decisionFailedBody(tool, e.message))
          .setContentIntent(ApprovalWatcherService.launchIntent(context))
          .setAutoCancel(true)
          .build()
        try { nm.notify(nid, n) } catch (_: SecurityException) {}
      } finally {
        pending.finish()
      }
    }.start()
  }
}
