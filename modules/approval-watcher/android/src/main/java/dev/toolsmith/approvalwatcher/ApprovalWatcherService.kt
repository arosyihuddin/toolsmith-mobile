package dev.toolsmith.approvalwatcher

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * Foreground service that polls the runtime's /api/approvals and posts one
 * notification per pending request, with Izinkan / Tolak actions.
 * Works with the app closed; no server-side push is needed.
 */
class ApprovalWatcherService : Service() {
  companion object {
    const val CHANNEL_WATCH = "toolsmith.watcher"
    const val CHANNEL_APPROVALS = "toolsmith.approvals"
    const val ONGOING_ID = 4801
    const val ACTION_REFRESH = "dev.toolsmith.approvalwatcher.REFRESH"

    fun notificationId(approvalId: String) = 5000 + (approvalId.hashCode() and 0x7ffffff)

    fun start(ctx: Context) {
      ContextCompat.startForegroundService(ctx, Intent(ctx, ApprovalWatcherService::class.java))
    }

    fun refresh(ctx: Context) {
      if (WatcherStore.load(ctx) == null) return
      ContextCompat.startForegroundService(ctx, Intent(ctx, ApprovalWatcherService::class.java).setAction(ACTION_REFRESH))
    }

    fun stop(ctx: Context) {
      ctx.stopService(Intent(ctx, ApprovalWatcherService::class.java))
    }

    fun ensureChannels(ctx: Context, lang: String = WatcherStore.load(ctx)?.lang ?: "id") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val s = Strings(lang)
      val nm = ctx.getSystemService(NotificationManager::class.java)
      nm.createNotificationChannel(NotificationChannel(CHANNEL_WATCH, s.channelWatch, NotificationManager.IMPORTANCE_MIN).apply {
        description = s.channelWatchDesc
        setShowBadge(false)
      })
      nm.createNotificationChannel(NotificationChannel(CHANNEL_APPROVALS, s.channelApprovals, NotificationManager.IMPORTANCE_HIGH).apply {
        description = s.channelApprovalsDesc
        enableVibration(true)
      })
    }

    fun launchIntent(ctx: Context): PendingIntent? {
      val intent = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      } ?: return null
      return PendingIntent.getActivity(ctx, 1, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
  }

  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private val notified = HashSet<String>()
  private var lastStatus = ""
  private var running = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    ensureChannels(this)
    thread = HandlerThread("toolsmith-approval-watcher").also { it.start() }
    handler = Handler(thread.looper)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val config = WatcherStore.load(this)
    val str = Strings(config?.lang ?: "id")
    goForeground(if (config == null) str.inactive else str.watching(config.instanceName))
    if (config == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (!running) {
      running = true
      handler.post(poller)
    } else if (intent?.action == ACTION_REFRESH) {
      handler.removeCallbacks(poller)
      handler.post(poller)
    }
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    handler.removeCallbacksAndMessages(null)
    thread.quitSafely()
    super.onDestroy()
  }

  private fun goForeground(text: String) {
    val n = ongoing(text)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(ONGOING_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(ONGOING_ID, n)
    }
  }

  private fun ongoing(text: String): Notification =
    NotificationCompat.Builder(this, CHANNEL_WATCH)
      .setSmallIcon(R.drawable.tsm_ic_approval)
      .setContentTitle("Toolsmith")
      .setContentText(text)
      .setOngoing(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .setContentIntent(launchIntent(this))
      .build()

  private fun setStatus(text: String) {
    if (text == lastStatus) return
    lastStatus = text
    NotificationManagerCompat.from(this).let { nm ->
      if (nm.areNotificationsEnabled()) try { nm.notify(ONGOING_ID, ongoing(text)) } catch (_: SecurityException) {}
    }
  }

  private val poller = object : Runnable {
    override fun run() {
      if (!running) return
      val config = WatcherStore.load(this@ApprovalWatcherService)
      if (config == null) { stopSelf(); return }
      val str = Strings(config.lang)
      try {
        val pending = RuntimeClient.pending(config)
        sync(config, pending)
        setStatus(if (pending.isEmpty()) str.watching(config.instanceName) else str.pending(pending.size, config.instanceName))
      } catch (e: Exception) {
        setStatus(str.unreachable(config.instanceName))
      }
      handler.postDelayed(this, config.intervalMs.coerceAtLeast(2000))
    }
  }

  private fun sync(config: WatcherConfig, pending: List<PendingApproval>) {
    val nm = NotificationManagerCompat.from(this)
    val ids = pending.map { it.id }.toSet()
    // Requests decided elsewhere (in the app, the console or another device).
    for (gone in notified.filter { it !in ids }) {
      nm.cancel(notificationId(gone))
      notified.remove(gone)
    }
    for (a in pending) {
      if (a.id in notified) continue
      notified.add(a.id)
      // The app shows its own approval modal while it is open.
      if (WatcherStore.appInForeground) continue
      post(nm, config, a)
    }
  }

  private fun post(nm: NotificationManagerCompat, config: WatcherConfig, a: PendingApproval) {
    if (!nm.areNotificationsEnabled()) return
    fun action(decision: String, code: Int) = PendingIntent.getBroadcast(
      this, notificationId(a.id) * 2 + code,
      Intent(this, ApprovalActionReceiver::class.java)
        .putExtra(ApprovalActionReceiver.EXTRA_ID, a.id)
        .putExtra(ApprovalActionReceiver.EXTRA_DECISION, decision)
        .putExtra(ApprovalActionReceiver.EXTRA_TOOL, a.tool),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val str = Strings(config.lang)
    val risk = if (a.risk == "high") str.riskHigh else str.riskMedium
    val body = listOfNotNull(a.summary.ifBlank { null }, a.reason).joinToString("\n")
    val n = NotificationCompat.Builder(this, CHANNEL_APPROVALS)
      .setSmallIcon(R.drawable.tsm_ic_approval)
      .setContentTitle("Approval: ${a.tool}")
      .setContentText(body.ifBlank { risk })
      .setSubText("${config.instanceName} · $risk")
      .setStyle(NotificationCompat.BigTextStyle().bigText(body.ifBlank { risk }))
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(launchIntent(this))
      .addAction(0, str.deny, action("deny", 0))
      .addAction(0, str.approve, action("approve", 1))
      .build()
    try { nm.notify(notificationId(a.id), n) } catch (_: SecurityException) {}
  }
}
