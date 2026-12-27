package dev.toolsmith.approvalwatcher

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ApprovalWatcherModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ApprovalWatcher")

    Function("start") { baseUrl: String, token: String, instanceName: String, intervalMs: Double, lang: String ->
      WatcherStore.save(context, WatcherConfig(baseUrl, token, instanceName, intervalMs.toLong(), lang))
      ApprovalWatcherService.ensureChannels(context, lang)
      ApprovalWatcherService.stop(context)
      ApprovalWatcherService.start(context)
    }

    Function("stop") {
      WatcherStore.disable(context)
      ApprovalWatcherService.stop(context)
    }

    Function("isEnabled") { WatcherStore.load(context) != null }

    Function("setForeground") { foreground: Boolean ->
      WatcherStore.appInForeground = foreground
      if (!foreground) ApprovalWatcherService.refresh(context)
    }

    Function("isIgnoringBatteryOptimizations") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("requestIgnoreBatteryOptimizations") {
      val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + context.packageName))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }
  }
}
