package dev.toolsmith.approvalwatcher

/** Notification texts in the app's language ("id" or "en"). */
class Strings(lang: String) {
  private val en = lang == "en"
  val channelWatch = if (en) "Approval watcher" else "Pemantau approval"
  val channelWatchDesc = if (en) "Ongoing notification while Toolsmith watches approvals in the background." else "Notifikasi tetap selama Toolsmith memantau approval di latar belakang."
  val channelApprovals = "Approval"
  val channelApprovalsDesc = if (en) "Tool approval requests from the Toolsmith runtime." else "Permintaan approval tool dari runtime Toolsmith."
  val inactive = if (en) "Inactive" else "Tidak aktif"
  fun watching(name: String) = if (en) "Watching $name" else "Memantau $name"
  fun pending(n: Int, name: String) = if (en) "$n approval${if (n == 1) "" else "s"} waiting · $name" else "$n approval menunggu · $name"
  fun unreachable(name: String) = if (en) "Runtime unreachable · $name" else "Runtime tidak terjangkau · $name"
  val riskHigh = if (en) "High risk" else "Risiko tinggi"
  val riskMedium = if (en) "Medium risk" else "Risiko sedang"
  val deny = if (en) "Deny" else "Tolak"
  val approve = if (en) "Approve" else "Izinkan"
  val decisionFailed = if (en) "Could not send decision" else "Gagal mengirim keputusan"
  fun decisionFailedBody(tool: String, reason: String?) =
    if (en) "$tool: ${reason ?: "runtime unreachable"}. Open the app to try again."
    else "$tool: ${reason ?: "runtime tidak terjangkau"}. Buka app untuk mencoba lagi."
}
