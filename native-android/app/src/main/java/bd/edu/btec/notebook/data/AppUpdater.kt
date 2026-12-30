package bd.edu.btec.notebook.data

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

data class AppUpdateInfo(
    val versionCode: Long,
    val versionName: String,
    val apkUrl: String,
    val changelog: String,
    val mandatory: Boolean,
)

object AppUpdater {
    // Check GitHub first (updatable from anywhere without Starter Tier Cloud Run),
    // with Cloud Run as a fallback. The highest versionCode > installed wins.
    private val VERSION_URLS = listOf(
        "https://raw.githubusercontent.com/Tarikul-Islam-Sohag/btec-notebook/main/public/download/version.json",
        "https://btec-notebook-844426524507.asia-east1.run.app/download/version.json",
    )

    private val ALLOWED_APK_PREFIXES = listOf(
        "https://github.com/Tarikul-Islam-Sohag/btec-notebook/releases/download/",
        "https://raw.githubusercontent.com/Tarikul-Islam-Sohag/btec-notebook/",
        "https://btec-notebook-844426524507.asia-east1.run.app/",
        "https://btec-notebook-x6ssdrkqla-de.a.run.app/",
    )

    private const val UPDATE_DIR = "updates"
    private const val UPDATE_APK_NAME = "btec-notebook-update.apk"

    @Suppress("DEPRECATION")
    fun getCurrentVersionCode(context: Context): Long {
        val pkgInfo = context.packageManager.getPackageInfo(context.packageName, 0)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            pkgInfo.longVersionCode
        } else {
            pkgInfo.versionCode.toLong()
        }
    }

    fun getCurrentVersionName(context: Context): String {
        val pkgInfo = context.packageManager.getPackageInfo(context.packageName, 0)
        return pkgInfo.versionName ?: "2.0.2"
    }

    private fun updateFile(context: Context): File {
        val dir = File(context.cacheDir, UPDATE_DIR)
        if (!dir.exists()) dir.mkdirs()
        return File(dir, UPDATE_APK_NAME)
    }

    private fun withCacheBuster(url: String): String {
        val sep = if (url.contains("?")) "&" else "?"
        return "${url}${sep}t=${System.currentTimeMillis()}"
    }

    private fun fetchUpdateFromUrl(urlString: String, currentCode: Long): AppUpdateInfo? {
        return try {
            val conn = (URL(withCacheBuster(urlString)).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 8000
                instanceFollowRedirects = true
                useCaches = false
                setRequestProperty("Cache-Control", "no-cache")
                setRequestProperty("Pragma", "no-cache")
            }
            try {
                if (conn.responseCode !in 200..299) return null
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val remoteCode = json.optLong("versionCode", 0L)
                val remoteName = json.optString("versionName", "")
                val apkUrl = json.optString("apkUrl", "")
                val changelog = json.optString("changelog", "Bug fixes and improvements.")
                val mandatory = json.optBoolean("mandatory", false)

                if (remoteCode <= currentCode) return null
                if (remoteName.isBlank() || ALLOWED_APK_PREFIXES.none { apkUrl.startsWith(it) }) {
                    return null
                }

                AppUpdateInfo(
                    versionCode = remoteCode,
                    versionName = remoteName,
                    apkUrl = apkUrl,
                    changelog = changelog,
                    mandatory = mandatory,
                )
            } finally {
                conn.disconnect()
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun checkForUpdate(context: Context): AppUpdateInfo? = withContext(Dispatchers.IO) {
        val currentCode = getCurrentVersionCode(context)
        var best: AppUpdateInfo? = null
        for (feedUrl in VERSION_URLS) {
            val candidate = fetchUpdateFromUrl(feedUrl, currentCode)
            if (candidate != null && (best == null || candidate.versionCode > best.versionCode)) {
                best = candidate
            }
        }
        if (best == null) {
            // Clean up stale cached APK and partial downloads after successful update
            val dir = File(context.cacheDir, UPDATE_DIR)
            val cached = File(dir, UPDATE_APK_NAME)
            if (cached.exists()) cached.delete()
            val part = File(dir, "$UPDATE_APK_NAME.part")
            if (part.exists()) part.delete()
        }
        best
    }

    suspend fun downloadApk(
        context: Context,
        apkUrl: String,
        onProgress: (Float) -> Unit,
    ): File = withContext(Dispatchers.IO) {
        require(ALLOWED_APK_PREFIXES.any { apkUrl.startsWith(it) }) {
            "Untrusted update URL."
        }
        val target = updateFile(context)
        val temp = File(target.parentFile, "$UPDATE_APK_NAME.part")
        if (temp.exists()) temp.delete()

        val conn = (URL(withCacheBuster(apkUrl)).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15000
            readTimeout = 30000
            instanceFollowRedirects = true
            useCaches = false
            setRequestProperty("Cache-Control", "no-cache")
            setRequestProperty("Pragma", "no-cache")
            setRequestProperty("Accept-Encoding", "identity")
        }
        try {
            if (conn.responseCode !in 200..299) {
                throw IllegalStateException("Download failed (HTTP ${conn.responseCode})")
            }
            val total = conn.contentLengthLong
            var downloaded = 0L
            var lastPercent = -1
            conn.inputStream.use { input ->
                FileOutputStream(temp).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        downloaded += read
                        if (total > 0L) {
                            val fraction = (downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f)
                            val pct = (fraction * 100).toInt()
                            if (pct != lastPercent) {
                                lastPercent = pct
                                withContext(Dispatchers.Main) { onProgress(fraction) }
                            }
                        }
                    }
                    output.flush()
                }
            }
            if (downloaded < 100_000L || (total > 0L && downloaded != total)) {
                temp.delete()
                throw IllegalStateException("Downloaded APK is incomplete.")
            }
            val header = ByteArray(4)
            val headerRead = temp.inputStream().use { it.read(header) }
            if (headerRead != 4 || header[0] != 'P'.code.toByte() || header[1] != 'K'.code.toByte()) {
                temp.delete()
                throw IllegalStateException("Downloaded file is not a valid APK.")
            }
            if (target.exists()) target.delete()
            if (!temp.renameTo(target)) {
                temp.copyTo(target, overwrite = true)
                temp.delete()
            }
            withContext(Dispatchers.Main) { onProgress(1f) }
            target
        } catch (t: Throwable) {
            if (temp.exists()) temp.delete()
            throw t
        } finally {
            conn.disconnect()
        }
    }

    fun canInstallPackages(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun openInstallPermissionSettings(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try {
                context.startActivity(intent)
            } catch (_: ActivityNotFoundException) {
                val fallback = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:${context.packageName}"),
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            }
        }
    }

    fun installApk(context: Context, apkFile: File) {
        require(apkFile.exists() && apkFile.isFile && apkFile.length() >= 100_000L) {
            "Update file is missing or corrupted. Please download again."
        }
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile,
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            clipData = ClipData.newRawUri("APK", uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            throw IllegalStateException("No package installer available on this device.", e)
        }
    }
}
