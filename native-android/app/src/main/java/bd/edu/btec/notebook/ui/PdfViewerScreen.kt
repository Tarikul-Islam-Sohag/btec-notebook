package bd.edu.btec.notebook.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.provider.MediaStore
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.automirrored.outlined.RotateRight
import androidx.compose.material.icons.automirrored.outlined.StickyNote2
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt
import androidx.core.content.FileProvider
import bd.edu.btec.notebook.data.DrivePdfPageCounts
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

data class PdfViewerTarget(
    val title: String,
    val originalUrl: String,
    val directPdfUrl: String? = null,
    val subjectCode: String = "PDF",
    val platform: String = "Drive",
    val category: String = "",
)

private class NativePdfHandle(
    val pfd: ParcelFileDescriptor,
    val renderer: PdfRenderer,
)

private enum class ReadingTheme(val label: String, val swatch: Long) {
    LIGHT("Light", 0xFFFFFFFFL),
    SEPIA("Sepia", 0xFFF4E6D2L),
    NIGHT("Dark", 0xFF0A0A0AL),
}

private enum class PdfViewMode {
    VERTICAL,
    HORIZONTAL,
}

private enum class PdfAnnotTool(val label: String) {
    NONE("Read"),
    HIGHLIGHT("Highlight"),
    UNDERLINE("Underline"),
    STRIKE("Strike"),
}

private enum class DrawerTab(val label: String) {
    THUMBNAILS("Pages"),
    BOOKMARKS("Saved"),
    NOTES("Notes"),
    OUTLINE("Outline"),
}

private data class PdfStickyNote(
    val id: String,
    val page: Int,
    val text: String,
    val date: String,
)

private data class PdfStrokeAnnotation(
    val id: String,
    val page: Int,
    val tool: PdfAnnotTool,
    val colorHex: Long,
    val x1: Float,
    val y1: Float,
    val x2: Float,
    val y2: Float,
    val points: List<Pair<Float, Float>> = emptyList(),
    val strokeWidth: Float = 0.032f,
)

private val HIGHLIGHT_SWATCHES = listOf(
    0xFFEF4444L to "Red",
    0xFFFACC15L to "Yellow",
    0xFF991B1BL to "Dark Red",
    0xFF22C55EL to "Green",
    0xFF06B6D4L to "Cyan",
)

private val HIGHLIGHT_THICKNESSES = listOf(
    Triple(0.018f, "Thin", 8),
    Triple(0.032f, "Medium", 12),
    Triple(0.048f, "Thick", 16),
    Triple(0.068f, "Extra Thick", 20),
)

fun extractDriveFileId(url: String): String? {
    val m1 = Regex("/file/d/([a-zA-Z0-9_-]{15,})").find(url)
    if (m1 != null) return m1.groupValues[1]
    val m2 = Regex("[?&]id=([a-zA-Z0-9_-]{15,})").find(url)
    if (m2 != null) return m2.groupValues[1]
    return null
}

private fun resolveDirectPdfUrl(target: PdfViewerTarget): String? {
    if (!target.directPdfUrl.isNullOrBlank()) return target.directPdfUrl
    val path = try { Uri.parse(target.originalUrl).path.orEmpty() } catch (_: Exception) { target.originalUrl }
    if (path.lowercase().endsWith(".pdf")) return target.originalUrl
    val id = extractDriveFileId(target.originalUrl) ?: return null
    return "https://drive.usercontent.google.com/download?id=$id&export=download&confirm=t"
}

private fun extractDriveConfirmUrl(html: String, driveId: String): String? {
    val actionMatch = Regex("<form[^>]*id=[\"']download-form[\"'][^>]*action=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE).find(html)
    val uuidMatch = Regex("name=[\"']uuid[\"'][^>]*value=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE).find(html)
        ?: Regex("value=[\"']([^\"']+)[\"'][^>]*name=[\"']uuid[\"']", RegexOption.IGNORE_CASE).find(html)
    if (actionMatch != null && uuidMatch != null) {
        val base = actionMatch.groupValues[1].replace("&amp;", "&")
        val uuid = Uri.encode(uuidMatch.groupValues[1])
        val sep = if (base.contains("?")) "&" else "?"
        return "${base}${sep}id=${Uri.encode(driveId)}&export=download&confirm=t&uuid=$uuid"
    }
    if (uuidMatch != null) {
        val uuid = Uri.encode(uuidMatch.groupValues[1])
        return "https://drive.usercontent.google.com/download?id=${Uri.encode(driveId)}&export=download&confirm=t&uuid=$uuid"
    }
    val confirmMatch = Regex("name=[\"']confirm[\"'][^>]*value=[\"']([^\"']+)[\"']", RegexOption.IGNORE_CASE).find(html)
        ?: Regex("(?:[?&]|&amp;)confirm=([a-zA-Z0-9_-]+)", RegexOption.IGNORE_CASE).find(html)
    if (confirmMatch != null) {
        val confirm = Uri.encode(confirmMatch.groupValues[1])
        return "https://drive.google.com/uc?export=download&confirm=$confirm&id=${Uri.encode(driveId)}"
    }
    return null
}

private fun mergeCookies(existing: List<String>, setCookies: List<String>?): List<String> {
    if (setCookies.isNullOrEmpty()) return existing
    val map = LinkedHashMap<String, String>()
    existing.forEach { c ->
        val p = c.split("=", limit = 2)
        if (p.size == 2) map[p[0].trim()] = p[1].trim()
    }
    setCookies.forEach { header ->
        val first = header.substringBefore(";").trim()
        val p = first.split("=", limit = 2)
        if (p.size == 2) map[p[0].trim()] = p[1].trim()
    }
    return map.entries.map { "${it.key}=${it.value}" }
}

private fun downloadUrlWithDriveConfirm(
    targetUrl: String,
    temp: File,
    driveId: String?,
    onProgress: (Float) -> Unit,
    checkActive: () -> Unit,
    depth: Int = 0,
    cookies: List<String> = emptyList(),
) {
    checkActive()
    if (depth > 5) throw IllegalStateException("Too many redirects while downloading PDF.")
    val conn = (URL(targetUrl).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15000
        readTimeout = 30000
        instanceFollowRedirects = false
        setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) BTEC-NOTEBOOK-Android")
        if (cookies.isNotEmpty()) setRequestProperty("Cookie", cookies.joinToString("; "))
    }
    try {
        checkActive()
        val code = conn.responseCode
        val nextCookies = mergeCookies(cookies, conn.headerFields["Set-Cookie"])
        if (code in 300..399) {
            val loc = conn.getHeaderField("Location")
            if (!loc.isNullOrBlank()) {
                val resolved = URL(URL(targetUrl), loc).toString()
                conn.disconnect()
                downloadUrlWithDriveConfirm(resolved, temp, driveId, onProgress, checkActive, depth + 1, nextCookies)
                return
            }
        }
        if (code !in 200..299) {
            throw IllegalStateException("Could not load PDF (HTTP $code).")
        }
        val contentType = conn.contentType.orEmpty().lowercase()
        if (contentType.contains("text/html") && !driveId.isNullOrBlank() && depth < 4) {
            val html = conn.inputStream.bufferedReader().use { it.readText().take(200_000) }
            checkActive()
            val nextUrl = extractDriveConfirmUrl(html, driveId)
                ?: if (!targetUrl.contains("drive.google.com/uc")) "https://drive.google.com/uc?export=download&id=$driveId&confirm=t" else null
            conn.disconnect()
            if (nextUrl != null) {
                downloadUrlWithDriveConfirm(nextUrl, temp, driveId, onProgress, checkActive, depth + 1, nextCookies)
                return
            }
            throw IllegalStateException("This file requires Google Drive to open (private, non-PDF, or large file).")
        }
        val total = conn.contentLengthLong
        var downloaded = 0L
        conn.inputStream.use { input ->
            FileOutputStream(temp).use { output ->
                val buf = ByteArray(16 * 1024)
                while (true) {
                    checkActive()
                    val read = input.read(buf)
                    if (read <= 0) break
                    output.write(buf, 0, read)
                    downloaded += read
                    if (total > 0) {
                        onProgress((downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f))
                    }
                }
                output.flush()
            }
        }
        if (total > 0L && downloaded < total) {
            temp.delete()
            throw IllegalStateException("PDF download was interrupted. Please check your connection and try again.")
        }
        if (!isPdfFile(temp) && !driveId.isNullOrBlank() && depth < 4 && temp.length() < 512_000L) {
            val html = try { temp.readText() } catch (_: Exception) { "" }
            temp.delete()
            val nextUrl = extractDriveConfirmUrl(html, driveId)
                ?: if (!targetUrl.contains("drive.google.com/uc")) "https://drive.google.com/uc?export=download&id=$driveId&confirm=t" else null
            conn.disconnect()
            if (nextUrl != null) {
                downloadUrlWithDriveConfirm(nextUrl, temp, driveId, onProgress, checkActive, depth + 1, nextCookies)
                return
            }
        }
    } finally {
        try { conn.disconnect() } catch (_: Exception) {}
    }
}

private const val MAX_CACHED_PDFS = 10

private fun prunePdfCache(dir: File, keepFile: File? = null) {
    try {
        val now = System.currentTimeMillis()
        dir.listFiles()?.forEach { f ->
            if (f.name.endsWith(".part") && f != keepFile && (now - f.lastModified() > 120_000L)) {
                f.delete()
            }
        }
        val pdfs = dir.listFiles { f -> f.isFile && f.name.endsWith(".pdf") }
            ?.sortedByDescending { it.lastModified() }
            ?: return
        if (pdfs.size > MAX_CACHED_PDFS) {
            pdfs.drop(MAX_CACHED_PDFS).forEach { old ->
                if (old != keepFile) old.delete()
            }
        }
    } catch (_: Exception) {
    }
}

private suspend fun downloadPdfToCache(
    context: Context,
    url: String,
    isClosed: AtomicBoolean,
    onProgress: (Float) -> Unit,
): File = withContext(Dispatchers.IO) {
    val ctx = currentCoroutineContext()
    val checkActive: () -> Unit = {
        ctx.ensureActive()
        if (isClosed.get()) throw CancellationException("PDF viewer closed")
    }
    checkActive()
    val dir = File(context.cacheDir, "pdf_preview")
    if (!dir.exists()) dir.mkdirs()
    val safeName = url.hashCode().toString().replace("-", "n") + ".pdf"
    val file = File(dir, safeName)
    if (file.exists() && file.length() > 1000L && isPdfFile(file)) {
        file.setLastModified(System.currentTimeMillis())
        prunePdfCache(dir, keepFile = file)
        onProgress(1f)
        return@withContext file
    }

    val temp = File(dir, "$safeName.${System.nanoTime()}.part")
    try {
        val driveId = extractDriveFileId(url)
        downloadUrlWithDriveConfirm(url, temp, driveId, onProgress, checkActive)
        checkActive()
        if (!isPdfFile(temp)) {
            temp.delete()
            throw IllegalStateException("This file requires Google Drive to open (private, non-PDF, or large file).")
        }
        if (file.exists()) file.delete()
        if (!temp.renameTo(file)) {
            temp.copyTo(file, overwrite = true)
            temp.delete()
        }
        if (!file.exists() || !isPdfFile(file)) {
            file.delete()
            throw IllegalStateException("Downloaded PDF cache could not be verified.")
        }
        file.setLastModified(System.currentTimeMillis())
        prunePdfCache(dir, keepFile = file)
        onProgress(1f)
        file
    } catch (t: Throwable) {
        try { temp.delete() } catch (_: Exception) {}
        throw t
    }
}

private fun isPdfFile(file: File): Boolean {
    if (!file.isFile || file.length() < 32L) return false
    return try {
        val header = ByteArray(1024)
        val read = file.inputStream().use { it.read(header) }
        read >= 5 && String(header, 0, read, Charsets.ISO_8859_1).contains("%PDF-")
    } catch (_: Exception) {
        false
    }
}

private fun readingColorFilter(theme: ReadingTheme): ColorFilter? = when (theme) {
    ReadingTheme.LIGHT -> null
    ReadingTheme.NIGHT -> ColorFilter.colorMatrix(
        ColorMatrix(
            floatArrayOf(
                -0.90f, 0f, 0f, 0f, 235f,
                0f, -0.90f, 0f, 0f, 235f,
                0f, 0f, -0.90f, 0f, 235f,
                0f, 0f, 0f, 1f, 0f,
            ),
        ),
    )
    ReadingTheme.SEPIA -> ColorFilter.colorMatrix(
        ColorMatrix(
            floatArrayOf(
                0.96f, 0.08f, 0.04f, 0f, 0f,
                0.04f, 0.90f, 0.04f, 0f, 0f,
                0.02f, 0.04f, 0.76f, 0f, 0f,
                0f, 0f, 0f, 1f, 0f,
            ),
        ),
    )
}

private fun savePdfForOffline(context: Context, cachedFile: File, title: String) {
    val stripped = title.trim().removeSuffix(".pdf").removeSuffix(".PDF")
    val cleanBase = stripped
        .replace(Regex("[^\\p{L}\\p{N}._-]+"), "_")
        .trim('_', '.', ' ')
        .take(120)
        .ifBlank { "BTEC_Document" }
    val cleanName = "$cleanBase.pdf"
    try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = context.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/BTEC-NOTEBOOK")
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            if (uri != null) {
                try {
                    val out = resolver.openOutputStream(uri)
                        ?: throw IllegalStateException("Unable to open Downloads output stream.")
                    out.use { stream ->
                        cachedFile.inputStream().use { it.copyTo(stream) }
                    }
                    val doneValues = ContentValues().apply {
                        put(MediaStore.Downloads.IS_PENDING, 0)
                    }
                    resolver.update(uri, doneValues, null, null)
                    Toast.makeText(context, "Saved to Downloads/BTEC-NOTEBOOK", Toast.LENGTH_SHORT).show()
                    return
                } catch (e: Exception) {
                    try { resolver.delete(uri, null, null) } catch (_: Exception) {}
                    throw e
                }
            }
        }
        val destDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.filesDir
        val dest = File(destDir, cleanName)
        cachedFile.copyTo(dest, overwrite = true)
        Toast.makeText(context, "Saved offline: $cleanName", Toast.LENGTH_SHORT).show()
    } catch (e: Exception) {
        Toast.makeText(context, "Save failed: ${e.message}", Toast.LENGTH_SHORT).show()
    }
}

private fun printPdfFile(context: Context, cachedFile: File, title: String) {
    try {
        val printManager = context.getSystemService(Context.PRINT_SERVICE) as PrintManager
        val adapter = object : PrintDocumentAdapter() {
            override fun onLayout(
                oldAttributes: PrintAttributes?,
                newAttributes: PrintAttributes,
                cancellationSignal: CancellationSignal?,
                callback: LayoutResultCallback,
                extras: Bundle?,
            ) {
                if (cancellationSignal?.isCanceled == true) {
                    callback.onLayoutCancelled()
                    return
                }
                val docName = if (title.lowercase().endsWith(".pdf")) title else "$title.pdf"
                val info = PrintDocumentInfo.Builder(docName)
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                    .build()
                callback.onLayoutFinished(info, true)
            }

            override fun onWrite(
                pages: Array<out PageRange>?,
                destination: ParcelFileDescriptor,
                cancellationSignal: CancellationSignal?,
                callback: WriteResultCallback,
            ) {
                if (cancellationSignal?.isCanceled == true) {
                    callback.onWriteCancelled()
                    return
                }
                try {
                    FileInputStream(cachedFile).use { input ->
                        FileOutputStream(destination.fileDescriptor).use { output ->
                            val buf = ByteArray(16 * 1024)
                            while (true) {
                                if (cancellationSignal?.isCanceled == true) {
                                    callback.onWriteCancelled()
                                    return
                                }
                                val read = input.read(buf)
                                if (read <= 0) break
                                output.write(buf, 0, read)
                            }
                            output.flush()
                        }
                    }
                    callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: Exception) {
                    callback.onWriteFailed(e.message)
                }
            }
        }
        printManager.print(title, adapter, PrintAttributes.Builder().build())
    } catch (e: Exception) {
        Toast.makeText(context, "Print unavailable: ${e.message}", Toast.LENGTH_SHORT).show()
    }
}

private fun sharePdf(context: Context, target: PdfViewerTarget, cachedFile: File?) {
    try {
        if (cachedFile != null && cachedFile.exists()) {
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                cachedFile,
            )
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "application/pdf"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, target.title)
                putExtra(Intent.EXTRA_TEXT, "${target.title}\n${target.originalUrl}")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(Intent.createChooser(intent, "Share PDF"))
        } else {
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, target.title)
                putExtra(Intent.EXTRA_TEXT, "${target.title}\n${target.originalUrl}")
            }
            context.startActivity(Intent.createChooser(intent, "Share link"))
        }
    } catch (_: Exception) {
        Toast.makeText(context, "Unable to share right now", Toast.LENGTH_SHORT).show()
    }
}

private fun loadBookmarks(prefs: android.content.SharedPreferences, key: String): List<Int> {
    return try {
        val raw = prefs.getString("${key}_bookmarks", "[]") ?: "[]"
        val arr = JSONArray(raw)
        List(arr.length()) { arr.getInt(it) }.sorted()
    } catch (_: Exception) {
        emptyList()
    }
}

private fun saveBookmarks(prefs: android.content.SharedPreferences, key: String, items: List<Int>) {
    val arr = JSONArray()
    items.sorted().forEach { arr.put(it) }
    prefs.edit().putString("${key}_bookmarks", arr.toString()).apply()
}

private fun loadNotes(prefs: android.content.SharedPreferences, key: String): List<PdfStickyNote> {
    return try {
        val raw = prefs.getString("${key}_notes", "[]") ?: "[]"
        val arr = JSONArray(raw)
        List(arr.length()) { idx ->
            val o = arr.getJSONObject(idx)
            PdfStickyNote(o.getString("id"), o.getInt("page"), o.getString("text"), o.getString("date"))
        }
    } catch (_: Exception) {
        emptyList()
    }
}

private fun saveNotes(prefs: android.content.SharedPreferences, key: String, items: List<PdfStickyNote>) {
    val arr = JSONArray()
    items.forEach { n ->
        arr.put(
            JSONObject().apply {
                put("id", n.id)
                put("page", n.page)
                put("text", n.text)
                put("date", n.date)
            },
        )
    }
    prefs.edit().putString("${key}_notes", arr.toString()).apply()
}

private fun loadAnnotations(prefs: android.content.SharedPreferences, key: String): List<PdfStrokeAnnotation> {
    return try {
        val raw = prefs.getString("${key}_annots", "[]") ?: "[]"
        val arr = JSONArray(raw)
        buildList {
            for (idx in 0 until arr.length()) {
                val o = arr.optJSONObject(idx) ?: continue
                val tool = runCatching { PdfAnnotTool.valueOf(o.optString("tool", "HIGHLIGHT")) }
                    .getOrDefault(PdfAnnotTool.HIGHLIGHT)
                val ptsArr = o.optJSONArray("points")
                val parsedPts = if (ptsArr != null) {
                    buildList {
                        for (j in 0 until ptsArr.length()) {
                            val ptObj = ptsArr.optJSONObject(j) ?: continue
                            add(
                                ptObj.optDouble("x", 0.0).toFloat().coerceIn(0f, 1f) to
                                    ptObj.optDouble("y", 0.0).toFloat().coerceIn(0f, 1f),
                            )
                        }
                    }
                } else {
                    emptyList()
                }
                add(
                    PdfStrokeAnnotation(
                        id = o.optString("id", "$idx"),
                        page = o.optInt("page", 1),
                        tool = tool,
                        colorHex = o.optLong("colorHex", 0xFFFACC15L),
                        x1 = o.optDouble("x1", 0.0).toFloat().coerceIn(0f, 1f),
                        y1 = o.optDouble("y1", 0.0).toFloat().coerceIn(0f, 1f),
                        x2 = o.optDouble("x2", 0.0).toFloat().coerceIn(0f, 1f),
                        y2 = o.optDouble("y2", 0.0).toFloat().coerceIn(0f, 1f),
                        points = parsedPts,
                        strokeWidth = o.optDouble("strokeWidth", 0.032).toFloat().coerceIn(0.012f, 0.09f),
                    )
                )
            }
        }
    } catch (_: Exception) {
        emptyList()
    }
}

private fun saveAnnotations(prefs: android.content.SharedPreferences, key: String, items: List<PdfStrokeAnnotation>) {
    val arr = JSONArray()
    items.forEach { a ->
        arr.put(
            JSONObject().apply {
                put("id", a.id)
                put("page", a.page)
                put("tool", a.tool.name)
                put("colorHex", a.colorHex)
                put("x1", a.x1.toDouble())
                put("y1", a.y1.toDouble())
                put("x2", a.x2.toDouble())
                put("y2", a.y2.toDouble())
                if (a.points.isNotEmpty()) {
                    val pArr = JSONArray()
                    a.points.forEach { (px, py) ->
                        pArr.put(JSONObject().apply { put("x", px.toDouble()); put("y", py.toDouble()) })
                    }
                    put("points", pArr)
                }
                put("strokeWidth", a.strokeWidth.toDouble())
            },
        )
    }
    prefs.edit().putString("${key}_annots", arr.toString()).apply()
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PdfViewerScreen(
    target: PdfViewerTarget,
    isPinned: Boolean = false,
    onTogglePin: (() -> Unit)? = null,
    onReport: (() -> Unit)? = null,
    onBack: () -> Unit,
    onOpenExternal: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val progressPrefs = remember { context.getSharedPreferences("btec_pdf_progress", Context.MODE_PRIVATE) }
    val progressKey = remember(target.originalUrl) { target.originalUrl.hashCode().toString() }

    var loading by remember(target) { mutableStateOf(true) }
    var downloadProgress by remember(target) { mutableFloatStateOf(0f) }
    var errorMsg by remember(target) { mutableStateOf<String?>(null) }
    var cachedFile by remember(target) { mutableStateOf<File?>(null) }
    var pageCount by remember(target) { mutableIntStateOf(0) }
    var renderer by remember(target) { mutableStateOf<PdfRenderer?>(null) }

    // True focal-point zoom + pan state
    var zoom by remember(target) { mutableFloatStateOf(1f) }
    var panOffset by remember(target) { mutableStateOf(Offset.Zero) }
    var viewportWidthPx by remember { mutableFloatStateOf(1f) }
    var viewportHeightPx by remember { mutableFloatStateOf(1f) }

    var fitPage by remember(target) { mutableStateOf(false) }
    var rotation by remember(target) { mutableIntStateOf(0) }
    var viewMode by remember(target) { mutableStateOf(PdfViewMode.VERTICAL) }
    var readingTheme by remember(target) { mutableStateOf(ReadingTheme.LIGHT) }
    var showChrome by remember(target) { mutableStateOf(true) }

    var moreMenuExpanded by remember { mutableStateOf(false) }
    var searchOpen by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    var drawerOpen by remember { mutableStateOf(false) }
    var drawerTab by remember { mutableStateOf(DrawerTab.THUMBNAILS) }
    var toolsSheetOpen by remember { mutableStateOf(false) }
    var goToPageDialogOpen by remember { mutableStateOf(false) }
    var goToPageInput by remember { mutableStateOf("") }

    var annotBarOpen by remember { mutableStateOf(false) }
    var annotTool by remember { mutableStateOf(PdfAnnotTool.NONE) }
    var annotColorHex by remember { mutableLongStateOf(HIGHLIGHT_SWATCHES[1].first) }
    var highlightThickness by remember {
        mutableFloatStateOf(progressPrefs.getFloat("hl_thickness", 0.032f).coerceIn(0.015f, 0.08f))
    }
    val hostView = LocalView.current
    val haptics = LocalHapticFeedback.current
    var keepScreenOn by remember { mutableStateOf(progressPrefs.getBoolean("keep_screen_on", false)) }
    DisposableEffect(keepScreenOn, hostView) {
        hostView.keepScreenOn = keepScreenOn
        onDispose { hostView.keepScreenOn = false }
    }
    var noteDialogOpen by remember { mutableStateOf(false) }
    var noteDraft by remember { mutableStateOf("") }
    var textSheetOpen by remember { mutableStateOf(false) }
    var textSheetPage by remember { mutableIntStateOf(1) }
    var extractedTextLoading by remember { mutableStateOf(false) }
    var extractedPageText by remember { mutableStateOf("") }
    val extractedTextCache = remember(target) { java.util.concurrent.ConcurrentHashMap<Int, String>() }

    var activeSelection by remember(target) { mutableStateOf<ActiveTextSelection?>(null) }
    var isDraggingHandle by remember(target) { mutableStateOf(false) }
    var handleDragRootY by remember(target) { mutableFloatStateOf(Float.NaN) }
    var viewportRootTop by remember(target) { mutableFloatStateOf(0f) }
    var viewportRootBottom by remember(target) { mutableFloatStateOf(0f) }
    var selectionRootRect by remember(target) { mutableStateOf<Rect?>(null) }
    val textWordCache = remember(target) { java.util.concurrent.ConcurrentHashMap<Int, List<PdfTextWord>>() }

    LaunchedEffect(annotTool, rotation, viewMode) {
        if (annotTool != PdfAnnotTool.NONE) {
            activeSelection = null
            selectionRootRect = null
            isDraggingHandle = false
        }
    }

    // Intercept system Back for internal sheets/menus/drawers/selection before closing the PDF viewer itself
    val hasInternalPdfOverlay = activeSelection != null || textSheetOpen || moreMenuExpanded || noteDialogOpen || goToPageDialogOpen || toolsSheetOpen || (showChrome && (searchOpen || annotBarOpen)) || drawerOpen
    BackHandler(enabled = hasInternalPdfOverlay) {
        when {
            activeSelection != null -> {
                activeSelection = null
                selectionRootRect = null
                isDraggingHandle = false
            }
            textSheetOpen -> textSheetOpen = false
            moreMenuExpanded -> moreMenuExpanded = false
            noteDialogOpen -> noteDialogOpen = false
            goToPageDialogOpen -> goToPageDialogOpen = false
            toolsSheetOpen -> toolsSheetOpen = false
            showChrome && searchOpen -> {
                searchOpen = false
                searchQuery = ""
            }
            showChrome && annotBarOpen -> {
                annotBarOpen = false
                annotTool = PdfAnnotTool.NONE
            }
            drawerOpen -> drawerOpen = false
        }
    }

    var bookmarks by remember(progressKey) { mutableStateOf(loadBookmarks(progressPrefs, progressKey)) }
    var notes by remember(progressKey) { mutableStateOf(loadNotes(progressPrefs, progressKey)) }
    var annotations by remember(progressKey) { mutableStateOf(loadAnnotations(progressPrefs, progressKey)) }

    var toastMsg by remember(target) { mutableStateOf<String?>(null) }
    val renderMutex = remember(target) { Mutex() }
    val textMutex = remember(target) { Mutex() }
    val isClosed = remember(target) { AtomicBoolean(false) }
    val nativeHandleRef = remember(target) { AtomicReference<NativePdfHandle?>(null) }
    val pdDocRef = remember(target) { AtomicReference<PDDocument?>(null) }
    val textLineCache = remember(target) { java.util.concurrent.ConcurrentHashMap<Int, List<PdfTextLine>>() }

    val listState = rememberLazyListState()
    val pagerState = rememberPagerState(initialPage = 0, pageCount = { max(1, pageCount) })
    val densityLocal = LocalDensity.current

    // Smooth auto-scroll while dragging a selection handle within ~44dp of top/bottom edge
    LaunchedEffect(isDraggingHandle, viewMode) {
        if (!isDraggingHandle || viewMode != PdfViewMode.VERTICAL) return@LaunchedEffect
        val edgePx = with(densityLocal) { 48.dp.toPx() }
        val maxSpeedPx = with(densityLocal) { 14.dp.toPx() }
        while (isDraggingHandle) {
            val hy = handleDragRootY
            val vTop = viewportRootTop
            val vBot = viewportRootBottom
            if (hy.isFinite() && vBot > vTop) {
                val distTop = hy - vTop
                val distBot = vBot - hy
                val delta = when {
                    distTop < edgePx -> -maxSpeedPx * ((edgePx - distTop) / edgePx).coerceIn(0.15f, 1.35f)
                    distBot < edgePx -> maxSpeedPx * ((edgePx - distBot) / edgePx).coerceIn(0.15f, 1.35f)
                    else -> 0f
                }
                if (delta != 0f) {
                    listState.dispatchRawDelta(delta)
                }
            }
            kotlinx.coroutines.delay(16L)
        }
    }

    val currentPage by remember {
        derivedStateOf {
            if (pageCount == 0) {
                0
            } else if (viewMode == PdfViewMode.VERTICAL) {
                (listState.firstVisibleItemIndex + 1).coerceIn(1, pageCount)
            } else {
                (pagerState.currentPage + 1).coerceIn(1, pageCount)
            }
        }
    }

    fun clampOffset(raw: Offset, scale: Float): Offset {
        val safeScale = if (scale.isFinite()) scale.coerceIn(1f, 4f) else 1f
        val safeX = if (raw.x.isFinite()) raw.x else 0f
        val safeY = if (raw.y.isFinite()) raw.y else 0f
        val maxX = ((viewportWidthPx * (safeScale - 1f)) / 2f).coerceAtLeast(0f)
        val maxY = ((viewportHeightPx * (safeScale - 1f)) / 2f).coerceAtLeast(0f)
        return Offset(
            x = safeX.coerceIn(-maxX, maxX),
            y = safeY.coerceIn(-maxY, maxY),
        )
    }

    fun applyZoomAt(newScaleRaw: Float, focalPoint: Offset, panDelta: Offset = Offset.Zero) {
        if (!newScaleRaw.isFinite() ||
            !focalPoint.x.isFinite() || !focalPoint.y.isFinite() ||
            !panDelta.x.isFinite() || !panDelta.y.isFinite()
        ) {
            return
        }
        val newScale = newScaleRaw.coerceIn(1f, 4f)
        if (newScale <= 1.01f) {
            zoom = 1f
            panOffset = Offset.Zero
            return
        }
        val oldScale = if (zoom.isFinite() && zoom > 0.01f) zoom else 1f
        val appliedZoom = newScale / oldScale
        val center = Offset(viewportWidthPx / 2f, viewportHeightPx / 2f)
        val rel = focalPoint - center - panOffset
        val rawOffset = panOffset + panDelta + rel * (1f - appliedZoom)
        zoom = newScale
        panOffset = clampOffset(rawOffset, newScale)
    }

    fun resetZoom() {
        zoom = 1f
        panOffset = Offset.Zero
    }

    fun saveProgress(index: Int, offset: Int) {
        if (pageCount <= 0) return
        progressPrefs.edit()
            .putInt("${progressKey}_page", index.coerceIn(0, pageCount - 1))
            .putInt("${progressKey}_offset", offset.coerceAtLeast(0))
            .apply()
    }

    fun jumpToPage(pageOneBased: Int) {
        if (pageCount <= 0) return
        val idx = (pageOneBased - 1).coerceIn(0, pageCount - 1)
        scope.launch {
            if (viewMode == PdfViewMode.VERTICAL) listState.scrollToItem(idx)
            else pagerState.scrollToPage(idx)
        }
    }

    val searchResults = remember(searchQuery, notes, bookmarks, pageCount) {
        val q = searchQuery.trim().lowercase()
        if (q.isEmpty()) emptyList()
        else {
            val noteHits = notes.filter { it.text.lowercase().contains(q) }.map { it.page to "Note: ${it.text.take(40)}" }
            val bmHits = bookmarks.filter { "page $it".contains(q) }.map { it to "Bookmark: Page $it" }
            val pageNum = q.toIntOrNull()?.takeIf { it in 1..pageCount }?.let { listOf(it to "Go to Page $it") } ?: emptyList()
            (pageNum + noteHits + bmHits).distinctBy { it.first to it.second }
        }
    }
    var searchHitIndex by remember(searchQuery, searchResults.size) { mutableIntStateOf(0) }

    var hasRestoredProgress by remember(progressKey) { mutableStateOf(false) }
    var pendingRestorePage by remember(progressKey) { mutableIntStateOf(0) }
    var pendingRestoreOffset by remember(progressKey) { mutableIntStateOf(0) }

    LaunchedEffect(target) {
        loading = true
        hasRestoredProgress = false
        downloadProgress = 0f
        errorMsg = null

        val savedPage = progressPrefs.getInt("${progressKey}_page", 0)
        val savedOffset = progressPrefs.getInt("${progressKey}_offset", 0)
        pendingRestorePage = savedPage
        pendingRestoreOffset = savedOffset

        val directUrl = resolveDirectPdfUrl(target)
        if (directUrl == null) {
            errorMsg = "In-app preview is available for PDF links. Tap below to open externally."
            loading = false
            return@LaunchedEffect
        }
        try {
            val file = downloadPdfToCache(context, directUrl, isClosed) { p -> downloadProgress = p }
            val openedPair = withContext(Dispatchers.IO) {
                renderMutex.withLock {
                    if (isClosed.get() || !coroutineContext.isActive) return@withLock null
                    val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                    try {
                        val pdfRenderer = PdfRenderer(fd)
                        val count = pdfRenderer.pageCount
                        val handle = NativePdfHandle(fd, pdfRenderer)
                        nativeHandleRef.getAndSet(handle)?.let { old ->
                            try { old.renderer.close() } catch (_: Exception) {}
                            try { old.pfd.close() } catch (_: Exception) {}
                        }
                        handle to count
                    } catch (t: Throwable) {
                        try { fd.close() } catch (_: Exception) {}
                        // Cached file might be corrupted — remove and rethrow so user can retry cleanly
                        file.delete()
                        throw t
                    }
                }
            }
            if (openedPair == null) return@LaunchedEffect
            val (handle, count) = openedPair
            cachedFile = file
            renderer = handle.renderer
            pageCount = count
            if (count > 0) {
                DrivePdfPageCounts.save(context, target.originalUrl, count)
            }
        } catch (ce: CancellationException) {
            throw ce
        } catch (_: OutOfMemoryError) {
            errorMsg = "This PDF is too large for device memory. Tap below to open in Google Drive."
        } catch (e: Throwable) {
            errorMsg = e.message ?: "Unable to open this PDF inside the app."
        } finally {
            loading = false
        }
    }

    // Restore exact last read page ONLY for the active viewMode so pagerState never hangs in VERTICAL mode
    LaunchedEffect(loading, pageCount, progressKey) {
        if (loading || pageCount <= 0 || hasRestoredProgress) return@LaunchedEffect
        val targetIdx = pendingRestorePage.coerceIn(0, pageCount - 1)
        val targetOff = pendingRestoreOffset.coerceAtLeast(0)
        try {
            if (targetIdx > 0 || targetOff > 0) {
                withFrameNanos { }
                try {
                    if (viewMode == PdfViewMode.VERTICAL) {
                        listState.scrollToItem(targetIdx, targetOff)
                    } else {
                        pagerState.scrollToPage(targetIdx)
                    }
                    toastMsg = "Resumed from page ${targetIdx + 1}"
                } catch (_: Exception) {
                    if (viewMode == PdfViewMode.VERTICAL) {
                        try { listState.scrollToItem(targetIdx, 0) } catch (_: Exception) {}
                    }
                }
            }
        } finally {
            hasRestoredProgress = true
        }
    }

    LaunchedEffect(toastMsg) {
        if (toastMsg != null) {
            delay(2300)
            toastMsg = null
        }
    }

    // Only persist reading position AFTER restore finishes so initial (0,0) never wipes saved page
    LaunchedEffect(listState, pagerState, viewMode, pageCount, progressKey, hasRestoredProgress) {
        if (pageCount <= 0 || !hasRestoredProgress) return@LaunchedEffect
        if (viewMode == PdfViewMode.VERTICAL) {
            snapshotFlow { listState.firstVisibleItemIndex to listState.firstVisibleItemScrollOffset }
                .distinctUntilChanged()
                .collect { (idx, off) -> saveProgress(idx, off) }
        } else {
            snapshotFlow { pagerState.currentPage }
                .distinctUntilChanged()
                .collect { idx -> saveProgress(idx, 0) }
        }
    }

    DisposableEffect(target) {
        onDispose {
            isClosed.set(true)
            if (hasRestoredProgress && pageCount > 0) {
                val idx = if (viewMode == PdfViewMode.VERTICAL) listState.firstVisibleItemIndex else pagerState.currentPage
                val off = if (viewMode == PdfViewMode.VERTICAL) listState.firstVisibleItemScrollOffset else 0
                saveProgress(idx, off)
            }
            CoroutineScope(Dispatchers.IO).launch {
                renderMutex.withLock {
                    nativeHandleRef.getAndSet(null)?.let { h ->
                        try { h.renderer.close() } catch (_: Exception) {}
                        try { h.pfd.close() } catch (_: Exception) {}
                    }
                }
                textMutex.withLock {
                    pdDocRef.getAndSet(null)?.let { doc ->
                        try { doc.close() } catch (_: Exception) {}
                    }
                }
            }
        }
    }

    // Extract real selectable text using shared offline pdfbox-android document whenever Copy Text sheet opens or page changes
    LaunchedEffect(textSheetOpen, textSheetPage, cachedFile) {
        val file = cachedFile
        if (!textSheetOpen || file == null) return@LaunchedEffect
        val cached = extractedTextCache[textSheetPage]
        if (cached != null) {
            extractedPageText = cached
            extractedTextLoading = false
            return@LaunchedEffect
        }
        extractedTextLoading = true
        extractedPageText = ""
        try {
            val text = withContext(Dispatchers.IO) {
                textMutex.withLock {
                    if (isClosed.get() || !coroutineContext.isActive) return@withLock ""
                    extractedTextCache[textSheetPage]?.let { return@withLock it }
                    try {
                        val doc = getOrLoadPdDocument(context.applicationContext, file, isClosed, pdDocRef)
                            ?: return@withLock ""
                        val totalPages = doc.numberOfPages
                        if (totalPages <= 0) return@withLock ""
                        val p = textSheetPage.coerceIn(1, totalPages)
                        val stripper = PDFTextStripper().apply {
                            startPage = p
                            endPage = p
                            sortByPosition = true
                        }
                        stripper.getText(doc).trim()
                    } catch (ce: CancellationException) {
                        throw ce
                    } catch (_: Throwable) {
                        ""
                    }
                }
            }
            extractedTextCache[textSheetPage] = text
            extractedPageText = text
        } finally {
            extractedTextLoading = false
        }
    }

    val canvasBg = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xFF000000)
        ReadingTheme.SEPIA -> Color(0xFFF3E9DC)
        ReadingTheme.LIGHT -> Color(0xFFEEF2F7)
    }
    val chromeBg = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xCC121216)
        ReadingTheme.SEPIA -> Color(0xDCFAF3E8)
        ReadingTheme.LIGHT -> Color(0xD9FFFFFF)
    }
    val chromeGlassBrush = when (readingTheme) {
        ReadingTheme.NIGHT -> Brush.verticalGradient(listOf(Color(0xD91E1E24), Color(0xBF0B0B0F)))
        ReadingTheme.SEPIA -> Brush.verticalGradient(listOf(Color(0xE8FDF8EF), Color(0xCCF3E8D6)))
        ReadingTheme.LIGHT -> Brush.verticalGradient(listOf(Color(0xEBFFFFFF), Color(0xC9F8FAFC)))
    }
    val chromeContent = when (readingTheme) {
        ReadingTheme.NIGHT -> Color.White
        ReadingTheme.SEPIA -> Color(0xFF3B2F2F)
        ReadingTheme.LIGHT -> Color(0xFF0F172A)
    }
    val chromeBorder = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0x2EFFFFFF)
        ReadingTheme.SEPIA -> Color(0x88D8C6AC)
        ReadingTheme.LIGHT -> Color(0x99CBD5E1)
    }

    val isBookmarked = bookmarks.contains(currentPage)
    val pageNotesCount = notes.count { it.page == currentPage }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(canvasBg),
    ) {
        // Full-bleed PDF Viewport with EXACT focal-point pinch-to-zoom & smooth panning
        when {
            loading -> {
                val smoothProgress by animateFloatAsState(
                    targetValue = downloadProgress.coerceIn(0f, 1f),
                    animationSpec = tween(durationMillis = 180),
                    label = "pdfDownloadProgress",
                )
                val dlTransition = rememberInfiniteTransition(label = "pdfDlBounce")
                val dlOffsetY by dlTransition.animateFloat(
                    initialValue = -2f,
                    targetValue = 3f,
                    animationSpec = infiniteRepeatable(
                        animation = tween(durationMillis = 650),
                        repeatMode = RepeatMode.Reverse,
                    ),
                    label = "dlIconY",
                )
                Column(
                    modifier = Modifier.fillMaxSize().padding(28.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Surface(
                        shape = RoundedCornerShape(24.dp),
                        color = chromeBg,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier.fillMaxWidth(0.9f),
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f),
                                modifier = Modifier.size(52.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        Icons.Outlined.Download,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier
                                            .size(26.dp)
                                            .graphicsLayer { translationY = dlOffsetY },
                                    )
                                }
                            }
                            Text(
                                text = if (downloadProgress >= 0.99f) "Opening PDF..." else "Downloading from Drive...",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = chromeContent,
                            )
                            Text(
                                text = target.title,
                                fontSize = 12.sp,
                                color = chromeContent.copy(alpha = 0.65f),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            if (downloadProgress > 0f) {
                                LinearProgressIndicator(
                                    progress = { smoothProgress },
                                    modifier = Modifier.fillMaxWidth().height(7.dp).clip(CircleShape),
                                )
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                                ) {
                                    Text(
                                        text = "${(smoothProgress * 100).toInt()}%",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        fontFamily = FontFamily.Monospace,
                                        color = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                                    )
                                }
                            } else {
                                LinearProgressIndicator(
                                    modifier = Modifier.fillMaxWidth().height(7.dp).clip(CircleShape),
                                )
                                Text(
                                    text = "Connecting...",
                                    fontSize = 11.sp,
                                    fontFamily = FontFamily.Monospace,
                                    color = chromeContent.copy(alpha = 0.6f),
                                )
                            }
                        }
                    }
                }
            }

            errorMsg != null -> {
                Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                    Surface(
                        shape = RoundedCornerShape(24.dp),
                        color = chromeBg,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Icon(Icons.Outlined.PictureAsPdf, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(44.dp))
                            Text("Open in Google Drive", fontWeight = FontWeight.Bold, fontSize = 17.sp, color = chromeContent)
                            Text(errorMsg!!, fontSize = 13.sp, color = chromeContent.copy(alpha = 0.7f))
                            val extInteraction = rememberBtecInteraction()
                            Button(
                                onClick = { onOpenExternal(target.originalUrl) },
                                interactionSource = extInteraction,
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .heightIn(min = 46.dp)
                                    .pressScale(extInteraction),
                            ) {
                                Icon(Icons.AutoMirrored.Outlined.OpenInNew, null, modifier = Modifier.size(17.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Open Externally")
                            }
                        }
                    }
                }
            }

            else -> {
                val activeRenderer = renderer
                if (activeRenderer != null && pageCount > 0) {
                    val colorFilter = readingColorFilter(readingTheme)
                    BoxWithConstraints(
                        modifier = Modifier
                            .fillMaxSize()
                            .clip(RoundedCornerShape(0.dp))
                            .onGloballyPositioned { coords ->
                                val bounds = coords.boundsInRoot()
                                viewportRootTop = bounds.top
                                viewportRootBottom = bounds.bottom
                            }
                            // Double-tap zooms directly into the tapped point; tap outside clears selection cleanly
                            .pointerInput(target, annotTool, activeSelection != null) {
                                detectTapGestures(
                                    onTap = {
                                        if (activeSelection != null) {
                                            activeSelection = null
                                            selectionRootRect = null
                                            isDraggingHandle = false
                                        } else if (annotTool == PdfAnnotTool.NONE) {
                                            if (toolsSheetOpen) {
                                                toolsSheetOpen = false
                                            } else {
                                                showChrome = !showChrome
                                            }
                                        }
                                    },
                                    onDoubleTap = { tapOffset ->
                                        if (activeSelection == null) {
                                            if (zoom > 1.2f) resetZoom()
                                            else applyZoomAt(2.2f, tapOffset)
                                        }
                                    },
                                )
                            }
                            // True centroid-locked pinch-to-zoom & zoomed 1-finger pan (isolated while dragging selection handles)
                            .pointerInput(target, annotTool, viewMode, isDraggingHandle) {
                                if (isDraggingHandle) return@pointerInput
                                val touchSlop = viewConfiguration.touchSlop
                                awaitEachGesture {
                                    var isPanning = false
                                    var forwardedPagerDelta = false
                                    var panSlopAccum = Offset.Zero
                                    do {
                                        val event = awaitPointerEvent()
                                        val pressed = event.changes.count { it.pressed }
                                        if (pressed >= 2) {
                                            isPanning = true
                                            val zoomChange = event.calculateZoom()
                                            val panChange = event.calculatePan()
                                            val centroid = event.calculateCentroid(useCurrent = true)
                                            if (centroid != Offset.Unspecified &&
                                                zoomChange.isFinite() && zoomChange > 0f &&
                                                (zoomChange != 1f || panChange != Offset.Zero)
                                            ) {
                                                applyZoomAt(zoom * zoomChange, centroid, panChange)
                                                event.changes.forEach { it.consume() }
                                            }
                                        } else if (pressed == 1 && zoom > 1.02f && annotTool == PdfAnnotTool.NONE) {
                                            val panChange = event.calculatePan()
                                            if (panChange != Offset.Zero && panChange.x.isFinite() && panChange.y.isFinite()) {
                                                if (!isPanning) {
                                                    panSlopAccum += panChange
                                                    if (panSlopAccum.getDistance() > touchSlop) {
                                                        isPanning = true
                                                    }
                                                }
                                                if (isPanning) {
                                                    val desired = panOffset + panChange
                                                    val clamped = clampOffset(desired, zoom)
                                                    val leftoverY = desired.y - clamped.y
                                                    val leftoverX = desired.x - clamped.x
                                                    var consumed = clamped != panOffset
                                                    panOffset = clamped
                                                    if (viewMode == PdfViewMode.VERTICAL && kotlin.math.abs(leftoverY) > 0.25f) {
                                                        listState.dispatchRawDelta(-leftoverY / zoom)
                                                        consumed = true
                                                    } else if (viewMode == PdfViewMode.HORIZONTAL && kotlin.math.abs(leftoverX) > 0.25f) {
                                                        pagerState.dispatchRawDelta(-leftoverX / zoom)
                                                        forwardedPagerDelta = true
                                                        consumed = true
                                                    }
                                                    if (consumed) {
                                                        event.changes.forEach { it.consume() }
                                                    }
                                                }
                                            }
                                        }
                                    } while (event.changes.any { it.pressed })
                                    if (forwardedPagerDelta && viewMode == PdfViewMode.HORIZONTAL && pageCount > 0) {
                                        val frac = pagerState.currentPageOffsetFraction
                                        val nextIdx = when {
                                            frac > 0.18f -> (pagerState.currentPage + 1).coerceAtMost(pageCount - 1)
                                            frac < -0.18f -> (pagerState.currentPage - 1).coerceAtLeast(0)
                                            else -> pagerState.currentPage
                                        }
                                        scope.launch { pagerState.animateScrollToPage(nextIdx) }
                                    }
                                }
                            },
                    ) {
                        val newW = constraints.maxWidth.toFloat().coerceAtLeast(1f)
                        val newH = constraints.maxHeight.toFloat().coerceAtLeast(1f)
                        SideEffect {
                            if (viewportWidthPx != newW || viewportHeightPx != newH) {
                                viewportWidthPx = newW
                                viewportHeightPx = newH
                                if (zoom > 1f) {
                                    panOffset = clampOffset(panOffset, zoom)
                                }
                            }
                        }

                        // Apply smooth centered scale + focal-point translation
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .graphicsLayer {
                                    scaleX = zoom
                                    scaleY = zoom
                                    translationX = panOffset.x
                                    translationY = panOffset.y
                                },
                        ) {
                            if (viewMode == PdfViewMode.VERTICAL) {
                                LazyColumn(
                                    state = listState,
                                    userScrollEnabled = zoom <= 1.02f && annotTool == PdfAnnotTool.NONE && !isDraggingHandle,
                                    modifier = Modifier.fillMaxSize(),
                                    contentPadding = PaddingValues(
                                        start = 12.dp,
                                        end = 12.dp,
                                        top = 76.dp,
                                        bottom = 148.dp,
                                    ),
                                    verticalArrangement = Arrangement.spacedBy(16.dp),
                                ) {
                                    items(pageCount, key = { it }) { pageIndex ->
                                        val pNum = pageIndex + 1
                                        PdfPageItem(
                                            renderer = activeRenderer,
                                            pageIndex = pageIndex,
                                            renderMutex = renderMutex,
                                            isClosed = isClosed,
                                            rotation = rotation,
                                            readingTheme = readingTheme,
                                            colorFilter = colorFilter,
                                            fitPage = false,
                                            annotTool = annotTool,
                                            annotColorHex = annotColorHex,
                                            highlightThickness = highlightThickness,
                                            annotations = annotations.filter { it.page == pNum },
                                            pdfFile = cachedFile,
                                            pdDocRef = pdDocRef,
                                            textMutex = textMutex,
                                            textLineCache = textLineCache,
                                            textWordCache = textWordCache,
                                            activeSelection = activeSelection?.takeIf { it.pageIndex == pageIndex },
                                            onSelectionChange = { next ->
                                                activeSelection = next
                                                if (next == null) selectionRootRect = null
                                            },
                                            onHandleDragChange = { dragging ->
                                                isDraggingHandle = dragging
                                                if (!dragging) handleDragRootY = Float.NaN
                                            },
                                            onHandleDragRootY = { y -> handleDragRootY = y },
                                            onSelectionRootRect = { rect ->
                                                if (activeSelection?.pageIndex == pageIndex) {
                                                    selectionRootRect = rect
                                                }
                                            },
                                            onAddAnnotation = { newAnn ->
                                                val next = annotations + newAnn
                                                annotations = next
                                                saveAnnotations(progressPrefs, progressKey, next)
                                            },
                                        )
                                    }
                                }
                            } else {
                                HorizontalPager(
                                    state = pagerState,
                                    userScrollEnabled = zoom <= 1.02f && annotTool == PdfAnnotTool.NONE && !isDraggingHandle,
                                    modifier = Modifier.fillMaxSize(),
                                    contentPadding = PaddingValues(
                                        start = 12.dp,
                                        end = 12.dp,
                                        top = 76.dp,
                                        bottom = 132.dp,
                                    ),
                                ) { pageIndex ->
                                    val pNum = pageIndex + 1
                                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                        PdfPageItem(
                                            renderer = activeRenderer,
                                            pageIndex = pageIndex,
                                            renderMutex = renderMutex,
                                            isClosed = isClosed,
                                            rotation = rotation,
                                            readingTheme = readingTheme,
                                            colorFilter = colorFilter,
                                            fitPage = fitPage,
                                            annotTool = annotTool,
                                            annotColorHex = annotColorHex,
                                            highlightThickness = highlightThickness,
                                            annotations = annotations.filter { it.page == pNum },
                                            pdfFile = cachedFile,
                                            pdDocRef = pdDocRef,
                                            textMutex = textMutex,
                                            textLineCache = textLineCache,
                                            textWordCache = textWordCache,
                                            activeSelection = activeSelection?.takeIf { it.pageIndex == pageIndex },
                                            onSelectionChange = { next ->
                                                activeSelection = next
                                                if (next == null) selectionRootRect = null
                                            },
                                            onHandleDragChange = { dragging ->
                                                isDraggingHandle = dragging
                                                if (!dragging) handleDragRootY = Float.NaN
                                            },
                                            onHandleDragRootY = { y -> handleDragRootY = y },
                                            onSelectionRootRect = { rect ->
                                                if (activeSelection?.pageIndex == pageIndex) {
                                                    selectionRootRect = rect
                                                }
                                            },
                                            onAddAnnotation = { newAnn ->
                                                val next = annotations + newAnn
                                                annotations = next
                                                saveAnnotations(progressPrefs, progressKey, next)
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Clean Modern Top App Bar (edge-to-edge translucent bar with full readable title + Rotate, Save, More)
        AnimatedVisibility(
            visible = showChrome,
            enter = fadeIn(tween(BtecMotion.MEDIUM, easing = BtecMotion.Emphasized)) +
                slideInVertically(tween(BtecMotion.MEDIUM, easing = BtecMotion.Emphasized)) { -it / 2 },
            exit = fadeOut(tween(BtecMotion.SHORT)) +
                slideOutVertically(tween(BtecMotion.SHORT)) { -it / 2 },
            modifier = Modifier.align(Alignment.TopCenter),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
            ) {
                Surface(
                    color = Color.Transparent,
                    shadowElevation = 6.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(chromeGlassBrush)
                            .statusBarsPadding(),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 6.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            val backInteraction = rememberBtecInteraction()
                            IconButton(
                                onClick = {
                                    if (hasRestoredProgress && pageCount > 0) {
                                        val idx = if (viewMode == PdfViewMode.VERTICAL) listState.firstVisibleItemIndex else pagerState.currentPage
                                        val off = if (viewMode == PdfViewMode.VERTICAL) listState.firstVisibleItemScrollOffset else 0
                                        saveProgress(idx, off)
                                    }
                                    onBack()
                                },
                                interactionSource = backInteraction,
                                modifier = Modifier.size(42.dp).pressScale(backInteraction, 0.92f),
                            ) {
                                Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = chromeContent, modifier = Modifier.size(22.dp))
                            }

                            Column(Modifier.weight(1f).padding(horizontal = 4.dp)) {
                                Text(
                                    text = target.title,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = chromeContent,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = buildString {
                                        append(if (pageCount > 0) "Page $currentPage of $pageCount" else "PDF Reader")
                                        if (rotation != 0) append(" • ${rotation}°")
                                    },
                                    fontSize = 11.5.sp,
                                    color = chromeContent.copy(alpha = 0.65f),
                                    maxLines = 1,
                                )
                            }

                            if (pageCount > 0) {
                                val rotateInteraction = rememberBtecInteraction()
                                val rotateSpin by animateFloatAsState(
                                    targetValue = rotation.toFloat(),
                                    animationSpec = tween(durationMillis = 320, easing = BtecMotion.Emphasized),
                                    label = "rotateIconSpin",
                                )
                                IconButton(
                                    onClick = {
                                        val next = (rotation + 90) % 360
                                        rotation = next
                                        toastMsg = if (next == 0) "Rotation reset (0°)" else "Rotated ${next}°"
                                    },
                                    interactionSource = rotateInteraction,
                                    modifier = Modifier.size(38.dp).pressScale(rotateInteraction, 0.88f),
                                ) {
                                    RotatePageIcon(
                                        tint = if (rotation != 0) MaterialTheme.colorScheme.primary else chromeContent,
                                        modifier = Modifier
                                            .size(20.dp)
                                            .graphicsLayer { rotationZ = rotateSpin },
                                    )
                                }
                                if (cachedFile != null) {
                                    val saveInteraction = rememberBtecInteraction()
                                    IconButton(
                                        onClick = {
                                            cachedFile?.let { savePdfForOffline(context, it, target.title) }
                                        },
                                        interactionSource = saveInteraction,
                                        modifier = Modifier.size(38.dp).pressScale(saveInteraction, 0.88f),
                                    ) {
                                        Icon(
                                            Icons.Outlined.Download,
                                            "Save PDF to device",
                                            tint = chromeContent,
                                            modifier = Modifier.size(20.dp),
                                        )
                                    }
                                }
                            }

                            Box {
                                val moreInteraction = rememberBtecInteraction()
                                IconButton(
                                    onClick = { moreMenuExpanded = true },
                                    interactionSource = moreInteraction,
                                    modifier = Modifier.size(40.dp).pressScale(moreInteraction, 0.92f),
                                ) {
                                    Icon(Icons.Outlined.MoreVert, "More options", tint = chromeContent, modifier = Modifier.size(21.dp))
                                }
                                DropdownMenu(
                                    expanded = moreMenuExpanded,
                                    onDismissRequest = { moreMenuExpanded = false },
                                ) {
                                    if (pageCount > 0) {
                                        DropdownMenuItem(
                                            text = { Text("Search in PDF") },
                                            leadingIcon = { Icon(Icons.Outlined.Search, null) },
                                            onClick = {
                                                moreMenuExpanded = false
                                                searchOpen = !searchOpen
                                            },
                                        )
                                        DropdownMenuItem(
                                            text = { Text("Jump to Page") },
                                            leadingIcon = { Icon(Icons.Outlined.FindInPage, null) },
                                            onClick = {
                                                moreMenuExpanded = false
                                                goToPageInput = currentPage.toString()
                                                goToPageDialogOpen = true
                                            },
                                        )
                                        if (onTogglePin != null) {
                                            DropdownMenuItem(
                                                text = { Text(if (isPinned) "Unpin from Saved" else "Pin to Saved") },
                                                leadingIcon = {
                                                    Icon(
                                                        if (isPinned) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                                                        null,
                                                        tint = if (isPinned) MaterialTheme.colorScheme.primary else LocalContentColor.current,
                                                    )
                                                },
                                                onClick = {
                                                    moreMenuExpanded = false
                                                    onTogglePin()
                                                    toastMsg = if (isPinned) "Removed from Saved" else "Pinned to Saved"
                                                },
                                            )
                                        }
                                    }
                                    DropdownMenuItem(
                                        text = { Text("Save to Device") },
                                        leadingIcon = { Icon(Icons.Outlined.Download, null) },
                                        enabled = cachedFile != null,
                                        onClick = {
                                            moreMenuExpanded = false
                                            cachedFile?.let { savePdfForOffline(context, it, target.title) }
                                        },
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Print PDF") },
                                        leadingIcon = { Icon(Icons.Outlined.Print, null) },
                                        enabled = cachedFile != null,
                                        onClick = {
                                            moreMenuExpanded = false
                                            cachedFile?.let { printPdfFile(context, it, target.title) }
                                        },
                                    )
                                    DropdownMenuItem(
                                        text = { Text("Share PDF / Link") },
                                        leadingIcon = { Icon(Icons.Outlined.Share, null) },
                                        onClick = {
                                            moreMenuExpanded = false
                                            sharePdf(context, target, cachedFile)
                                        },
                                    )
                                    HorizontalDivider()
                                    if (onReport != null) {
                                        DropdownMenuItem(
                                            text = { Text("Report PDF / Request Edit") },
                                            leadingIcon = { Icon(Icons.Outlined.Flag, null, tint = Color(0xFFD97706)) },
                                            onClick = {
                                                moreMenuExpanded = false
                                                onReport()
                                            },
                                        )
                                    }
                                    DropdownMenuItem(
                                        text = { Text("Open in Google Drive") },
                                        leadingIcon = { Icon(Icons.AutoMirrored.Outlined.OpenInNew, null) },
                                        onClick = {
                                            moreMenuExpanded = false
                                            onOpenExternal(target.originalUrl)
                                        },
                                    )
                                }
                            }
                        }
                        HorizontalDivider(color = chromeBorder.copy(alpha = 0.65f), thickness = 0.5.dp)
                    }
                }

                // Floating Search Bar
                AnimatedVisibility(
                    visible = searchOpen && pageCount > 0,
                    enter = BtecMotion.bannerEnter,
                    exit = BtecMotion.bannerExit,
                ) {
                    val safeHitIdx = if (searchResults.isEmpty()) 0 else searchHitIndex.coerceIn(0, searchResults.lastIndex)
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = chromeBg,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 8.dp)
                            .shadow(6.dp, RoundedCornerShape(18.dp), clip = false),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            OutlinedTextField(
                                value = searchQuery,
                                onValueChange = { searchQuery = it },
                                placeholder = { Text("Jump page #, note or bookmark...", fontSize = 12.sp) },
                                singleLine = true,
                                modifier = Modifier.weight(1f),
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                                keyboardActions = KeyboardActions(onSearch = { searchResults.firstOrNull()?.let { jumpToPage(it.first) } }),
                            )
                            Text(
                                text = if (searchResults.isNotEmpty()) "${safeHitIdx + 1}/${searchResults.size}" else "0",
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace,
                                color = chromeContent.copy(alpha = 0.7f),
                            )
                            IconButton(
                                onClick = {
                                    if (searchResults.isNotEmpty()) {
                                        searchHitIndex = (safeHitIdx - 1 + searchResults.size) % searchResults.size
                                        jumpToPage(searchResults[searchHitIndex].first)
                                    }
                                },
                                modifier = Modifier.size(36.dp),
                            ) { Icon(Icons.Outlined.KeyboardArrowUp, "Previous match", tint = chromeContent) }
                            IconButton(
                                onClick = {
                                    if (searchResults.isNotEmpty()) {
                                        searchHitIndex = (safeHitIdx + 1) % searchResults.size
                                        jumpToPage(searchResults[searchHitIndex].first)
                                    }
                                },
                                modifier = Modifier.size(36.dp),
                            ) { Icon(Icons.Outlined.KeyboardArrowDown, "Next match", tint = chromeContent) }
                            IconButton(
                                onClick = {
                                    searchOpen = false
                                    searchQuery = ""
                                },
                                modifier = Modifier.size(36.dp),
                            ) { Icon(Icons.Outlined.Close, "Close search", tint = chromeContent) }
                        }
                    }
                }
            }
        }

        // Floating Zoom Reset Pill (appears whenever zoomed in)
        AnimatedVisibility(
            visible = zoom > 1.05f && pageCount > 0,
            enter = BtecMotion.popEnter,
            exit = BtecMotion.popExit,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = if (showChrome) 74.dp else 18.dp),
        ) {
            val resetInteraction = rememberBtecInteraction()
            val displayZoom = if (zoom.isFinite()) (zoom * 100).toInt() else 100
            Surface(
                onClick = { resetZoom() },
                interactionSource = resetInteraction,
                shape = CircleShape,
                color = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier
                    .shadow(6.dp, CircleShape, clip = false)
                    .pressScale(resetInteraction, 0.95f),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(Icons.Outlined.ZoomOutMap, null, modifier = Modifier.size(15.dp))
                    Text("$displayZoom% • Reset", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        // Whisper-light Corner Glass Pagination Pill (< 35 / 70 >) — sits cleanly ABOVE bottom dock when chrome is visible
        val paginationBottomPadding by animateDpAsState(
            targetValue = if (showChrome) 96.dp else 16.dp,
            animationSpec = BtecMotion.medium(),
            label = "paginationBottom",
        )
        AnimatedVisibility(
            visible = pageCount > 1,
            enter = BtecMotion.popEnter,
            exit = BtecMotion.popExit,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .navigationBarsPadding()
                .padding(end = 14.dp, bottom = paginationBottomPadding),
        ) {
            Surface(
                shape = CircleShape,
                color = Color.Transparent,
                border = BorderStroke(1.dp, chromeBorder.copy(alpha = 0.7f)),
                modifier = Modifier.shadow(6.dp, CircleShape, clip = false),
            ) {
                Row(
                    modifier = Modifier
                        .background(chromeGlassBrush, CircleShape)
                        .padding(horizontal = 5.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    val prevInteraction = rememberBtecInteraction()
                    IconButton(
                        onClick = { jumpToPage(currentPage - 1) },
                        enabled = currentPage > 1,
                        interactionSource = prevInteraction,
                        modifier = Modifier.size(24.dp).pressScale(prevInteraction, 0.86f),
                    ) {
                        Icon(
                            Icons.Outlined.ChevronLeft,
                            contentDescription = "Previous page",
                            tint = if (currentPage > 1) chromeContent else chromeContent.copy(alpha = 0.3f),
                            modifier = Modifier.size(14.dp),
                        )
                    }

                    val pageJumpInteraction = rememberBtecInteraction()
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp),
                        modifier = Modifier
                            .clip(CircleShape)
                            .pressScale(pageJumpInteraction, 0.94f)
                            .clickable(
                                interactionSource = pageJumpInteraction,
                                indication = null,
                            ) {
                                goToPageInput = currentPage.toString()
                                goToPageDialogOpen = true
                            }
                            .padding(horizontal = 3.dp, vertical = 2.dp),
                    ) {
                        Text(
                            text = "$currentPage",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = chromeContent,
                        )
                        Text(
                            text = "/ $pageCount",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = chromeContent.copy(alpha = 0.62f),
                        )
                    }

                    val nextInteraction = rememberBtecInteraction()
                    IconButton(
                        onClick = { jumpToPage(currentPage + 1) },
                        enabled = currentPage < pageCount,
                        interactionSource = nextInteraction,
                        modifier = Modifier.size(24.dp).pressScale(nextInteraction, 0.86f),
                    ) {
                        Icon(
                            Icons.Outlined.ChevronRight,
                            contentDescription = "Next page",
                            tint = if (currentPage < pageCount) chromeContent else chromeContent.copy(alpha = 0.3f),
                            modifier = Modifier.size(14.dp),
                        )
                    }
                }
            }
        }

        // Floating Native-Style Text Selection Toolbar (Copy | Highlight | Select All)
        val selForBar = activeSelection
        val selRectForBar = selectionRootRect
        AnimatedVisibility(
            visible = selForBar != null && selForBar.showToolbar && !isDraggingHandle && selRectForBar != null,
            enter = BtecMotion.popEnter,
            exit = BtecMotion.popExit,
            modifier = Modifier
                .align(Alignment.TopStart)
                .offset {
                    val r = selRectForBar ?: return@offset IntOffset.Zero
                    val barW = with(densityLocal) { 268.dp.roundToPx() }
                    val barH = with(densityLocal) { 46.dp.roundToPx() }
                    val gap = with(densityLocal) { 14.dp.roundToPx() }
                    val safeTop = with(densityLocal) { (if (showChrome) 80.dp else 18.dp).roundToPx() }
                    val safeBottom = with(densityLocal) { (if (showChrome) 144.dp else 28.dp).roundToPx() }
                    val sidePad = with(densityLocal) { 12.dp.roundToPx() }

                    val vw = viewportWidthPx.roundToInt().coerceAtLeast(barW + sidePad * 2)
                    val vh = viewportHeightPx.roundToInt().coerceAtLeast(barH + safeTop + safeBottom)
                    val relLeft = r.left - viewportRootTop * 0f
                    val relCenterX = ((r.left + r.right) / 2f).roundToInt()
                    val relTop = (r.top - viewportRootTop).roundToInt()
                    val relBottom = (r.bottom - viewportRootTop).roundToInt()

                    val targetX = (relCenterX - barW / 2).coerceIn(sidePad, vw - barW - sidePad)
                    val aboveY = relTop - barH - gap
                    val belowY = relBottom + gap
                    val targetY = if (aboveY >= safeTop) {
                        aboveY
                    } else {
                        belowY.coerceAtMost(vh - barH - safeBottom)
                    }.coerceIn(safeTop, (vh - barH - safeBottom).coerceAtLeast(safeTop))

                    IntOffset(targetX, targetY)
                },
        ) {
            val currentSel = selForBar
            val pageWords = if (currentSel != null) textWordCache[currentSel.pageIndex + 1] ?: emptyList() else emptyList()
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = chromeBg.copy(alpha = 0.96f),
                contentColor = chromeContent,
                border = BorderStroke(1.dp, chromeBorder),
                shadowElevation = 10.dp,
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    TextButton(
                        onClick = {
                            if (currentSel != null && pageWords.isNotEmpty()) {
                                val text = buildSelectedText(pageWords, currentSel.minIdx, currentSel.maxIdx)
                                if (text.isNotBlank()) {
                                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                    cm.setPrimaryClip(ClipData.newPlainText("PDF Text", text))
                                    toastMsg = "Copied"
                                }
                            }
                            activeSelection = null
                            selectionRootRect = null
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                        modifier = Modifier.height(36.dp),
                    ) {
                        Icon(Icons.Outlined.ContentCopy, null, tint = Color(0xFF2563EB), modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Copy", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = chromeContent)
                    }
                    Box(Modifier.width(1.dp).height(18.dp).background(chromeBorder))
                    TextButton(
                        onClick = {
                            if (currentSel != null && pageWords.isNotEmpty()) {
                                val added = buildSelectionHighlightAnnotations(
                                    pageNumber = currentSel.pageIndex + 1,
                                    words = pageWords,
                                    startIdx = currentSel.minIdx,
                                    endIdx = currentSel.maxIdx,
                                    colorHex = annotColorHex,
                                )
                                if (added.isNotEmpty()) {
                                    val next = annotations + added
                                    annotations = next
                                    saveAnnotations(progressPrefs, progressKey, next)
                                    toastMsg = "Highlighted"
                                }
                            }
                            activeSelection = null
                            selectionRootRect = null
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                        modifier = Modifier.height(36.dp),
                    ) {
                        Icon(Icons.Outlined.BorderColor, null, tint = Color(annotColorHex), modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(5.dp))
                        Text("Highlight", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = chromeContent)
                    }
                    Box(Modifier.width(1.dp).height(18.dp).background(chromeBorder))
                    TextButton(
                        onClick = {
                            if (currentSel != null && pageWords.isNotEmpty()) {
                                activeSelection = ActiveTextSelection(
                                    pageIndex = currentSel.pageIndex,
                                    startIdx = 0,
                                    endIdx = pageWords.lastIndex,
                                    showToolbar = true,
                                )
                            }
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                        modifier = Modifier.height(36.dp),
                    ) {
                        Text("Select All", fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = chromeContent)
                    }
                }
            }
        }

        // Floating Action Toast Pill
        AnimatedVisibility(
            visible = toastMsg != null,
            enter = BtecMotion.popEnter,
            exit = BtecMotion.popExit,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = if (showChrome) 144.dp else 52.dp),
        ) {
            Surface(
                shape = CircleShape,
                color = Color(0xFF0F172A),
                contentColor = Color.White,
            ) {
                Text(
                    text = toastMsg ?: "",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                )
            }
        }

        // Clean Compact Floating Bottom Dock
        AnimatedVisibility(
            visible = showChrome && pageCount > 0,
            enter = fadeIn(tween(BtecMotion.MEDIUM, easing = BtecMotion.Emphasized)) +
                slideInVertically(tween(BtecMotion.MEDIUM, easing = BtecMotion.Emphasized)) { it / 2 },
            exit = fadeOut(tween(BtecMotion.SHORT)) +
                slideOutVertically(tween(BtecMotion.SHORT)) { it / 2 },
            modifier = Modifier.align(Alignment.BottomCenter),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                // Contextual Annotation Strip (2 clean rows so tools & color swatches never clip off-screen)
                AnimatedVisibility(
                    visible = annotBarOpen,
                    enter = BtecMotion.popEnter,
                    exit = BtecMotion.popExit,
                ) {
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = chromeBg,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(20.dp), clip = false),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                PdfAnnotTool.entries.forEach { tool ->
                                    FilterChip(
                                        selected = annotTool == tool,
                                        onClick = { annotTool = tool },
                                        label = { Text(tool.label, fontSize = 11.sp) },
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = "Color",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = chromeContent.copy(alpha = 0.65f),
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                    HIGHLIGHT_SWATCHES.forEach { (hex, colorName) ->
                                        val swatchInteraction = rememberBtecInteraction()
                                        Surface(
                                            onClick = { annotColorHex = hex },
                                            interactionSource = swatchInteraction,
                                            shape = CircleShape,
                                            color = Color(hex),
                                            border = if (annotColorHex == hex) {
                                                BorderStroke(2.5.dp, MaterialTheme.colorScheme.primary)
                                            } else {
                                                BorderStroke(1.dp, Color(0x44000000))
                                            },
                                            modifier = Modifier
                                                .size(28.dp)
                                                .pressScale(swatchInteraction, 0.9f)
                                                .semantics {
                                                    role = Role.RadioButton
                                                    contentDescription = "$colorName highlight color"
                                                },
                                        ) {}
                                    }
                                }
                            }
                            if (annotTool == PdfAnnotTool.HIGHLIGHT || annotTool == PdfAnnotTool.NONE) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = "Size",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = chromeContent.copy(alpha = 0.65f),
                                    )
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        HIGHLIGHT_THICKNESSES.forEach { (widthVal, label, dotDp) ->
                                            val selected = abs(highlightThickness - widthVal) < 0.004f
                                            val sizeInt = rememberBtecInteraction()
                                            Surface(
                                                onClick = {
                                                    highlightThickness = widthVal
                                                    if (annotTool == PdfAnnotTool.NONE) annotTool = PdfAnnotTool.HIGHLIGHT
                                                    progressPrefs.edit().putFloat("hl_thickness", widthVal).apply()
                                                },
                                                interactionSource = sizeInt,
                                                shape = CircleShape,
                                                color = if (selected) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f) else Color.Transparent,
                                                border = if (selected) BorderStroke(1.5.dp, MaterialTheme.colorScheme.primary) else BorderStroke(1.dp, chromeBorder),
                                                modifier = Modifier
                                                    .size(30.dp)
                                                    .pressScale(sizeInt, 0.9f)
                                                    .semantics {
                                                        role = Role.RadioButton
                                                        contentDescription = "$label highlight thickness"
                                                    },
                                            ) {
                                                Box(contentAlignment = Alignment.Center) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(dotDp.dp)
                                                            .clip(CircleShape)
                                                            .background(Color(annotColorHex)),
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Floating Glass Tools Popover (right-aligned above the dock, matching Mobile PDF Viewer spec)
                AnimatedVisibility(
                    visible = toolsSheetOpen,
                    enter = BtecMotion.popEnter,
                    exit = BtecMotion.popExit,
                    modifier = Modifier.align(Alignment.End),
                ) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Color.Transparent,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier
                            .widthIn(min = 186.dp, max = 230.dp)
                            .shadow(12.dp, RoundedCornerShape(16.dp), clip = false),
                    ) {
                        Column(
                            modifier = Modifier
                                .background(chromeGlassBrush, RoundedCornerShape(16.dp))
                                .padding(6.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            // 1. Annotate toggle
                            val annotItemInt = rememberBtecInteraction()
                            Surface(
                                onClick = {
                                    annotBarOpen = !annotBarOpen
                                    if (!annotBarOpen) annotTool = PdfAnnotTool.NONE
                                    toolsSheetOpen = false
                                },
                                interactionSource = annotItemInt,
                                shape = RoundedCornerShape(10.dp),
                                color = if (annotBarOpen) MaterialTheme.colorScheme.primary.copy(alpha = 0.12f) else Color.Transparent,
                                modifier = Modifier.fillMaxWidth().pressScale(annotItemInt, 0.97f),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(9.dp),
                                ) {
                                    Icon(
                                        Icons.Outlined.Edit,
                                        null,
                                        tint = if (annotBarOpen) MaterialTheme.colorScheme.primary else chromeContent.copy(alpha = 0.78f),
                                        modifier = Modifier.size(17.dp),
                                    )
                                    Text(
                                        "Annotate",
                                        fontSize = 13.sp,
                                        fontWeight = if (annotBarOpen) FontWeight.SemiBold else FontWeight.Medium,
                                        color = if (annotBarOpen) MaterialTheme.colorScheme.primary else chromeContent,
                                    )
                                }
                            }

                            // 2. Scroll / Flip reading mode with blue mode chip
                            val modeItemInt = rememberBtecInteraction()
                            Surface(
                                onClick = {
                                    if (pageCount > 0) {
                                        val targetIdx = (currentPage - 1).coerceIn(0, pageCount - 1)
                                        val nextMode = if (viewMode == PdfViewMode.VERTICAL) PdfViewMode.HORIZONTAL else PdfViewMode.VERTICAL
                                        resetZoom()
                                        viewMode = nextMode
                                        scope.launch {
                                            withFrameNanos { }
                                            if (nextMode == PdfViewMode.HORIZONTAL) pagerState.scrollToPage(targetIdx)
                                            else listState.scrollToItem(targetIdx)
                                        }
                                    }
                                },
                                interactionSource = modeItemInt,
                                shape = RoundedCornerShape(10.dp),
                                color = Color.Transparent,
                                modifier = Modifier.fillMaxWidth().pressScale(modeItemInt, 0.97f),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(9.dp),
                                    ) {
                                        Icon(
                                            if (viewMode == PdfViewMode.VERTICAL) Icons.Outlined.ViewAgenda else Icons.Outlined.AutoStories,
                                            null,
                                            tint = chromeContent.copy(alpha = 0.78f),
                                            modifier = Modifier.size(17.dp),
                                        )
                                        Text(
                                            if (viewMode == PdfViewMode.VERTICAL) "Scroll" else "Flip",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Medium,
                                            color = chromeContent,
                                        )
                                    }
                                    Surface(
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
                                    ) {
                                        Text(
                                            text = if (viewMode == PdfViewMode.VERTICAL) "Flip" else "Scroll",
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                                        )
                                    }
                                }
                            }

                            // 3. Compact Zoom controls
                            HorizontalDivider(
                                color = chromeBorder.copy(alpha = 0.5f),
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 2.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                val zOut = rememberBtecInteraction()
                                IconButton(
                                    onClick = { applyZoomAt(zoom - 0.35f, Offset(viewportWidthPx / 2f, viewportHeightPx / 2f)) },
                                    interactionSource = zOut,
                                    modifier = Modifier.size(32.dp).pressScale(zOut, 0.9f),
                                ) { Icon(Icons.Outlined.Remove, "Zoom out", tint = chromeContent, modifier = Modifier.size(17.dp)) }
                                val displayZoom = if (zoom.isFinite()) (zoom * 100).toInt() else 100
                                Text(
                                    "$displayZoom%",
                                    fontSize = 12.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = chromeContent,
                                )
                                val zIn = rememberBtecInteraction()
                                IconButton(
                                    onClick = { applyZoomAt(zoom + 0.35f, Offset(viewportWidthPx / 2f, viewportHeightPx / 2f)) },
                                    interactionSource = zIn,
                                    modifier = Modifier.size(32.dp).pressScale(zIn, 0.9f),
                                ) { Icon(Icons.Outlined.Add, "Zoom in", tint = chromeContent, modifier = Modifier.size(17.dp)) }
                            }
                        }
                    }
                }

                // Frosted Glass Bottom Capsule Dock (Exact 5 items: Pages, Bookmark, Sleep/No Sleep, Light, Tools)
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = Color.Transparent,
                    border = BorderStroke(1.dp, chromeBorder),
                    modifier = Modifier.fillMaxWidth().shadow(12.dp, RoundedCornerShape(18.dp), clip = false),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(chromeGlassBrush, RoundedCornerShape(18.dp))
                            .padding(horizontal = 4.dp, vertical = 5.dp),
                        horizontalArrangement = Arrangement.SpaceAround,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        DockActionItem(
                            icon = Icons.Outlined.GridView,
                            label = "Pages",
                            active = drawerOpen,
                            contentColor = chromeContent,
                            onClick = {
                                toolsSheetOpen = false
                                drawerOpen = true
                            },
                        )
                        DockActionItem(
                            icon = if (isBookmarked) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                            label = "Bookmark",
                            active = isBookmarked,
                            contentColor = chromeContent,
                            onClick = {
                                val next = if (isBookmarked) bookmarks - currentPage else (bookmarks + currentPage).sorted()
                                bookmarks = next
                                saveBookmarks(progressPrefs, progressKey, next)
                                toastMsg = if (isBookmarked) "Bookmark removed" else "Bookmarked page $currentPage"
                            },
                        )
                        DockActionItem(
                            icon = if (keepScreenOn) Icons.Outlined.BrightnessHigh else Icons.Outlined.Bedtime,
                            label = if (keepScreenOn) "No Sleep" else "Sleep",
                            active = keepScreenOn,
                            contentColor = chromeContent,
                            onClick = {
                                keepScreenOn = !keepScreenOn
                                progressPrefs.edit().putBoolean("keep_screen_on", keepScreenOn).apply()
                                toastMsg = if (keepScreenOn) "Screen stays on while reading" else "Normal screen sleep restored"
                            },
                        )
                        DockActionItem(
                            icon = if (readingTheme == ReadingTheme.NIGHT) Icons.Outlined.DarkMode else if (readingTheme == ReadingTheme.SEPIA) Icons.Outlined.WbSunny else Icons.Outlined.LightMode,
                            label = readingTheme.label,
                            active = readingTheme != ReadingTheme.LIGHT,
                            contentColor = chromeContent,
                            onClick = {
                                val values = ReadingTheme.entries
                                readingTheme = values[(readingTheme.ordinal + 1) % values.size]
                                toastMsg = "${readingTheme.label} mode"
                            },
                        )
                        DockActionItem(
                            icon = Icons.Outlined.Tune,
                            label = "Tools",
                            active = toolsSheetOpen || annotBarOpen,
                            contentColor = chromeContent,
                            onClick = { toolsSheetOpen = !toolsSheetOpen },
                        )
                    }
                }
            }
        }
    }

    // Note: Tools is now a sleek floating glass popover above the bottom dock (no full-screen modal sheet!)
    if (false && toolsSheetOpen) {
        ModalBottomSheet(onDismissRequest = { toolsSheetOpen = false }) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Text("Reader Tools", fontSize = 18.sp, fontWeight = FontWeight.Bold)

                // Zoom Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text("Zoom", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        val zoomOutInt = rememberBtecInteraction()
                        FilledTonalIconButton(
                            onClick = { applyZoomAt(zoom - 0.35f, Offset(viewportWidthPx / 2f, viewportHeightPx / 2f)) },
                            interactionSource = zoomOutInt,
                            modifier = Modifier.pressScale(zoomOutInt, 0.92f),
                        ) {
                            Icon(Icons.Outlined.Remove, "Zoom out")
                        }
                        val displayZoom = if (zoom.isFinite()) (zoom * 100).toInt() else 100
                        Text("$displayZoom%", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, modifier = Modifier.widthIn(min = 48.dp))
                        val zoomInInt = rememberBtecInteraction()
                        FilledTonalIconButton(
                            onClick = { applyZoomAt(zoom + 0.35f, Offset(viewportWidthPx / 2f, viewportHeightPx / 2f)) },
                            interactionSource = zoomInInt,
                            modifier = Modifier.pressScale(zoomInInt, 0.92f),
                        ) {
                            Icon(Icons.Outlined.Add, "Zoom in")
                        }
                    }
                }

                // Quick Toggles Grid
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    ToolTile(
                        modifier = Modifier.weight(1f),
                        icon = if (viewMode == PdfViewMode.VERTICAL) Icons.Outlined.ViewAgenda else Icons.Outlined.AutoStories,
                        label = if (viewMode == PdfViewMode.VERTICAL) "Scroll Mode" else "Flip Mode",
                        active = viewMode == PdfViewMode.HORIZONTAL,
                        onClick = {
                            if (pageCount > 0) {
                                val targetIdx = (currentPage - 1).coerceIn(0, pageCount - 1)
                                val nextMode = if (viewMode == PdfViewMode.VERTICAL) PdfViewMode.HORIZONTAL else PdfViewMode.VERTICAL
                                resetZoom()
                                viewMode = nextMode
                                scope.launch {
                                    withFrameNanos { }
                                    if (nextMode == PdfViewMode.HORIZONTAL) pagerState.scrollToPage(targetIdx)
                                    else listState.scrollToItem(targetIdx)
                                }
                            }
                        },
                    )
                    ToolTile(
                        modifier = Modifier.weight(1f),
                        icon = Icons.Outlined.FitScreen,
                        label = if (fitPage) "Fit Page" else "Fit Width",
                        active = fitPage,
                        onClick = {
                            resetZoom()
                            fitPage = !fitPage
                        },
                    )
                    ToolTile(
                        modifier = Modifier.weight(1f),
                        icon = Icons.AutoMirrored.Outlined.RotateRight,
                        label = "Rotate ${rotation}°",
                        active = rotation != 0,
                        onClick = {
                            resetZoom()
                            rotation = (rotation + 90) % 360
                        },
                    )
                    ToolTile(
                        modifier = Modifier.weight(1f),
                        icon = Icons.Outlined.BrightnessHigh,
                        label = if (keepScreenOn) "Screen On" else "Auto Sleep",
                        active = keepScreenOn,
                        onClick = {
                            keepScreenOn = !keepScreenOn
                            progressPrefs.edit().putBoolean("keep_screen_on", keepScreenOn).apply()
                            toastMsg = if (keepScreenOn) "Keep Screen On enabled" else "Keep Screen On disabled"
                        },
                    )
                }

                // Theme Picker Pills
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    ReadingTheme.entries.forEach { mode ->
                        val themeInteraction = rememberBtecInteraction()
                        Surface(
                            onClick = { readingTheme = mode },
                            interactionSource = themeInteraction,
                            shape = RoundedCornerShape(14.dp),
                            color = Color(mode.swatch),
                            border = BorderStroke(
                                if (readingTheme == mode) 2.dp else 1.dp,
                                if (readingTheme == mode) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp)
                                .pressScale(themeInteraction, 0.96f),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(
                                    mode.label,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (mode == ReadingTheme.NIGHT) Color.White else Color(0xFF0F172A),
                                )
                            }
                        }
                    }
                }

                if (annotations.any { it.page == currentPage }) {
                    val clearAnnotInt = rememberBtecInteraction()
                    TextButton(
                        onClick = {
                            val filtered = annotations.filterNot { it.page == currentPage }
                            annotations = filtered
                            saveAnnotations(progressPrefs, progressKey, filtered)
                            toastMsg = "Cleared page $currentPage annotations"
                            toolsSheetOpen = false
                        },
                        interactionSource = clearAnnotInt,
                        modifier = Modifier.align(Alignment.End).pressScale(clearAnnotInt),
                    ) {
                        Icon(Icons.Outlined.DeleteSweep, null, tint = Color(0xFFE11D48), modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Clear annotations on page $currentPage", color = Color(0xFFE11D48))
                    }
                }

                Spacer(Modifier.height(14.dp))
            }
        }
    }

    // Modern Panel Sheet: Thumbnails / Bookmarks / Notes / Outline
    val activeDrawerRenderer = renderer
    if (drawerOpen && activeDrawerRenderer != null) {
        ModalBottomSheet(onDismissRequest = { drawerOpen = false }) {
            Column(Modifier.fillMaxWidth().heightIn(max = 480.dp)) {
                TabRow(selectedTabIndex = drawerTab.ordinal) {
                    DrawerTab.entries.forEach { tab ->
                        Tab(
                            selected = drawerTab == tab,
                            onClick = { drawerTab = tab },
                            text = { Text(tab.label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) },
                        )
                    }
                }
                when (drawerTab) {
                    DrawerTab.THUMBNAILS -> {
                        LazyVerticalGrid(
                            columns = GridCells.Fixed(3),
                            contentPadding = PaddingValues(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            items(pageCount, key = { it }) { idx ->
                                val pNum = idx + 1
                                PdfThumbCard(
                                    renderer = activeDrawerRenderer,
                                    pageIndex = idx,
                                    rotation = rotation,
                                    renderMutex = renderMutex,
                                    isClosed = isClosed,
                                    active = currentPage == pNum,
                                    bookmarked = bookmarks.contains(pNum),
                                    onClick = {
                                        jumpToPage(pNum)
                                        drawerOpen = false
                                    },
                                )
                            }
                        }
                    }
                    DrawerTab.BOOKMARKS -> {
                        if (bookmarks.isEmpty()) {
                            Box(Modifier.fillMaxWidth().padding(28.dp), contentAlignment = Alignment.Center) {
                                Text("No bookmarks yet. Tap the bookmark icon on any page.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        } else {
                            LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(bookmarks, key = { it }) { p ->
                                    val bmCardInt = rememberBtecInteraction()
                                    Surface(
                                        onClick = {
                                            jumpToPage(p)
                                            drawerOpen = false
                                        },
                                        interactionSource = bmCardInt,
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        modifier = Modifier.pressScale(bmCardInt, 0.98f),
                                    ) {
                                        Row(
                                            Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                        ) {
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Icon(Icons.Filled.Bookmark, null, tint = Color(0xFFF59E0B), modifier = Modifier.size(18.dp))
                                                Text("Page $p", fontWeight = FontWeight.SemiBold)
                                            }
                                            IconButton(
                                                onClick = {
                                                    val next = bookmarks - p
                                                    bookmarks = next
                                                    saveBookmarks(progressPrefs, progressKey, next)
                                                },
                                            ) { Icon(Icons.Outlined.Delete, "Remove bookmark") }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    DrawerTab.NOTES -> {
                        if (notes.isEmpty()) {
                            Box(Modifier.fillMaxWidth().padding(28.dp), contentAlignment = Alignment.Center) {
                                Text("No sticky notes yet.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        } else {
                            LazyColumn(contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(notes, key = { it.id }) { n ->
                                    val noteCardInt = rememberBtecInteraction()
                                    Surface(
                                        onClick = {
                                            jumpToPage(n.page)
                                            drawerOpen = false
                                        },
                                        interactionSource = noteCardInt,
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        modifier = Modifier.fillMaxWidth().pressScale(noteCardInt, 0.98f),
                                    ) {
                                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                                Text("Page ${n.page} • ${n.date}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                                IconButton(
                                                    onClick = {
                                                        val next = notes.filterNot { it.id == n.id }
                                                        notes = next
                                                        saveNotes(progressPrefs, progressKey, next)
                                                    },
                                                    modifier = Modifier.size(36.dp),
                                                ) { Icon(Icons.Outlined.Delete, "Delete note", modifier = Modifier.size(17.dp)) }
                                            }
                                            Text(n.text, fontSize = 13.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    DrawerTab.OUTLINE -> {
                        Box(Modifier.fillMaxWidth().padding(28.dp), contentAlignment = Alignment.Center) {
                            Text(
                                "Use Pages thumbnails or the page stepper to jump directly. Embedded PDF outlines are available on the Web Reader.",
                                fontSize = 12.5.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }

    // Go to Page Dialog
    if (goToPageDialogOpen) {
        val parsedTargetPage = goToPageInput.toIntOrNull()
        val isValidTargetPage = parsedTargetPage != null && parsedTargetPage in 1..pageCount
        AlertDialog(
            onDismissRequest = { goToPageDialogOpen = false },
            title = { Text("Jump to Page (1 – $pageCount)") },
            text = {
                OutlinedTextField(
                    value = goToPageInput,
                    onValueChange = { goToPageInput = it.filter { ch -> ch.isDigit() }.take(5) },
                    placeholder = { Text("1 – $pageCount") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Number,
                        imeAction = ImeAction.Go,
                    ),
                    keyboardActions = KeyboardActions(
                        onGo = {
                            if (parsedTargetPage != null && pageCount > 0) {
                                jumpToPage(parsedTargetPage)
                                goToPageDialogOpen = false
                            }
                        },
                    ),
                )
            },
            confirmButton = {
                val goInt = rememberBtecInteraction()
                Button(
                    enabled = isValidTargetPage,
                    interactionSource = goInt,
                    modifier = Modifier.heightIn(min = 44.dp).pressScale(goInt),
                    onClick = {
                        parsedTargetPage?.let { jumpToPage(it) }
                        goToPageDialogOpen = false
                    },
                ) { Text("Go") }
            },
            dismissButton = {
                val cancelGoInt = rememberBtecInteraction()
                TextButton(
                    interactionSource = cancelGoInt,
                    modifier = Modifier.heightIn(min = 44.dp).pressScale(cancelGoInt),
                    onClick = { goToPageDialogOpen = false },
                ) { Text("Cancel") }
            },
        )
    }

    // Select & Copy Text Dialog (native Android drag handles + Select All + Copy + Share)
    if (textSheetOpen) {
        AlertDialog(
            onDismissRequest = { textSheetOpen = false },
            title = {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Copy Text • Page $textSheetPage/$pageCount", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Row {
                        IconButton(
                            enabled = textSheetPage > 1,
                            onClick = { textSheetPage = (textSheetPage - 1).coerceAtLeast(1) },
                            modifier = Modifier.size(36.dp),
                        ) {
                            Icon(Icons.Outlined.ChevronLeft, "Previous page")
                        }
                        IconButton(
                            enabled = textSheetPage < pageCount,
                            onClick = { textSheetPage = (textSheetPage + 1).coerceAtMost(pageCount) },
                            modifier = Modifier.size(36.dp),
                        ) {
                            Icon(Icons.Outlined.ChevronRight, "Next page")
                        }
                    }
                }
            },
            text = {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 160.dp, max = 380.dp)
                        .verticalScroll(rememberScrollState()),
                ) {
                    when {
                        extractedTextLoading -> {
                            Column(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 32.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                CircularProgressIndicator(modifier = Modifier.size(28.dp), strokeWidth = 2.5.dp)
                                Text("Extracting text...", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        extractedPageText.isBlank() -> {
                            Text(
                                "No embedded selectable text found on page $textSheetPage. This page may be a scanned image or handwritten note.",
                                fontSize = 13.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        else -> {
                            SelectionContainer {
                                Text(
                                    text = extractedPageText,
                                    fontSize = 13.5.sp,
                                    lineHeight = 20.sp,
                                    color = MaterialTheme.colorScheme.onSurface,
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (extractedPageText.isNotBlank()) {
                        val shareTxtInt = rememberBtecInteraction()
                        OutlinedButton(
                            interactionSource = shareTxtInt,
                            modifier = Modifier.heightIn(min = 44.dp).pressScale(shareTxtInt),
                            onClick = {
                                val send = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, extractedPageText)
                                }
                                context.startActivity(Intent.createChooser(send, "Share text"))
                            },
                        ) { Text("Share", fontSize = 12.sp) }
                        val copyTxtInt = rememberBtecInteraction()
                        Button(
                            interactionSource = copyTxtInt,
                            modifier = Modifier.heightIn(min = 44.dp).pressScale(copyTxtInt),
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("PDF Text", extractedPageText))
                                toastMsg = "Copied page $textSheetPage text"
                                Toast.makeText(context, "Copied to clipboard", Toast.LENGTH_SHORT).show()
                            },
                        ) { Text("Copy Page", fontSize = 12.sp) }
                    }
                }
            },
            dismissButton = {
                val closeTxtInt = rememberBtecInteraction()
                TextButton(
                    interactionSource = closeTxtInt,
                    modifier = Modifier.heightIn(min = 44.dp).pressScale(closeTxtInt),
                    onClick = { textSheetOpen = false },
                ) { Text("Close") }
            },
        )
    }

    // Sticky Note Dialog
    if (noteDialogOpen) {
        AlertDialog(
            onDismissRequest = { noteDialogOpen = false },
            title = { Text("Sticky Note — Page $currentPage") },
            text = {
                OutlinedTextField(
                    value = noteDraft,
                    onValueChange = { noteDraft = it },
                    placeholder = { Text("Write a formula or quick note...") },
                    minLines = 3,
                    maxLines = 5,
                    modifier = Modifier.fillMaxWidth(),
                )
            },
            confirmButton = {
                val saveNoteInt = rememberBtecInteraction()
                Button(
                    enabled = noteDraft.isNotBlank(),
                    interactionSource = saveNoteInt,
                    modifier = Modifier.heightIn(min = 44.dp).pressScale(saveNoteInt),
                    onClick = {
                        val text = noteDraft.trim()
                        if (text.isNotEmpty() && currentPage > 0) {
                            val date = SimpleDateFormat("dd MMM", Locale.getDefault()).format(Date())
                            val next = listOf(PdfStickyNote("${System.currentTimeMillis()}", currentPage, text, date)) + notes
                            notes = next
                            saveNotes(progressPrefs, progressKey, next)
                            noteDraft = ""
                            toastMsg = "Note saved to page $currentPage"
                        }
                        noteDialogOpen = false
                    },
                ) { Text("Save") }
            },
            dismissButton = {
                val cancelNoteInt = rememberBtecInteraction()
                TextButton(
                    interactionSource = cancelNoteInt,
                    modifier = Modifier.heightIn(min = 44.dp).pressScale(cancelNoteInt),
                    onClick = { noteDialogOpen = false },
                ) { Text("Cancel") }
            },
        )
    }
}

/** Exact two-page rotate icon matching Mobile & Desktop PDF Reader HTML spec. */
@Composable
private fun RotatePageIcon(tint: Color, modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val sx = size.width / 24f
        val sy = size.height / 24f
        val stroke = Stroke(width = 1.85f * sx, cap = StrokeCap.Round, join = StrokeJoin.Round)
        // Top-left portrait page outline
        val p1 = Path().apply {
            moveTo(6.2f * sx, 16f * sy)
            lineTo(4.5f * sx, 16f * sy)
            quadraticTo(3.5f * sx, 16f * sy, 3.5f * sx, 15f * sy)
            lineTo(3.5f * sx, 4.5f * sy)
            quadraticTo(3.5f * sx, 3.5f * sy, 4.5f * sx, 3.5f * sy)
            lineTo(11f * sx, 3.5f * sy)
            quadraticTo(12f * sx, 3.5f * sy, 12f * sx, 4.5f * sy)
            lineTo(12f * sx, 7.7f * sy)
        }
        drawPath(p1, color = tint, style = stroke)
        // Bottom-right landscape page outline
        val p2 = Path().apply {
            moveTo(11f * sx, 11.5f * sy)
            lineTo(8.5f * sx, 11.5f * sy)
            quadraticTo(7.5f * sx, 11.5f * sy, 7.5f * sx, 12.5f * sy)
            lineTo(7.5f * sx, 19.5f * sy)
            quadraticTo(7.5f * sx, 20.5f * sy, 8.5f * sx, 20.5f * sy)
            lineTo(19f * sx, 20.5f * sy)
            quadraticTo(20f * sx, 20.5f * sy, 20f * sx, 19.5f * sy)
            lineTo(20f * sx, 15f * sy)
        }
        drawPath(p2, color = tint, style = stroke)
        // Curved rotation arrow + arrowhead (65% alpha)
        val arc = Path().apply {
            moveTo(11.5f * sx, 9.2f * sy)
            quadraticTo(15.6f * sx, 9.3f * sy, 17.3f * sx, 13.5f * sy)
        }
        drawPath(arc, color = tint.copy(alpha = 0.72f), style = stroke)
        val head = Path().apply {
            moveTo(17.3f * sx, 10.2f * sy)
            lineTo(17.3f * sx, 13.5f * sy)
            lineTo(14f * sx, 13.5f * sy)
        }
        drawPath(head, color = tint.copy(alpha = 0.72f), style = stroke)
    }
}

@Composable
private fun DockActionItem(
    icon: ImageVector,
    label: String,
    active: Boolean,
    contentColor: Color,
    onClick: () -> Unit,
) {
    val tint = if (active) MaterialTheme.colorScheme.primary else contentColor.copy(alpha = 0.78f)
    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onClick,
        interactionSource = interaction,
        shape = RoundedCornerShape(14.dp),
        color = Color.Transparent,
        modifier = Modifier.pressScale(interaction, 0.93f),
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
        ) {
            Icon(icon, label, tint = tint, modifier = Modifier.size(20.dp))
            Spacer(Modifier.height(2.dp))
            Text(label, fontSize = 10.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Medium, color = tint, maxLines = 1)
        }
    }
}

@Composable
private fun ToolTile(
    modifier: Modifier = Modifier,
    icon: ImageVector,
    label: String,
    active: Boolean,
    onClick: () -> Unit,
) {
    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onClick,
        interactionSource = interaction,
        shape = RoundedCornerShape(16.dp),
        color = if (active) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f) else MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, if (active) MaterialTheme.colorScheme.primary else Color.Transparent),
        modifier = modifier
            .height(74.dp)
            .pressScale(interaction, 0.96f),
    ) {
        Column(
            modifier = Modifier.fillMaxSize().padding(8.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Icon(icon, label, tint = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface, modifier = Modifier.size(22.dp))
            Spacer(Modifier.height(4.dp))
            Text(label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
        }
    }
}

private fun buildPdfRenderMatrix(
    pageWidth: Int,
    pageHeight: Int,
    outWidth: Int,
    outHeight: Int,
    deg: Int,
): Matrix? {
    val pw = pageWidth.coerceAtLeast(1).toFloat()
    val ph = pageHeight.coerceAtLeast(1).toFloat()
    return when (((deg % 360) + 360) % 360) {
        90 -> Matrix().apply {
            setScale(outHeight / pw, outWidth / ph)
            postRotate(90f)
            postTranslate(outWidth.toFloat(), 0f)
        }
        180 -> Matrix().apply {
            setScale(outWidth / pw, outHeight / ph)
            postRotate(180f)
            postTranslate(outWidth.toFloat(), outHeight.toFloat())
        }
        270 -> Matrix().apply {
            setScale(outHeight / pw, outWidth / ph)
            postRotate(270f)
            postTranslate(0f, outHeight.toFloat())
        }
        else -> null
    }
}

private fun viewToPageNorm(v: Offset, rotation: Int): Offset {
    val vx = v.x.coerceIn(0f, 1f)
    val vy = v.y.coerceIn(0f, 1f)
    return when (((rotation % 360) + 360) % 360) {
        90 -> Offset(vy, 1f - vx)
        180 -> Offset(1f - vx, 1f - vy)
        270 -> Offset(1f - vy, vx)
        else -> Offset(vx, vy)
    }
}

private fun pageToViewNorm(pxRaw: Float, pyRaw: Float, rotation: Int): Offset {
    val px = pxRaw.coerceIn(0f, 1f)
    val py = pyRaw.coerceIn(0f, 1f)
    return when (((rotation % 360) + 360) % 360) {
        90 -> Offset(1f - py, px)
        180 -> Offset(1f - px, 1f - py)
        270 -> Offset(py, 1f - px)
        else -> Offset(px, py)
    }
}

@Composable
private fun PdfThumbCard(
    renderer: PdfRenderer,
    pageIndex: Int,
    rotation: Int,
    renderMutex: Mutex,
    isClosed: AtomicBoolean,
    active: Boolean,
    bookmarked: Boolean,
    onClick: () -> Unit,
) {
    var bmp by remember(renderer, pageIndex, rotation) { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(renderer, pageIndex, rotation) {
        val rendered = withContext(Dispatchers.IO) {
            renderMutex.withLock {
                if (isClosed.get() || !coroutineContext.isActive) return@withLock null
                var allocated: Bitmap? = null
                try {
                    val page = renderer.openPage(pageIndex)
                    try {
                        val deg = ((rotation % 360) + 360) % 360
                        val pw = page.width.coerceAtLeast(1)
                        val ph = page.height.coerceAtLeast(1)
                        val srcW = if (deg == 90 || deg == 270) ph else pw
                        val srcH = if (deg == 90 || deg == 270) pw else ph
                        val outW = 160
                        val outH = (160f * srcH / srcW.toFloat()).toInt().coerceIn(64, 280)
                        val b = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                        allocated = b
                        b.eraseColor(AndroidColor.WHITE)
                        val matrix = buildPdfRenderMatrix(pw, ph, outW, outH, deg)
                        page.render(b, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        if (!coroutineContext.isActive) {
                            b.recycle()
                            return@withLock null
                        }
                        b
                    } finally {
                        page.close()
                    }
                } catch (ce: CancellationException) {
                    allocated?.let { if (!it.isRecycled) it.recycle() }
                    throw ce
                } catch (_: Throwable) {
                    allocated?.let { if (!it.isRecycled) it.recycle() }
                    null
                }
            }
        }
        bmp = rendered
    }

    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onClick,
        interactionSource = interaction,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(
            if (active) 2.dp else 1.dp,
            if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = Modifier.pressScale(interaction, 0.96f),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(4.dp)) {
            val image = bmp
            if (image != null && !image.isRecycled) {
                Image(
                    bitmap = image.asImageBitmap(),
                    contentDescription = "Page ${pageIndex + 1} thumbnail",
                    modifier = Modifier.fillMaxWidth().height(92.dp),
                    contentScale = ContentScale.Fit,
                )
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(92.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(strokeWidth = 1.5.dp, modifier = Modifier.size(16.dp))
                }
            }
            Text(
                text = if (bookmarked) "${pageIndex + 1} ★" else "${pageIndex + 1}",
                fontSize = 10.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

private data class PdfTextLine(
    val text: String,
    val xNorm: Float,
    val yNorm: Float,
    val wNorm: Float,
    val hNorm: Float,
)

private data class PdfTextWord(
    val text: String,
    val xNorm: Float,
    val yNorm: Float,
    val wNorm: Float,
    val hNorm: Float,
    val lineIndex: Int,
)

private data class ActiveTextSelection(
    val pageIndex: Int,
    val startIdx: Int,
    val endIdx: Int,
    val showToolbar: Boolean = true,
) {
    val minIdx: Int get() = min(startIdx, endIdx)
    val maxIdx: Int get() = max(startIdx, endIdx)
}

private fun getOrLoadPdDocument(
    appContext: Context,
    file: File,
    isClosed: AtomicBoolean,
    pdDocRef: AtomicReference<PDDocument?>,
): PDDocument? {
    if (isClosed.get()) return null
    pdDocRef.get()?.let { return it }
    PDFBoxResourceLoader.init(appContext)
    val loaded = PDDocument.load(file)
    if (isClosed.get()) {
        try { loaded.close() } catch (_: Exception) {}
        return null
    }
    pdDocRef.set(loaded)
    return loaded
}

private fun extractPositionedTextWordsFromDoc(doc: PDDocument, pageNumber: Int): List<PdfTextWord> {
    if (pageNumber < 1 || pageNumber > doc.numberOfPages) return emptyList()
    val words = mutableListOf<PdfTextWord>()
    val page = doc.getPage(pageNumber - 1)
    val mediaBox = page.cropBox ?: page.mediaBox ?: return emptyList()
    val rawW = mediaBox.width.coerceAtLeast(1f)
    val rawH = mediaBox.height.coerceAtLeast(1f)
    val rot = ((page.rotation % 360) + 360) % 360
    val pw = if (rot == 90 || rot == 270) rawH else rawW
    val ph = if (rot == 90 || rot == 270) rawW else rawH
    var currentLineIdx = 0

    val stripper = object : PDFTextStripper() {
        override fun writeString(text: String, textPositions: MutableList<TextPosition>) {
            if (textPositions.isEmpty()) return
            val buf = StringBuilder()
            var minX = Float.MAX_VALUE
            var minY = Float.MAX_VALUE
            var maxX = -Float.MAX_VALUE
            var maxY = -Float.MAX_VALUE

            fun flushWord() {
                val wText = buf.toString().trim()
                if (wText.isNotEmpty() && maxX > minX && maxY > minY) {
                    words.add(
                        PdfTextWord(
                            text = wText,
                            xNorm = (minX / pw).coerceIn(0f, 1f),
                            yNorm = (minY / ph).coerceIn(0f, 1f),
                            wNorm = ((maxX - minX) / pw).coerceIn(0.004f, 1f),
                            hNorm = ((maxY - minY) / ph).coerceIn(0.008f, 0.2f),
                            lineIndex = currentLineIdx,
                        )
                    )
                }
                buf.setLength(0)
                minX = Float.MAX_VALUE
                minY = Float.MAX_VALUE
                maxX = -Float.MAX_VALUE
                maxY = -Float.MAX_VALUE
            }

            var prevEndX = Float.NaN
            for (tp in textPositions) {
                val ch = tp.unicode ?: ""
                val isSpace = ch.isBlank() || ch == "\u00A0"
                val x = tp.xDirAdj
                val y = tp.yDirAdj
                val w = tp.widthDirAdj.coerceAtLeast(0.5f)
                val h = tp.heightDir.coerceAtLeast(4f)
                val spaceGap = if (!prevEndX.isNaN()) x - prevEndX else 0f
                val wordBreakByGap = !prevEndX.isNaN() && spaceGap > (tp.widthOfSpace * 0.45f).coerceAtLeast(2.2f)

                if (isSpace) {
                    flushWord()
                    prevEndX = x + w
                    continue
                }
                if (wordBreakByGap && buf.isNotEmpty()) {
                    flushWord()
                }
                buf.append(ch)
                if (x < minX) minX = x
                if (y - h < minY) minY = y - h
                if (x + w > maxX) maxX = x + w
                if (y > maxY) maxY = y
                prevEndX = x + w
            }
            flushWord()
            currentLineIdx++
        }
    }
    stripper.sortByPosition = true
    stripper.startPage = pageNumber
    stripper.endPage = pageNumber
    stripper.getText(doc)
    return words
}

private fun pageNormRectToViewRect(word: PdfTextWord, deg: Int): Rect {
    val p1 = pageToViewNorm(word.xNorm, word.yNorm, deg)
    val p2 = pageToViewNorm(word.xNorm + word.wNorm, word.yNorm + word.hNorm, deg)
    return Rect(
        left = min(p1.x, p2.x),
        top = min(p1.y, p2.y),
        right = max(p1.x, p2.x),
        bottom = max(p1.y, p2.y),
    )
}

private fun findWordIndexAt(
    words: List<PdfTextWord>,
    viewNorm: Offset,
    deg: Int,
    strictRadius: Float = 0.08f,
): Int {
    if (words.isEmpty()) return -1
    var exactIdx = -1
    var bestIdx = -1
    var bestScore = Float.MAX_VALUE
    for (i in words.indices) {
        val r = pageNormRectToViewRect(words[i], deg)
        val padX = 0.01f
        val padY = 0.012f
        if (viewNorm.x in (r.left - padX)..(r.right + padX) &&
            viewNorm.y in (r.top - padY)..(r.bottom + padY)
        ) {
            exactIdx = i
            break
        }
        val cx = (r.left + r.right) / 2f
        val cy = (r.top + r.bottom) / 2f
        val dx = kotlin.math.abs(viewNorm.x - cx)
        val dy = kotlin.math.abs(viewNorm.y - cy) * 1.8f // Prefer same line while dragging
        val score = dx + dy
        if (score < bestScore) {
            bestScore = score
            bestIdx = i
        }
    }
    if (exactIdx >= 0) return exactIdx
    return if (bestScore <= strictRadius) bestIdx else -1
}

private fun findNearestWordIndexForDrag(
    words: List<PdfTextWord>,
    viewNorm: Offset,
    deg: Int,
): Int {
    if (words.isEmpty()) return -1
    val exact = findWordIndexAt(words, viewNorm, deg, strictRadius = 10f)
    return exact.coerceIn(0, words.lastIndex)
}

private fun buildSelectedText(words: List<PdfTextWord>, startIdx: Int, endIdx: Int): String {
    if (words.isEmpty()) return ""
    val lo = min(startIdx, endIdx).coerceIn(0, words.lastIndex)
    val hi = max(startIdx, endIdx).coerceIn(0, words.lastIndex)
    val sb = StringBuilder()
    var prevLine = words[lo].lineIndex
    for (i in lo..hi) {
        val w = words[i]
        if (i > lo) {
            if (w.lineIndex != prevLine) sb.append('\n') else sb.append(' ')
        }
        sb.append(w.text)
        prevLine = w.lineIndex
    }
    return sb.toString()
}

private fun buildSelectionHighlightAnnotations(
    pageNumber: Int,
    words: List<PdfTextWord>,
    startIdx: Int,
    endIdx: Int,
    colorHex: Long,
): List<PdfStrokeAnnotation> {
    if (words.isEmpty()) return emptyList()
    val lo = min(startIdx, endIdx).coerceIn(0, words.lastIndex)
    val hi = max(startIdx, endIdx).coerceIn(0, words.lastIndex)
    val byLine = linkedMapOf<Int, MutableList<PdfTextWord>>()
    for (i in lo..hi) {
        val w = words[i]
        byLine.getOrPut(w.lineIndex) { mutableListOf() }.add(w)
    }
    val baseId = System.nanoTime()
    return byLine.values.mapIndexed { idx, lineWords ->
        val minX = lineWords.minOf { it.xNorm }
        val maxX = lineWords.maxOf { it.xNorm + it.wNorm }
        val minY = lineWords.minOf { it.yNorm }
        val maxY = lineWords.maxOf { it.yNorm + it.hNorm }
        val midY = (minY + maxY) / 2f
        val thickness = (maxY - minY).coerceIn(0.014f, 0.068f)
        PdfStrokeAnnotation(
            id = "${baseId}_$idx",
            page = pageNumber,
            tool = PdfAnnotTool.HIGHLIGHT,
            colorHex = colorHex,
            x1 = minX,
            y1 = midY,
            x2 = maxX,
            y2 = midY,
            points = listOf(minX to midY, maxX to midY),
            strokeWidth = thickness,
        )
    }
}

private fun extractPositionedTextLinesFromDoc(doc: PDDocument, pageNumber: Int): List<PdfTextLine> {
    if (pageNumber < 1 || pageNumber > doc.numberOfPages) return emptyList()
    val lines = mutableListOf<PdfTextLine>()
    val page = doc.getPage(pageNumber - 1)
    val mediaBox = page.cropBox ?: page.mediaBox ?: return emptyList()
    val rawW = mediaBox.width.coerceAtLeast(1f)
    val rawH = mediaBox.height.coerceAtLeast(1f)
    val rot = ((page.rotation % 360) + 360) % 360
    val pw = if (rot == 90 || rot == 270) rawH else rawW
    val ph = if (rot == 90 || rot == 270) rawW else rawH

    val stripper = object : PDFTextStripper() {
        override fun writeString(text: String, textPositions: MutableList<TextPosition>) {
            val cleaned = text.trimEnd('\r', '\n')
            if (cleaned.isBlank() || textPositions.isEmpty()) return
            var minX = Float.MAX_VALUE
            var minY = Float.MAX_VALUE
            var maxX = -Float.MAX_VALUE
            var maxY = -Float.MAX_VALUE
            for (tp in textPositions) {
                val x = tp.xDirAdj
                val y = tp.yDirAdj
                val w = tp.widthDirAdj
                val h = tp.heightDir.coerceAtLeast(4f)
                if (x < minX) minX = x
                if (y - h < minY) minY = y - h
                if (x + w > maxX) maxX = x + w
                if (y > maxY) maxY = y
            }
            if (maxX <= minX || maxY <= minY) return
            lines.add(
                PdfTextLine(
                    text = cleaned,
                    xNorm = (minX / pw).coerceIn(0f, 1f),
                    yNorm = (minY / ph).coerceIn(0f, 1f),
                    wNorm = ((maxX - minX) / pw).coerceIn(0.01f, 1f),
                    hNorm = ((maxY - minY) / ph).coerceIn(0.008f, 0.2f),
                )
            )
        }
    }
    stripper.sortByPosition = true
    stripper.startPage = pageNumber
    stripper.endPage = pageNumber
    stripper.getText(doc)
    return lines
}

@Composable
private fun PdfPageItem(
    renderer: PdfRenderer,
    pageIndex: Int,
    renderMutex: Mutex,
    isClosed: AtomicBoolean,
    rotation: Int,
    readingTheme: ReadingTheme,
    colorFilter: ColorFilter?,
    fitPage: Boolean,
    annotTool: PdfAnnotTool,
    annotColorHex: Long,
    highlightThickness: Float,
    annotations: List<PdfStrokeAnnotation>,
    pdfFile: File?,
    pdDocRef: AtomicReference<PDDocument?>,
    textMutex: Mutex,
    textLineCache: MutableMap<Int, List<PdfTextLine>>,
    textWordCache: MutableMap<Int, List<PdfTextWord>>,
    activeSelection: ActiveTextSelection?,
    onSelectionChange: (ActiveTextSelection?) -> Unit,
    onHandleDragChange: (Boolean) -> Unit,
    onHandleDragRootY: (Float) -> Unit,
    onSelectionRootRect: (Rect?) -> Unit,
    onAddAnnotation: (PdfStrokeAnnotation) -> Unit,
) {
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val deg = ((rotation % 360) + 360) % 360
    var bitmap by remember(renderer, pageIndex, deg) { mutableStateOf<Bitmap?>(null) }
    var basePageRatio by remember(renderer, pageIndex) { mutableFloatStateOf(0.7071f) }
    var textWords by remember(pdfFile, pageIndex) { mutableStateOf(textWordCache[pageIndex + 1] ?: emptyList()) }
    var draftStart by remember { mutableStateOf<Offset?>(null) }
    var draftEnd by remember { mutableStateOf<Offset?>(null) }
    val latestOnAddAnnotation by rememberUpdatedState(onAddAnnotation)
    val latestOnSelectionChange by rememberUpdatedState(onSelectionChange)
    val latestOnHandleDragChange by rememberUpdatedState(onHandleDragChange)
    val latestOnHandleDragRootY by rememberUpdatedState(onHandleDragRootY)
    val latestOnSelectionRootRect by rememberUpdatedState(onSelectionRootRect)
    val latestActiveSelection by rememberUpdatedState(activeSelection)

    LaunchedEffect(pdfFile, pageIndex) {
        val file = pdfFile ?: return@LaunchedEffect
        val pageNum = pageIndex + 1
        textWordCache[pageNum]?.let {
            textWords = it
            return@LaunchedEffect
        }
        val appCtx = context.applicationContext
        val extracted = withContext(Dispatchers.IO) {
            textMutex.withLock {
                if (isClosed.get() || !coroutineContext.isActive) return@withLock emptyList()
                textWordCache[pageNum]?.let { return@withLock it }
                try {
                    val doc = getOrLoadPdDocument(appCtx, file, isClosed, pdDocRef)
                        ?: return@withLock emptyList()
                    extractPositionedTextWordsFromDoc(doc, pageNum).also {
                        textWordCache[pageNum] = it
                    }
                } catch (ce: CancellationException) {
                    throw ce
                } catch (_: Throwable) {
                    emptyList()
                }
            }
        }
        textWords = extracted
    }

    LaunchedEffect(renderer, pageIndex, deg) {
        val renderedPair = withContext(Dispatchers.IO) {
            renderMutex.withLock {
                if (isClosed.get() || !coroutineContext.isActive) return@withLock null
                var allocated: Bitmap? = null
                try {
                    val page = renderer.openPage(pageIndex)
                    try {
                        val pw = page.width.coerceAtLeast(1)
                        val ph = page.height.coerceAtLeast(1)
                        val unrotatedRatio = (pw.toFloat() / ph.toFloat()).coerceIn(0.1f, 10f)
                        val maxSide = max(pw, ph).toFloat()
                        val minSide = min(pw, ph).toFloat()
                        val baseScale = 2.0f.coerceAtLeast(512f / minSide)
                        val fitScale = min(baseScale, 2048f / maxSide)
                        val rawW = (pw * fitScale).toInt().coerceIn(1, 2048)
                        val rawH = (ph * fitScale).toInt().coerceIn(1, 2048)
                        var outW = if (deg == 90 || deg == 270) rawH else rawW
                        var outH = if (deg == 90 || deg == 270) rawW else rawH
                        val bmp = try {
                            Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                        } catch (_: OutOfMemoryError) {
                            outW = (outW / 2).coerceAtLeast(1)
                            outH = (outH / 2).coerceAtLeast(1)
                            try {
                                Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                            } catch (_: OutOfMemoryError) {
                                outW = (outW / 2).coerceAtLeast(1)
                                outH = (outH / 2).coerceAtLeast(1)
                                Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
                            }
                        }
                        allocated = bmp
                        bmp.eraseColor(AndroidColor.WHITE)
                        val renderMatrix = buildPdfRenderMatrix(pw, ph, outW, outH, deg)
                        page.render(bmp, null, renderMatrix, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        if (!coroutineContext.isActive) {
                            bmp.recycle()
                            return@withLock null
                        }
                        bmp to unrotatedRatio
                    } finally {
                        page.close()
                    }
                } catch (ce: CancellationException) {
                    allocated?.let { if (!it.isRecycled) it.recycle() }
                    throw ce
                } catch (_: Throwable) {
                    allocated?.let { if (!it.isRecycled) it.recycle() }
                    null
                }
            }
        }
        if (renderedPair != null) {
            basePageRatio = renderedPair.second
            bitmap = renderedPair.first
        }
    }

    val cardBg = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xFF141414)
        ReadingTheme.SEPIA -> Color(0xFFF6ECDF)
        ReadingTheme.LIGHT -> Color.White
    }
    val cardBorder = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xFF262626)
        ReadingTheme.SEPIA -> Color(0xFFE2D3BE)
        ReadingTheme.LIGHT -> Color(0x22000000)
    }

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = cardBg,
        shadowElevation = 4.dp,
        border = BorderStroke(1.dp, cardBorder),
        modifier = if (fitPage) Modifier.wrapContentSize() else Modifier.fillMaxWidth(),
    ) {
        val bmp = bitmap
        if (bmp != null && !bmp.isRecycled) {
            val ratio = (bmp.width.toFloat() / bmp.height.coerceAtLeast(1).toFloat()).coerceIn(0.1f, 10f)
            Box(
                modifier = (if (fitPage) Modifier else Modifier.fillMaxWidth())
                    .aspectRatio(ratio),
            ) {
                Image(
                    bitmap = bmp.asImageBitmap(),
                    contentDescription = "PDF Page ${pageIndex + 1}",
                    contentScale = ContentScale.FillBounds,
                    colorFilter = colorFilter,
                    modifier = Modifier.fillMaxSize(),
                )

                // Custom mobile-style word-level text selection (long-press ~400ms + teardrop drag handles + floating toolbar)
                if (annotTool == PdfAnnotTool.NONE && textWords.isNotEmpty()) {
                    var pageRootOrigin by remember(pageIndex, deg) { mutableStateOf(Offset.Zero) }
                    var pageSizePx by remember(pageIndex, deg) { mutableStateOf(IntSize.Zero) }
                    val densitySel = LocalDensity.current
                    val handleHitPx = with(densitySel) { 44.dp.toPx() }
                    val latestWords by rememberUpdatedState(textWords)

                    // Update floating toolbar root rect whenever selection, scroll, zoom, or page position changes
                    LaunchedEffect(activeSelection, pageRootOrigin, pageSizePx, deg, textWords) {
                        val sel = activeSelection
                        if (sel == null || pageSizePx.width <= 0 || pageSizePx.height <= 0 || textWords.isEmpty()) {
                            return@LaunchedEffect
                        }
                        val lo = sel.minIdx.coerceIn(0, textWords.lastIndex)
                        val hi = sel.maxIdx.coerceIn(0, textWords.lastIndex)
                        var minX = Float.MAX_VALUE
                        var minY = Float.MAX_VALUE
                        var maxX = -Float.MAX_VALUE
                        var maxY = -Float.MAX_VALUE
                        for (i in lo..hi) {
                            val r = pageNormRectToViewRect(textWords[i], deg)
                            if (r.left < minX) minX = r.left
                            if (r.top < minY) minY = r.top
                            if (r.right > maxX) maxX = r.right
                            if (r.bottom > maxY) maxY = r.bottom
                        }
                        if (maxX > minX && maxY > minY) {
                            latestOnSelectionRootRect(
                                Rect(
                                    left = pageRootOrigin.x + minX * pageSizePx.width,
                                    top = pageRootOrigin.y + minY * pageSizePx.height,
                                    right = pageRootOrigin.x + maxX * pageSizePx.width,
                                    bottom = pageRootOrigin.y + maxY * pageSizePx.height,
                                )
                            )
                        }
                    }

                    Box(
                        modifier = Modifier
                            .matchParentSize()
                            .onGloballyPositioned { coords ->
                                val b = coords.boundsInRoot()
                                pageRootOrigin = Offset(b.left, b.top)
                                pageSizePx = androidx.compose.ui.unit.IntSize(
                                    b.width.roundToInt().coerceAtLeast(1),
                                    b.height.roundToInt().coerceAtLeast(1),
                                )
                            }
                            .pointerInput(pageIndex, deg) {
                                val slop = viewConfiguration.touchSlop
                                awaitEachGesture {
                                    val down = awaitFirstDown(requireUnconsumed = false)
                                    val startPos = down.position
                                    var movedOrMulti = false
                                    val longPressed = withTimeoutOrNull(400L) {
                                        while (true) {
                                            val ev = awaitPointerEvent(PointerEventPass.Initial)
                                            if (ev.changes.count { it.pressed } > 1) {
                                                movedOrMulti = true
                                                return@withTimeoutOrNull false
                                            }
                                            val ptr = ev.changes.firstOrNull { it.id == down.id }
                                            if (ptr == null || !ptr.pressed) {
                                                return@withTimeoutOrNull false
                                            }
                                            if ((ptr.position - startPos).getDistance() > slop) {
                                                movedOrMulti = true
                                                return@withTimeoutOrNull false
                                            }
                                        }
                                    }
                                    if (longPressed == null && !movedOrMulti && size.width > 0 && size.height > 0) {
                                        val norm = Offset(
                                            (startPos.x / size.width).coerceIn(0f, 1f),
                                            (startPos.y / size.height).coerceIn(0f, 1f),
                                        )
                                        val hitIdx = findWordIndexAt(latestWords, norm, deg)
                                        if (hitIdx >= 0) {
                                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                            latestOnHandleDragChange(true)
                                            latestOnSelectionChange(
                                                ActiveTextSelection(
                                                    pageIndex = pageIndex,
                                                    startIdx = hitIdx,
                                                    endIdx = hitIdx,
                                                    showToolbar = false,
                                                )
                                            )
                                            try {
                                                while (true) {
                                                    val ev = awaitPointerEvent(PointerEventPass.Initial)
                                                    val ptr = ev.changes.firstOrNull { it.id == down.id }
                                                    if (ptr == null || !ptr.pressed) break
                                                    ptr.consume()
                                                    val curNorm = Offset(
                                                        (ptr.position.x / size.width).coerceIn(0f, 1f),
                                                        (ptr.position.y / size.height).coerceIn(0f, 1f),
                                                    )
                                                    val curIdx = findNearestWordIndexForDrag(latestWords, curNorm, deg)
                                                    if (curIdx >= 0) {
                                                        latestOnSelectionChange(
                                                            ActiveTextSelection(
                                                                pageIndex = pageIndex,
                                                                startIdx = hitIdx,
                                                                endIdx = curIdx,
                                                                showToolbar = false,
                                                            )
                                                        )
                                                    }
                                                }
                                            } finally {
                                                latestOnHandleDragChange(false)
                                                val finished = latestActiveSelection
                                                if (finished != null && finished.pageIndex == pageIndex) {
                                                    latestOnSelectionChange(finished.copy(showToolbar = true))
                                                }
                                            }
                                        }
                                    }
                                }
                            },
                    ) {
                        val sel = activeSelection
                        if (sel != null && textWords.isNotEmpty()) {
                            val lo = sel.minIdx.coerceIn(0, textWords.lastIndex)
                            val hi = sel.maxIdx.coerceIn(0, textWords.lastIndex)
                            val selColor = Color(0xFF2563EB)

                            // Translucent selection highlight rectangles grouped per line
                            Canvas(modifier = Modifier.matchParentSize()) {
                                val byLine = linkedMapOf<Int, MutableList<Rect>>()
                                for (i in lo..hi) {
                                    val w = textWords[i]
                                    val r = pageNormRectToViewRect(w, deg)
                                    byLine.getOrPut(w.lineIndex) { mutableListOf() }.add(r)
                                }
                                byLine.values.forEach { rects ->
                                    val l = rects.minOf { it.left } * size.width
                                    val t = rects.minOf { it.top } * size.height
                                    val ri = rects.maxOf { it.right } * size.width
                                    val b = rects.maxOf { it.bottom } * size.height
                                    drawRoundRect(
                                        color = selColor.copy(alpha = 0.28f),
                                        topLeft = Offset(l - 2f, t - 1f),
                                        size = Size((ri - l + 4f).coerceAtLeast(4f), (b - t + 2f).coerceAtLeast(6f)),
                                        cornerRadius = androidx.compose.ui.geometry.CornerRadius(4f, 4f),
                                    )
                                }
                            }

                            // Compute Start & End handle anchor points
                            val startRect = pageNormRectToViewRect(textWords[lo], deg)
                            val endRect = pageNormRectToViewRect(textWords[hi], deg)

                            // Start Teardrop Handle (bottom-left of first word, >= 44dp invisible hit target)
                            BoxWithConstraints(modifier = Modifier.matchParentSize()) {
                                val boxWpx = with(densitySel) { maxWidth.toPx() }
                                val boxHpx = with(densitySel) { maxHeight.toPx() }
                                val startX = (startRect.left * boxWpx)
                                val startY = (startRect.bottom * boxHpx)
                                val endX = (endRect.right * boxWpx)
                                val endY = (endRect.bottom * boxHpx)
                                val halfHit = handleHitPx / 2f

                                // Left/Start handle
                                Box(
                                    modifier = Modifier
                                        .offset {
                                            IntOffset(
                                                (startX - halfHit - with(densitySel) { 6.dp.toPx() }).roundToInt(),
                                                (startY - with(densitySel) { 6.dp.toPx() }).roundToInt(),
                                            )
                                        }
                                        .size(44.dp)
                                        .pointerInput(pageIndex, deg, "start") {
                                            detectDragGestures(
                                                onDragStart = {
                                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                    latestOnHandleDragChange(true)
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    latestOnSelectionChange(cur.copy(showToolbar = false))
                                                },
                                                onDragEnd = {
                                                    latestOnHandleDragChange(false)
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    latestOnSelectionChange(cur.copy(showToolbar = true))
                                                },
                                                onDragCancel = {
                                                    latestOnHandleDragChange(false)
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    latestOnSelectionChange(cur.copy(showToolbar = true))
                                                },
                                                onDrag = { change, _ ->
                                                    change.consume()
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    val px = startX + change.position.x - halfHit
                                                    val py = startY + change.position.y - with(densitySel) { 10.dp.toPx() }
                                                    latestOnHandleDragRootY(pageRootOrigin.y + py)
                                                    val norm = Offset(
                                                        (px / boxWpx.coerceAtLeast(1f)).coerceIn(0f, 1f),
                                                        (py / boxHpx.coerceAtLeast(1f)).coerceIn(0f, 1f),
                                                    )
                                                    val idx = findNearestWordIndexForDrag(latestWords, norm, deg)
                                                    if (idx >= 0) {
                                                        latestOnSelectionChange(
                                                            ActiveTextSelection(
                                                                pageIndex = pageIndex,
                                                                startIdx = idx,
                                                                endIdx = cur.maxIdx,
                                                                showToolbar = false,
                                                            )
                                                        )
                                                    }
                                                },
                                            )
                                        },
                                    contentAlignment = Alignment.TopCenter,
                                ) {
                                    Canvas(modifier = Modifier.padding(top = 4.dp).size(18.dp)) {
                                        val w = size.width
                                        val h = size.height
                                        val drop = Path().apply {
                                            moveTo(w * 0.85f, h * 0.08f)
                                            lineTo(w * 0.25f, h * 0.35f)
                                            quadraticTo(w * 0.05f, h * 0.62f, w * 0.45f, h * 0.88f)
                                            quadraticTo(w * 0.90f, h * 0.92f, w * 0.88f, h * 0.50f)
                                            close()
                                        }
                                        drawPath(drop, color = Color.White, style = Stroke(width = 4f))
                                        drawPath(drop, color = selColor)
                                    }
                                }

                                // Right/End handle
                                Box(
                                    modifier = Modifier
                                        .offset {
                                            IntOffset(
                                                (endX - halfHit + with(densitySel) { 6.dp.toPx() }).roundToInt(),
                                                (endY - with(densitySel) { 6.dp.toPx() }).roundToInt(),
                                            )
                                        }
                                        .size(44.dp)
                                        .pointerInput(pageIndex, deg, "end") {
                                            detectDragGestures(
                                                onDragStart = {
                                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                    latestOnHandleDragChange(true)
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    latestOnSelectionChange(cur.copy(showToolbar = false))
                                                },
                                                onDragEnd = {
                                                    latestOnHandleDragChange(false)
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    latestOnSelectionChange(cur.copy(showToolbar = true))
                                                },
                                                onDragCancel = {
                                                    latestOnHandleDragChange(false)
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    latestOnSelectionChange(cur.copy(showToolbar = true))
                                                },
                                                onDrag = { change, _ ->
                                                    change.consume()
                                                    val cur = latestActiveSelection ?: return@detectDragGestures
                                                    val px = endX + change.position.x - halfHit
                                                    val py = endY + change.position.y - with(densitySel) { 10.dp.toPx() }
                                                    latestOnHandleDragRootY(pageRootOrigin.y + py)
                                                    val norm = Offset(
                                                        (px / boxWpx.coerceAtLeast(1f)).coerceIn(0f, 1f),
                                                        (py / boxHpx.coerceAtLeast(1f)).coerceIn(0f, 1f),
                                                    )
                                                    val idx = findNearestWordIndexForDrag(latestWords, norm, deg)
                                                    if (idx >= 0) {
                                                        latestOnSelectionChange(
                                                            ActiveTextSelection(
                                                                pageIndex = pageIndex,
                                                                startIdx = cur.minIdx,
                                                                endIdx = idx,
                                                                showToolbar = false,
                                                            )
                                                        )
                                                    }
                                                },
                                            )
                                        },
                                    contentAlignment = Alignment.TopCenter,
                                ) {
                                    Canvas(modifier = Modifier.padding(top = 4.dp).size(18.dp)) {
                                        val w = size.width
                                        val h = size.height
                                        val drop = Path().apply {
                                            moveTo(w * 0.15f, h * 0.08f)
                                            lineTo(w * 0.75f, h * 0.35f)
                                            quadraticTo(w * 0.95f, h * 0.62f, w * 0.55f, h * 0.88f)
                                            quadraticTo(w * 0.10f, h * 0.92f, w * 0.12f, h * 0.50f)
                                            close()
                                        }
                                        drawPath(drop, color = Color.White, style = Stroke(width = 4f))
                                        drawPath(drop, color = selColor)
                                    }
                                }
                            }
                        }
                    }
                }

                val draftBrushPoints = remember(pageIndex, deg) { mutableStateListOf<Offset>() }

                Canvas(
                    modifier = Modifier
                        .matchParentSize()
                        .then(
                            if (annotTool != PdfAnnotTool.NONE) {
                                Modifier.pointerInput(annotTool, annotColorHex, highlightThickness, pageIndex, deg) {
                                    detectDragGestures(
                                        onDragStart = { offset ->
                                            if (size.width <= 0 || size.height <= 0) return@detectDragGestures
                                            val startPt = Offset(
                                                (offset.x / size.width).coerceIn(0f, 1f),
                                                (offset.y / size.height).coerceIn(0f, 1f),
                                            )
                                            if (annotTool == PdfAnnotTool.HIGHLIGHT) {
                                                draftBrushPoints.clear()
                                                draftBrushPoints.add(startPt)
                                            } else {
                                                draftStart = startPt
                                                draftEnd = startPt
                                            }
                                        },
                                        onDrag = { change, _ ->
                                            if (size.width <= 0 || size.height <= 0) return@detectDragGestures
                                            change.consume()
                                            val raw = Offset(
                                                (change.position.x / size.width).coerceIn(0f, 1f),
                                                (change.position.y / size.height).coerceIn(0f, 1f),
                                            )
                                            if (annotTool == PdfAnnotTool.HIGHLIGHT && draftBrushPoints.isNotEmpty()) {
                                                val prev = draftBrushPoints.last()
                                                val dx = raw.x - prev.x
                                                val dy = raw.y - prev.y
                                                // 65% Photoshop-style smoothing with 82% horizontal assist for straight text highlighting
                                                val sx = prev.x * 0.65f + raw.x * 0.35f
                                                val yFactor = if (abs(dx) > abs(dy) * 1.5f) 0.82f else 0.65f
                                                val sy = prev.y * yFactor + raw.y * (1f - yFactor)
                                                if (hypot(sx - prev.x, sy - prev.y) >= 0.004f) {
                                                    draftBrushPoints.add(Offset(sx, sy))
                                                }
                                            } else {
                                                draftEnd = raw
                                            }
                                        },
                                        onDragEnd = {
                                            if (annotTool == PdfAnnotTool.HIGHLIGHT) {
                                                val pts = draftBrushPoints.toList()
                                                draftBrushPoints.clear()
                                                if (pts.size > 1) {
                                                    val pagePts = pts.map { p ->
                                                        val np = viewToPageNorm(p, deg)
                                                        np.x to np.y
                                                    }
                                                    latestOnAddAnnotation(
                                                        PdfStrokeAnnotation(
                                                            id = "${System.nanoTime()}",
                                                            page = pageIndex + 1,
                                                            tool = PdfAnnotTool.HIGHLIGHT,
                                                            colorHex = annotColorHex,
                                                            x1 = pagePts.first().first,
                                                            y1 = pagePts.first().second,
                                                            x2 = pagePts.last().first,
                                                            y2 = pagePts.last().second,
                                                            points = pagePts,
                                                            strokeWidth = highlightThickness,
                                                        ),
                                                    )
                                                }
                                            } else {
                                                val s = draftStart
                                                val e = draftEnd
                                                draftStart = null
                                                draftEnd = null
                                                if (s != null && e != null && hypot(e.x - s.x, e.y - s.y) > 0.02f) {
                                                    val ps = viewToPageNorm(s, deg)
                                                    val pe = viewToPageNorm(e, deg)
                                                    latestOnAddAnnotation(
                                                        PdfStrokeAnnotation(
                                                            id = "${System.nanoTime()}",
                                                            page = pageIndex + 1,
                                                            tool = annotTool,
                                                            colorHex = annotColorHex,
                                                            x1 = ps.x,
                                                            y1 = ps.y,
                                                            x2 = pe.x,
                                                            y2 = pe.y,
                                                        ),
                                                    )
                                                }
                                            }
                                        },
                                        onDragCancel = {
                                            draftBrushPoints.clear()
                                            draftStart = null
                                            draftEnd = null
                                        },
                                    )
                                }
                            } else {
                                Modifier
                            },
                        ),
                ) {
                    fun drawSmoothBrush(pts: List<Offset>, color: Color, widthNorm: Float) {
                        if (pts.size < 2) return
                        val strokePx = (size.width * widthNorm).coerceIn(10f, 80f)
                        val path = Path().apply {
                            moveTo(pts[0].x * size.width, pts[0].y * size.height)
                            for (i in 1 until pts.size - 1) {
                                val cx = pts[i].x * size.width
                                val cy = pts[i].y * size.height
                                val mx = (pts[i].x + pts[i + 1].x) * 0.5f * size.width
                                val my = (pts[i].y + pts[i + 1].y) * 0.5f * size.height
                                quadraticTo(cx, cy, mx, my)
                            }
                            lineTo(pts.last().x * size.width, pts.last().y * size.height)
                        }
                        drawPath(
                            path = path,
                            color = color.copy(alpha = 0.38f),
                            style = Stroke(width = strokePx, cap = StrokeCap.Round, join = StrokeJoin.Round),
                        )
                    }

                    annotations.forEach { a ->
                        if (a.tool == PdfAnnotTool.HIGHLIGHT) {
                            if (a.points.size > 1) {
                                drawSmoothBrush(
                                    a.points.map { (px, py) -> pageToViewNorm(px, py, deg) },
                                    Color(a.colorHex),
                                    a.strokeWidth,
                                )
                            } else {
                                val v1 = pageToViewNorm(a.x1, a.y1, deg)
                                val v2 = pageToViewNorm(a.x2, a.y2, deg)
                                val left = min(v1.x, v2.x) * size.width
                                val top = min(v1.y, v2.y) * size.height
                                val w = max(12f, abs(v2.x - v1.x) * size.width)
                                val h = max(18f, abs(v2.y - v1.y) * size.height)
                                drawRect(Color(a.colorHex).copy(alpha = 0.42f), Offset(left, top), Size(w, h))
                            }
                        } else {
                            val v1 = pageToViewNorm(a.x1, a.y1, deg)
                            val v2 = pageToViewNorm(a.x2, a.y2, deg)
                            val y = if (a.tool == PdfAnnotTool.UNDERLINE) max(v1.y, v2.y) * size.height else ((v1.y + v2.y) / 2f) * size.height
                            drawLine(
                                color = if (a.tool == PdfAnnotTool.UNDERLINE) Color(0xFF2563EB) else Color(0xFFE11D48),
                                start = Offset(v1.x * size.width, y),
                                end = Offset(v2.x * size.width, y),
                                strokeWidth = 5f,
                                cap = StrokeCap.Round,
                            )
                        }
                    }
                    if (draftBrushPoints.size > 1 && annotTool == PdfAnnotTool.HIGHLIGHT) {
                        drawSmoothBrush(draftBrushPoints, Color(annotColorHex), highlightThickness)
                    }
                    val ds = draftStart
                    val de = draftEnd
                    if (ds != null && de != null && (annotTool == PdfAnnotTool.UNDERLINE || annotTool == PdfAnnotTool.STRIKE)) {
                        val y = if (annotTool == PdfAnnotTool.UNDERLINE) max(ds.y, de.y) * size.height else ((ds.y + de.y) / 2f) * size.height
                        drawLine(
                            color = if (annotTool == PdfAnnotTool.UNDERLINE) Color(0xFF2563EB) else Color(0xFFE11D48),
                            start = Offset(ds.x * size.width, y),
                            end = Offset(de.x * size.width, y),
                            strokeWidth = 5f,
                            cap = StrokeCap.Round,
                        )
                    }
                }
            }
        } else {
            val expectedRatio = if (deg == 90 || deg == 270) {
                (1f / basePageRatio).coerceIn(0.1f, 10f)
            } else {
                basePageRatio.coerceIn(0.1f, 10f)
            }
            PdfPagePlaceholder(
                pageNumber = pageIndex + 1,
                aspectRatio = expectedRatio,
                fitPage = fitPage,
                readingTheme = readingTheme,
            )
        }
    }
}

@Composable
private fun PdfPagePlaceholder(
    pageNumber: Int,
    aspectRatio: Float,
    fitPage: Boolean,
    readingTheme: ReadingTheme,
) {
    val transition = rememberInfiniteTransition(label = "pdfPageSkeleton")
    val pulseAlpha by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 0.88f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "pdfPageSkeletonAlpha",
    )
    val barColor = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xFF242424)
        ReadingTheme.SEPIA -> Color(0xFFE4D6C1)
        ReadingTheme.LIGHT -> Color(0xFFE2E8F0)
    }
    val labelColor = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xFF737373)
        ReadingTheme.SEPIA -> Color(0xFF7C6B57)
        ReadingTheme.LIGHT -> Color(0xFF94A3B8)
    }

    Box(
        modifier = (if (fitPage) Modifier else Modifier.fillMaxWidth())
            .aspectRatio(aspectRatio)
            .padding(24.dp),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .graphicsLayer { alpha = pulseAlpha },
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.45f)
                    .height(14.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(barColor),
            )
            Spacer(Modifier.height(6.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.92f)
                    .height(10.dp)
                    .clip(RoundedCornerShape(5.dp))
                    .background(barColor),
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.84f)
                    .height(10.dp)
                    .clip(RoundedCornerShape(5.dp))
                    .background(barColor),
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.70f)
                    .height(10.dp)
                    .clip(RoundedCornerShape(5.dp))
                    .background(barColor),
            )
        }

        Text(
            text = "Page $pageNumber",
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.SemiBold,
            color = labelColor,
            modifier = Modifier.align(Alignment.BottomEnd),
        )
    }
}
