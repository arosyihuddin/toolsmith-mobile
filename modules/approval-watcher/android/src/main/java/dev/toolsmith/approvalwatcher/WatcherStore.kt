package dev.toolsmith.approvalwatcher

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Watcher settings. The runtime token is encrypted with an Android Keystore key. */
data class WatcherConfig(val baseUrl: String, val token: String, val instanceName: String, val intervalMs: Long, val lang: String = "id")

object WatcherStore {
  private const val PREFS = "toolsmith.approvalWatcher"
  private const val KEY_ALIAS = "toolsmith.approvalWatcher.key"

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun key(): SecretKey {
    val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    gen.init(
      KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build(),
    )
    return gen.generateKey()
  }

  private fun encrypt(plain: String): String {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key())
    val out = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
    return Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(out, Base64.NO_WRAP)
  }

  private fun decrypt(stored: String): String? = try {
    val (iv, data) = stored.split(":", limit = 2)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
    String(cipher.doFinal(Base64.decode(data, Base64.NO_WRAP)), Charsets.UTF_8)
  } catch (e: Exception) {
    null
  }

  fun save(ctx: Context, config: WatcherConfig) {
    prefs(ctx).edit()
      .putString("baseUrl", config.baseUrl)
      .putString("token", encrypt(config.token))
      .putString("instanceName", config.instanceName)
      .putLong("intervalMs", config.intervalMs)
      .putString("lang", config.lang)
      .putBoolean("enabled", true)
      .apply()
  }

  fun load(ctx: Context): WatcherConfig? {
    val p = prefs(ctx)
    if (!p.getBoolean("enabled", false)) return null
    val baseUrl = p.getString("baseUrl", null) ?: return null
    val token = p.getString("token", null)?.let { decrypt(it) } ?: return null
    return WatcherConfig(baseUrl, token, p.getString("instanceName", "Toolsmith") ?: "Toolsmith", p.getLong("intervalMs", 5000), p.getString("lang", "id") ?: "id")
  }

  fun disable(ctx: Context) {
    prefs(ctx).edit().clear().apply()
  }

  @Volatile var appInForeground = false
}
