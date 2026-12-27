package dev.toolsmith.approvalwatcher

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

data class PendingApproval(val id: String, val tool: String, val risk: String, val summary: String, val reason: String?)

/** Minimal HTTP client for the runtime's approval API (Bearer token auth). */
object RuntimeClient {
  private fun open(config: WatcherConfig, path: String, method: String): HttpURLConnection {
    val conn = URL(config.baseUrl.trimEnd('/') + path).openConnection() as HttpURLConnection
    conn.requestMethod = method
    conn.connectTimeout = 8000
    conn.readTimeout = 10000
    conn.setRequestProperty("authorization", "Bearer " + config.token)
    conn.setRequestProperty("accept", "application/json")
    return conn
  }

  fun pending(config: WatcherConfig): List<PendingApproval> {
    val conn = open(config, "/api/approvals", "GET")
    try {
      val code = conn.responseCode
      if (code !in 200..299) throw RuntimeException("HTTP $code")
      val body = conn.inputStream.bufferedReader().use { it.readText() }
      val list = JSONObject(body).optJSONArray("approvals") ?: JSONArray()
      val out = ArrayList<PendingApproval>()
      for (i in 0 until list.length()) {
        val a = list.optJSONObject(i) ?: continue
        if (a.optString("status") != "pending") continue
        val tool = a.optString("tool", "tool")
        out.add(PendingApproval(a.optString("id"), tool, a.optString("risk", "medium"), summarize(tool, a.optJSONObject("args"), config.lang), a.optString("reason").ifBlank { null }))
      }
      return out
    } finally {
      conn.disconnect()
    }
  }

  fun decide(config: WatcherConfig, id: String, decision: String) {
    val conn = open(config, "/api/approvals/" + URLEncoder.encode(id, "UTF-8").replace("+", "%20") + "/" + decision, "POST")
    try {
      conn.doOutput = true
      conn.setRequestProperty("content-type", "application/json")
      conn.outputStream.use { it.write(ByteArray(0)) }
      val code = conn.responseCode
      if (code !in 200..299) throw RuntimeException("HTTP $code")
    } finally {
      conn.disconnect()
    }
  }

  /** One line describing the call, like the in-app approval card. */
  private fun summarize(tool: String, args: JSONObject?, lang: String): String {
    if (args == null) return ""
    // browser_upload_file sends local files to a website: name the files and the destination.
    if (tool == "browser_upload_file") {
      val paths = args.optJSONArray("paths")
      val names = (0 until (paths?.length() ?: 0)).mapNotNull { paths?.optString(it)?.substringAfterLast('/') }
      val host = args.optString("expectedHost").ifBlank { if (lang == "en") "a website" else "situs web" }
      val head = if (lang == "en") "Send ${names.size} file${if (names.size == 1) "" else "s"} to $host" else "Kirim ${names.size} file ke $host"
      return (head + ": " + names.joinToString(", ")).take(240)
    }
    for (key in listOf("command", "cmd", "path", "url", "query", "name")) {
      val v = args.opt(key)
      if (v is String && v.isNotBlank()) return v.take(200)
    }
    val keys = args.keys()
    while (keys.hasNext()) {
      val v = args.opt(keys.next())
      if (v is String && v.isNotBlank()) return v.take(200)
    }
    return ""
  }
}
