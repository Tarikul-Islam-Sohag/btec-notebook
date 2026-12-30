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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import bd.edu.btec.notebook.data.DrivePdfPageCounts
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import androidx.compose.ui.platform.LocalDensity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

data class PdfViewerTarget(
    val title: String,
    val originalUrl: String,
    val directPdfUrl: String? = null,
    val subjectCode: String = "PDF",
    val platform: String = "Drive",
    val category: String = "",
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
)

private val HIGHLIGHT_SWATCHES = listOf(
    0xFFFDE68AL,
    0xFFA7F3D0L,
    0xFFBAE6FDL,
    0xFFFECDD3L,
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
    depth: Int = 0,
    cookies: List<String> = emptyList(),
) {
    if (depth > 5) throw IllegalStateException("Too many redirects while downloading PDF.")
    val conn = (URL(targetUrl).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15000
        readTimeout = 30000
        instanceFollowRedirects = false
        setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) BTEC-NOTEBOOK-Android")
        if (cookies.isNotEmpty()) setRequestProperty("Cookie", cookies.joinToString("; "))
    }
    try {
        val code = conn.responseCode
        val nextCookies = mergeCookies(cookies, conn.headerFields["Set-Cookie"])
        if (code in 300..399) {
            val loc = conn.getHeaderField("Location")
            if (!loc.isNullOrBlank()) {
                val resolved = URL(URL(targetUrl), loc).toString()
                conn.disconnect()
                downloadUrlWithDriveConfirm(resolved, temp, driveId, onProgress, depth + 1, nextCookies)
                return
            }
        }
        if (code !in 200..299) {
            throw IllegalStateException("Could not load PDF (HTTP $code).")
        }
        val contentType = conn.contentType.orEmpty().lowercase()
        if (contentType.contains("text/html") && !driveId.isNullOrBlank() && depth < 4) {
            val html = conn.inputStream.bufferedReader().use { it.readText().take(200_000) }
            val nextUrl = extractDriveConfirmUrl(html, driveId)
                ?: if (!targetUrl.contains("drive.google.com/uc")) "https://drive.google.com/uc?export=download&id=$driveId&confirm=t" else null
            conn.disconnect()
            if (nextUrl != null) {
                downloadUrlWithDriveConfirm(nextUrl, temp, driveId, onProgress, depth + 1, nextCookies)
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
                    val read = input.read(buf)
                    if (read <= 0) break
                    output.write(buf, 0, read)
                    downloaded += read
                    if (total > 0) {
                        onProgress((downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f))
                    }
                }
            }
        }
        if (!isPdfFile(temp) && !driveId.isNullOrBlank() && depth < 4 && temp.length() < 512_000L) {
            val html = try { temp.readText() } catch (_: Exception) { "" }
            temp.delete()
            val nextUrl = extractDriveConfirmUrl(html, driveId)
                ?: if (!targetUrl.contains("drive.google.com/uc")) "https://drive.google.com/uc?export=download&id=$driveId&confirm=t" else null
            conn.disconnect()
            if (nextUrl != null) {
                downloadUrlWithDriveConfirm(nextUrl, temp, driveId, onProgress, depth + 1, nextCookies)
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
        dir.listFiles()?.forEach { f ->
            if (f.name.endsWith(".part") && f != keepFile) {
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
    onProgress: (Float) -> Unit,
): File = withContext(Dispatchers.IO) {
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

    val temp = File(dir, "$safeName.part")
    val driveId = extractDriveFileId(url)
    downloadUrlWithDriveConfirm(url, temp, driveId, onProgress)
    if (!isPdfFile(temp)) {
        temp.delete()
        throw IllegalStateException("This file requires Google Drive to open (private, non-PDF, or large file).")
    }
    if (file.exists()) file.delete()
    temp.renameTo(file)
    file.setLastModified(System.currentTimeMillis())
    prunePdfCache(dir, keepFile = file)
    onProgress(1f)
    file
}

private fun isPdfFile(file: File): Boolean {
    return try {
        val header = ByteArray(5)
        file.inputStream().use { it.read(header) }
        header.size == 5 && String(header, Charsets.US_ASCII) == "%PDF-"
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
    val cleanName = title.replace(Regex("[^\\w.-]+"), "_") + ".pdf"
    try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/BTEC-NOTEBOOK")
            }
            val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            if (uri != null) {
                context.contentResolver.openOutputStream(uri)?.use { out ->
                    cachedFile.inputStream().use { it.copyTo(out) }
                }
                Toast.makeText(context, "Saved to Downloads/BTEC-NOTEBOOK", Toast.LENGTH_SHORT).show()
                return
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
                val info = PrintDocumentInfo.Builder("$title.pdf")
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
                try {
                    FileInputStream(cachedFile).use { input ->
                        FileOutputStream(destination.fileDescriptor).use { output ->
                            input.copyTo(output)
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
        List(arr.length()) { idx ->
            val o = arr.getJSONObject(idx)
            PdfStrokeAnnotation(
                id = o.getString("id"),
                page = o.getInt("page"),
                tool = PdfAnnotTool.valueOf(o.getString("tool")),
                colorHex = o.getLong("colorHex"),
                x1 = o.getDouble("x1").toFloat(),
                y1 = o.getDouble("y1").toFloat(),
                x2 = o.getDouble("x2").toFloat(),
                y2 = o.getDouble("y2").toFloat(),
            )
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
    var pfd by remember(target) { mutableStateOf<ParcelFileDescriptor?>(null) }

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
    var annotColorHex by remember { mutableLongStateOf(HIGHLIGHT_SWATCHES[0]) }
    var noteDialogOpen by remember { mutableStateOf(false) }
    var noteDraft by remember { mutableStateOf("") }
    var textSheetOpen by remember { mutableStateOf(false) }
    var textSheetPage by remember { mutableIntStateOf(1) }
    var extractedTextLoading by remember { mutableStateOf(false) }
    var extractedPageText by remember { mutableStateOf("") }
    val extractedTextCache = remember(target) { mutableMapOf<Int, String>() }

    // Intercept system Back for internal sheets/menus/drawers before closing the PDF viewer itself
    val hasInternalPdfOverlay = textSheetOpen || moreMenuExpanded || noteDialogOpen || goToPageDialogOpen || toolsSheetOpen || (showChrome && (searchOpen || annotBarOpen)) || drawerOpen
    BackHandler(enabled = hasInternalPdfOverlay) {
        when {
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
    val textLineCache = remember(target) { java.util.concurrent.ConcurrentHashMap<Int, List<PdfTextLine>>() }
    LaunchedEffect(cachedFile) {
        if (cachedFile != null) {
            withContext(Dispatchers.IO) {
                try {
                    PDFBoxResourceLoader.init(context.applicationContext)
                } catch (_: Throwable) {
                }
            }
        }
    }
    val isClosed = remember(target) { AtomicBoolean(false) }
    val listState = rememberLazyListState()
    val pagerState = rememberPagerState(initialPage = 0, pageCount = { max(1, pageCount) })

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
        val maxX = (viewportWidthPx * (scale - 1f)) / 2f
        val maxY = (viewportHeightPx * (scale - 1f)) / 2f
        return Offset(
            x = raw.x.coerceIn(-maxX, maxX),
            y = raw.y.coerceIn(-maxY, maxY),
        )
    }

    fun applyZoomAt(newScaleRaw: Float, focalPoint: Offset, panDelta: Offset = Offset.Zero) {
        val newScale = newScaleRaw.coerceIn(1f, 4f)
        if (newScale <= 1.01f) {
            zoom = 1f
            panOffset = Offset.Zero
            return
        }
        val oldScale = zoom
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
            .putInt("${progressKey}_page", index)
            .putInt("${progressKey}_offset", offset)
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
    var searchHitIndex by remember(searchQuery) { mutableIntStateOf(0) }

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
            val file = downloadPdfToCache(context, directUrl) { p -> downloadProgress = p }
            val (descriptor, pdfRenderer) = withContext(Dispatchers.IO) {
                val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                try {
                    fd to PdfRenderer(fd)
                } catch (e: Exception) {
                    try { fd.close() } catch (_: Exception) {}
                    // Cached file might be corrupted — remove and rethrow so user can retry cleanly
                    file.delete()
                    throw e
                }
            }
            cachedFile = file
            pfd = descriptor
            renderer = pdfRenderer
            pageCount = pdfRenderer.pageCount
            if (pdfRenderer.pageCount > 0) {
                DrivePdfPageCounts.save(context, target.originalUrl, pdfRenderer.pageCount)
            }
        } catch (e: Exception) {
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
            val r = renderer
            val d = pfd
            CoroutineScope(Dispatchers.IO).launch {
                renderMutex.withLock {
                    try { r?.close() } catch (_: Exception) {}
                    try { d?.close() } catch (_: Exception) {}
                }
            }
        }
    }

    // Extract real selectable text using offline pdfbox-android whenever Copy Text sheet opens or page changes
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
        val text = withContext(Dispatchers.IO) {
            try {
                PDFBoxResourceLoader.init(context.applicationContext)
                PDDocument.load(file).use { doc ->
                    val p = textSheetPage.coerceIn(1, doc.numberOfPages.coerceAtLeast(1))
                    val stripper = PDFTextStripper().apply {
                        startPage = p
                        endPage = p
                        sortByPosition = true
                    }
                    stripper.getText(doc).trim()
                }
            } catch (e: Exception) {
                ""
            }
        }
        extractedTextCache[textSheetPage] = text
        extractedPageText = text
        extractedTextLoading = false
    }

    val canvasBg = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xFF000000)
        ReadingTheme.SEPIA -> Color(0xFFF3E9DC)
        ReadingTheme.LIGHT -> Color(0xFFF1F5F9)
    }
    val chromeBg = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xEE121212)
        ReadingTheme.SEPIA -> Color(0xF2FAF3E8)
        ReadingTheme.LIGHT -> MaterialTheme.colorScheme.surface.copy(alpha = 0.96f)
    }
    val chromeContent = when (readingTheme) {
        ReadingTheme.NIGHT -> Color.White
        ReadingTheme.SEPIA -> Color(0xFF3B2F2F)
        ReadingTheme.LIGHT -> MaterialTheme.colorScheme.onSurface
    }
    val chromeBorder = when (readingTheme) {
        ReadingTheme.NIGHT -> Color(0xFF262626)
        ReadingTheme.SEPIA -> Color(0xFFE3D5C1)
        ReadingTheme.LIGHT -> MaterialTheme.colorScheme.outlineVariant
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
                Column(
                    modifier = Modifier.fillMaxSize().padding(32.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Surface(
                        shape = RoundedCornerShape(24.dp),
                        color = chromeBg,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier.fillMaxWidth(0.85f),
                    ) {
                        Column(
                            modifier = Modifier.padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Icon(Icons.Outlined.PictureAsPdf, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(36.dp))
                            Text("Opening document...", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = chromeContent)
                            LinearProgressIndicator(
                                progress = { if (downloadProgress > 0f) downloadProgress else 0.15f },
                                modifier = Modifier.fillMaxWidth().height(6.dp).clip(CircleShape),
                            )
                            if (downloadProgress > 0f) {
                                Text("${(downloadProgress * 100).toInt()}%", fontSize = 11.sp, fontFamily = FontFamily.Monospace, color = chromeContent.copy(alpha = 0.65f))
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
                            Button(
                                onClick = { onOpenExternal(target.originalUrl) },
                                shape = RoundedCornerShape(14.dp),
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
                            // Double-tap zooms directly into the tapped point (or resets to 1x)
                            .pointerInput(target, annotTool) {
                                detectTapGestures(
                                    onTap = {
                                        if (annotTool == PdfAnnotTool.NONE) {
                                            showChrome = !showChrome
                                        }
                                    },
                                    onDoubleTap = { tapOffset ->
                                        if (zoom > 1.2f) resetZoom()
                                        else applyZoomAt(2.2f, tapOffset)
                                    },
                                )
                            }
                            // True centroid-locked pinch-to-zoom & smooth 1-finger pan when zoomed
                            .pointerInput(target, annotTool) {
                                awaitEachGesture {
                                    do {
                                        val event = awaitPointerEvent()
                                        val pressed = event.changes.count { it.pressed }
                                        if (pressed >= 2) {
                                            val zoomChange = event.calculateZoom()
                                            val panChange = event.calculatePan()
                                            val centroid = event.calculateCentroid(useCurrent = true)
                                            if (centroid != Offset.Unspecified && (zoomChange != 1f || panChange != Offset.Zero)) {
                                                applyZoomAt(zoom * zoomChange, centroid, panChange)
                                                event.changes.forEach { it.consume() }
                                            }
                                        } else if (pressed == 1 && zoom > 1.02f && annotTool == PdfAnnotTool.NONE) {
                                            val panChange = event.calculatePan()
                                            if (panChange != Offset.Zero) {
                                                val next = clampOffset(panOffset + panChange, zoom)
                                                if (next != panOffset) {
                                                    panOffset = next
                                                    event.changes.forEach { it.consume() }
                                                }
                                            }
                                        }
                                    } while (event.changes.any { it.pressed })
                                }
                            },
                    ) {
                        SideEffect {
                            viewportWidthPx = constraints.maxWidth.toFloat().coerceAtLeast(1f)
                            viewportHeightPx = constraints.maxHeight.toFloat().coerceAtLeast(1f)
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
                                    userScrollEnabled = zoom <= 1.02f && annotTool == PdfAnnotTool.NONE,
                                    modifier = Modifier.fillMaxSize(),
                                    contentPadding = PaddingValues(
                                        start = 12.dp,
                                        end = 12.dp,
                                        top = if (showChrome) 76.dp else 16.dp,
                                        bottom = if (showChrome) 150.dp else 24.dp,
                                    ),
                                    verticalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    items(pageCount, key = { it }) { pageIndex ->
                                        val pNum = pageIndex + 1
                                        PdfPageItem(
                                            renderer = activeRenderer,
                                            pageIndex = pageIndex,
                                            renderMutex = renderMutex,
                                            isClosed = isClosed,
                                            rotation = rotation,
                                            colorFilter = colorFilter,
                                            fitPage = false,
                                            annotTool = annotTool,
                                            annotColorHex = annotColorHex,
                                            annotations = annotations.filter { it.page == pNum },
                                            pdfFile = cachedFile,
                                            textMutex = textMutex,
                                            textLineCache = textLineCache,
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
                                    userScrollEnabled = zoom <= 1.02f && annotTool == PdfAnnotTool.NONE,
                                    modifier = Modifier.fillMaxSize(),
                                    contentPadding = PaddingValues(
                                        start = 12.dp,
                                        end = 12.dp,
                                        top = if (showChrome) 80.dp else 18.dp,
                                        bottom = if (showChrome) 132.dp else 18.dp,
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
                                            colorFilter = colorFilter,
                                            fitPage = fitPage,
                                            annotTool = annotTool,
                                            annotColorHex = annotColorHex,
                                            annotations = annotations.filter { it.page == pNum },
                                            pdfFile = cachedFile,
                                            textMutex = textMutex,
                                            textLineCache = textLineCache,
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

        // Modern Floating Top Bar
        AnimatedVisibility(
            visible = showChrome,
            enter = slideInVertically { -it } + fadeIn(),
            exit = slideOutVertically { -it } + fadeOut(),
            modifier = Modifier.align(Alignment.TopCenter),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(22.dp),
                    color = chromeBg,
                    border = BorderStroke(1.dp, chromeBorder),
                    modifier = Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(22.dp), clip = false),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        IconButton(
                            onClick = {
                                if (hasRestoredProgress && pageCount > 0) {
                                    val idx = if (viewMode == PdfViewMode.VERTICAL) listState.firstVisibleItemIndex else pagerState.currentPage
                                    val off = if (viewMode == PdfViewMode.VERTICAL) listState.firstVisibleItemScrollOffset else 0
                                    saveProgress(idx, off)
                                }
                                onBack()
                            },
                            modifier = Modifier.size(38.dp),
                        ) {
                            Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back", tint = chromeContent, modifier = Modifier.size(20.dp))
                        }

                        Column(Modifier.weight(1f)) {
                            Text(
                                text = target.title,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = chromeContent,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = if (pageCount > 0) "Page $currentPage of $pageCount" else "PDF Reader",
                                fontSize = 11.sp,
                                color = chromeContent.copy(alpha = 0.62f),
                            )
                        }

                        if (pageCount > 0) {
                            IconButton(onClick = { searchOpen = !searchOpen }, modifier = Modifier.size(36.dp)) {
                                Icon(
                                    Icons.Outlined.Search,
                                    "Search",
                                    tint = if (searchOpen) MaterialTheme.colorScheme.primary else chromeContent,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                            if (onTogglePin != null) {
                                IconButton(
                                    onClick = {
                                        onTogglePin()
                                        toastMsg = if (isPinned) "Removed from Saved" else "Pinned to Saved"
                                    },
                                    modifier = Modifier.size(36.dp),
                                ) {
                                    Icon(
                                        if (isPinned) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                                        if (isPinned) "Unpin PDF" else "Pin PDF",
                                        tint = if (isPinned) MaterialTheme.colorScheme.primary else chromeContent,
                                        modifier = Modifier.size(19.dp),
                                    )
                                }
                            }
                            IconButton(
                                onClick = {
                                    val next = if (isBookmarked) bookmarks - currentPage else (bookmarks + currentPage).sorted()
                                    bookmarks = next
                                    saveBookmarks(progressPrefs, progressKey, next)
                                    toastMsg = if (isBookmarked) "Bookmark removed" else "Bookmarked page $currentPage"
                                },
                                modifier = Modifier.size(36.dp),
                            ) {
                                Icon(
                                    if (isBookmarked) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                                    "Bookmark",
                                    tint = if (isBookmarked) Color(0xFFF59E0B) else chromeContent,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }

                        Box {
                            IconButton(onClick = { moreMenuExpanded = true }, modifier = Modifier.size(36.dp)) {
                                Icon(Icons.Outlined.MoreVert, "More", tint = chromeContent, modifier = Modifier.size(20.dp))
                            }
                            DropdownMenu(
                                expanded = moreMenuExpanded,
                                onDismissRequest = { moreMenuExpanded = false },
                            ) {
                                DropdownMenuItem(
                                    text = { Text("Download Offline") },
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
                }

                // Floating Search Bar
                AnimatedVisibility(visible = searchOpen && pageCount > 0) {
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = chromeBg,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(18.dp), clip = false),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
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
                                text = if (searchResults.isNotEmpty()) "${searchHitIndex + 1}/${searchResults.size}" else "0",
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace,
                                color = chromeContent.copy(alpha = 0.7f),
                            )
                            IconButton(
                                onClick = {
                                    if (searchResults.isNotEmpty()) {
                                        searchHitIndex = (searchHitIndex - 1 + searchResults.size) % searchResults.size
                                        jumpToPage(searchResults[searchHitIndex].first)
                                    }
                                },
                                modifier = Modifier.size(32.dp),
                            ) { Icon(Icons.Outlined.KeyboardArrowUp, "Prev", tint = chromeContent) }
                            IconButton(
                                onClick = {
                                    if (searchResults.isNotEmpty()) {
                                        searchHitIndex = (searchHitIndex + 1) % searchResults.size
                                        jumpToPage(searchResults[searchHitIndex].first)
                                    }
                                },
                                modifier = Modifier.size(32.dp),
                            ) { Icon(Icons.Outlined.KeyboardArrowDown, "Next", tint = chromeContent) }
                            IconButton(
                                onClick = {
                                    searchOpen = false
                                    searchQuery = ""
                                },
                                modifier = Modifier.size(32.dp),
                            ) { Icon(Icons.Outlined.Close, "Close", tint = chromeContent) }
                        }
                    }
                }
            }
        }

        // Floating Zoom Reset Pill (appears whenever zoomed in)
        AnimatedVisibility(
            visible = zoom > 1.05f && pageCount > 0,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = if (showChrome) 74.dp else 18.dp),
        ) {
            Surface(
                onClick = { resetZoom() },
                shape = CircleShape,
                color = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.shadow(6.dp, CircleShape, clip = false),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(Icons.Outlined.ZoomOutMap, null, modifier = Modifier.size(15.dp))
                    Text("${(zoom * 100).toInt()}% • Reset", fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        // Floating Action Toast Pill
        AnimatedVisibility(
            visible = toastMsg != null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = if (showChrome) 144.dp else 28.dp),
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

        // Modern Floating Bottom Dock
        AnimatedVisibility(
            visible = showChrome && pageCount > 0,
            enter = slideInVertically { it } + fadeIn(),
            exit = slideOutVertically { it } + fadeOut(),
            modifier = Modifier.align(Alignment.BottomCenter),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                // Contextual Annotation Strip (only visible when Annotate is active)
                AnimatedVisibility(visible = annotBarOpen) {
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = chromeBg,
                        border = BorderStroke(1.dp, chromeBorder),
                        modifier = Modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(18.dp), clip = false),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                                PdfAnnotTool.entries.forEach { tool ->
                                    FilterChip(
                                        selected = annotTool == tool,
                                        onClick = { annotTool = tool },
                                        label = { Text(tool.label, fontSize = 10.5.sp) },
                                    )
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                HIGHLIGHT_SWATCHES.forEach { hex ->
                                    Surface(
                                        onClick = { annotColorHex = hex },
                                        shape = CircleShape,
                                        color = Color(hex),
                                        border = if (annotColorHex == hex) BorderStroke(2.dp, MaterialTheme.colorScheme.primary) else null,
                                        modifier = Modifier.size(20.dp),
                                    ) {}
                                }
                            }
                        }
                    }
                }

                // Sleek Unified Dock: Scrubber + 5 Modern Quick Actions
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = chromeBg,
                    border = BorderStroke(1.dp, chromeBorder),
                    modifier = Modifier.fillMaxWidth().shadow(10.dp, RoundedCornerShape(24.dp), clip = false),
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        // Compact Go-to-Page Stepper Pill (no bulky slider)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary.copy(alpha = 0.10f),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp),
                                ) {
                                    IconButton(
                                        onClick = { jumpToPage(currentPage - 1) },
                                        enabled = currentPage > 1,
                                        modifier = Modifier.size(28.dp),
                                    ) {
                                        Icon(Icons.Outlined.ChevronLeft, "Previous page", modifier = Modifier.size(18.dp))
                                    }
                                    Text(
                                        text = "$currentPage / $pageCount",
                                        fontSize = 11.5.sp,
                                        fontFamily = FontFamily.Monospace,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .clickable {
                                                goToPageInput = currentPage.toString()
                                                goToPageDialogOpen = true
                                            }
                                            .padding(horizontal = 10.dp, vertical = 3.dp),
                                    )
                                    IconButton(
                                        onClick = { jumpToPage(currentPage + 1) },
                                        enabled = currentPage < pageCount,
                                        modifier = Modifier.size(28.dp),
                                    ) {
                                        Icon(Icons.Outlined.ChevronRight, "Next page", modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                        }

                        // 5 Clean Quick Actions
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            DockActionItem(
                                icon = Icons.Outlined.GridView,
                                label = "Pages",
                                active = drawerOpen,
                                contentColor = chromeContent,
                                onClick = { drawerOpen = true },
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
                                icon = Icons.Outlined.Edit,
                                label = "Annotate",
                                active = annotBarOpen,
                                contentColor = chromeContent,
                                onClick = {
                                    annotBarOpen = !annotBarOpen
                                    if (!annotBarOpen) annotTool = PdfAnnotTool.NONE
                                },
                            )
                            DockActionItem(
                                icon = Icons.AutoMirrored.Outlined.StickyNote2,
                                label = if (pageNotesCount > 0) "Note ($pageNotesCount)" else "Note",
                                active = pageNotesCount > 0,
                                contentColor = chromeContent,
                                onClick = { noteDialogOpen = true },
                            )
                            DockActionItem(
                                icon = Icons.Outlined.Tune,
                                label = "Tools",
                                active = toolsSheetOpen,
                                contentColor = chromeContent,
                                onClick = { toolsSheetOpen = true },
                            )
                        }
                    }
                }
            }
        }
    }

    // Modern Tools Sheet (Zoom, Fit, Scroll/Flip, Rotate, Clear Annotations)
    if (toolsSheetOpen) {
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
                        FilledTonalIconButton(onClick = { applyZoomAt(zoom - 0.35f, Offset(viewportWidthPx / 2f, viewportHeightPx / 2f)) }) {
                            Icon(Icons.Outlined.Remove, "Zoom out")
                        }
                        Text("${(zoom * 100).toInt()}%", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, modifier = Modifier.widthIn(min = 48.dp))
                        FilledTonalIconButton(onClick = { applyZoomAt(zoom + 0.35f, Offset(viewportWidthPx / 2f, viewportHeightPx / 2f)) }) {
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
                            val idx = currentPage - 1
                            viewMode = if (viewMode == PdfViewMode.VERTICAL) PdfViewMode.HORIZONTAL else PdfViewMode.VERTICAL
                            scope.launch {
                                if (viewMode == PdfViewMode.HORIZONTAL) pagerState.scrollToPage(idx)
                                else listState.scrollToItem(idx)
                            }
                        },
                    )
                    ToolTile(
                        modifier = Modifier.weight(1f),
                        icon = Icons.Outlined.FitScreen,
                        label = if (fitPage) "Fit Page" else "Fit Width",
                        active = fitPage,
                        onClick = { fitPage = !fitPage },
                    )
                    ToolTile(
                        modifier = Modifier.weight(1f),
                        icon = Icons.AutoMirrored.Outlined.RotateRight,
                        label = "Rotate ${rotation}°",
                        active = rotation != 0,
                        onClick = { rotation = (rotation + 90) % 360 },
                    )
                }

                // Theme Picker Pills
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    ReadingTheme.entries.forEach { mode ->
                        Surface(
                            onClick = { readingTheme = mode },
                            shape = RoundedCornerShape(14.dp),
                            color = Color(mode.swatch),
                            border = BorderStroke(
                                if (readingTheme == mode) 2.dp else 1.dp,
                                if (readingTheme == mode) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                            ),
                            modifier = Modifier.weight(1f).height(46.dp),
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
                    TextButton(
                        onClick = {
                            val filtered = annotations.filterNot { it.page == currentPage }
                            annotations = filtered
                            saveAnnotations(progressPrefs, progressKey, filtered)
                            toastMsg = "Cleared page $currentPage annotations"
                            toolsSheetOpen = false
                        },
                        modifier = Modifier.align(Alignment.End),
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
    if (drawerOpen && renderer != null) {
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
                            items(pageCount) { idx ->
                                val pNum = idx + 1
                                PdfThumbCard(
                                    renderer = renderer!!,
                                    pageIndex = idx,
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
                                items(bookmarks) { p ->
                                    Surface(
                                        onClick = {
                                            jumpToPage(p)
                                            drawerOpen = false
                                        },
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                    ) {
                                        Row(
                                            Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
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
                                            ) { Icon(Icons.Outlined.Delete, "Remove") }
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
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        modifier = Modifier.fillMaxWidth().clickable {
                                            jumpToPage(n.page)
                                            drawerOpen = false
                                        },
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
                                                    modifier = Modifier.size(28.dp),
                                                ) { Icon(Icons.Outlined.Delete, "Delete", modifier = Modifier.size(16.dp)) }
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
                                "Use Pages thumbnails or the page slider to jump directly. Embedded PDF outlines are available on the Web Reader.",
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
        AlertDialog(
            onDismissRequest = { goToPageDialogOpen = false },
            title = { Text("Jump to Page (1 – $pageCount)") },
            text = {
                OutlinedTextField(
                    value = goToPageInput,
                    onValueChange = { goToPageInput = it.filter { ch -> ch.isDigit() } },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        goToPageInput.toIntOrNull()?.let { jumpToPage(it) }
                        goToPageDialogOpen = false
                    },
                ) { Text("Go") }
            },
            dismissButton = {
                TextButton(onClick = { goToPageDialogOpen = false }) { Text("Cancel") }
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
                            modifier = Modifier.size(30.dp),
                        ) {
                            Icon(Icons.Outlined.ChevronLeft, "Previous page")
                        }
                        IconButton(
                            enabled = textSheetPage < pageCount,
                            onClick = { textSheetPage = (textSheetPage + 1).coerceAtMost(pageCount) },
                            modifier = Modifier.size(30.dp),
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
                        OutlinedButton(
                            onClick = {
                                val send = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, extractedPageText)
                                }
                                context.startActivity(Intent.createChooser(send, "Share text"))
                            },
                        ) { Text("Share", fontSize = 12.sp) }
                        Button(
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
                TextButton(onClick = { textSheetOpen = false }) { Text("Close") }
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
                Button(
                    onClick = {
                        val text = noteDraft.trim()
                        if (text.isNotEmpty()) {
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
                TextButton(onClick = { noteDialogOpen = false }) { Text("Cancel") }
            },
        )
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
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .clip(RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 6.dp),
    ) {
        Icon(icon, label, tint = tint, modifier = Modifier.size(20.dp))
        Spacer(Modifier.height(2.dp))
        Text(label, fontSize = 10.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Medium, color = tint, maxLines = 1)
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
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = if (active) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f) else MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, if (active) MaterialTheme.colorScheme.primary else Color.Transparent),
        modifier = modifier.height(74.dp),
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

@Composable
private fun PdfThumbCard(
    renderer: PdfRenderer,
    pageIndex: Int,
    renderMutex: Mutex,
    isClosed: AtomicBoolean,
    active: Boolean,
    bookmarked: Boolean,
    onClick: () -> Unit,
) {
    var bmp by remember(renderer, pageIndex) { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(renderer, pageIndex) {
        bmp = withContext(Dispatchers.IO) {
            renderMutex.withLock {
                if (isClosed.get()) return@withLock null
                try {
                    val page = renderer.openPage(pageIndex)
                    try {
                        val b = Bitmap.createBitmap(160, (160f * page.height / max(1, page.width)).toInt().coerceIn(100, 260), Bitmap.Config.ARGB_8888)
                        b.eraseColor(AndroidColor.WHITE)
                        page.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        b
                    } finally {
                        page.close()
                    }
                } catch (_: Exception) {
                    null
                }
            }
        }
    }

    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(if (active) 2.dp else 1.dp, if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(4.dp)) {
            val image = bmp
            if (image != null) {
                Image(bitmap = image.asImageBitmap(), contentDescription = null, modifier = Modifier.fillMaxWidth().height(92.dp), contentScale = ContentScale.Fit)
            } else {
                Box(Modifier.fillMaxWidth().height(92.dp), contentAlignment = Alignment.Center) {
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

private fun extractPositionedTextLines(file: File, pageNumber: Int): List<PdfTextLine> {
    val lines = mutableListOf<PdfTextLine>()
    val doc = PDDocument.load(file)
    try {
        if (pageNumber < 1 || pageNumber > doc.numberOfPages) return emptyList()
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
    } finally {
        doc.close()
    }
    return lines
}

@Composable
private fun PdfPageItem(
    renderer: PdfRenderer,
    pageIndex: Int,
    renderMutex: Mutex,
    isClosed: AtomicBoolean,
    rotation: Int,
    colorFilter: ColorFilter?,
    fitPage: Boolean,
    annotTool: PdfAnnotTool,
    annotColorHex: Long,
    annotations: List<PdfStrokeAnnotation>,
    pdfFile: File?,
    textMutex: Mutex,
    textLineCache: MutableMap<Int, List<PdfTextLine>>,
    onAddAnnotation: (PdfStrokeAnnotation) -> Unit,
) {
    var bitmap by remember(renderer, pageIndex) { mutableStateOf<Bitmap?>(null) }
    var textLines by remember(pdfFile, pageIndex) { mutableStateOf(textLineCache[pageIndex + 1] ?: emptyList()) }
    var draftStart by remember { mutableStateOf<Offset?>(null) }
    var draftEnd by remember { mutableStateOf<Offset?>(null) }
    val latestOnAddAnnotation by rememberUpdatedState(onAddAnnotation)

    LaunchedEffect(pdfFile, pageIndex) {
        val file = pdfFile ?: return@LaunchedEffect
        val pageNum = pageIndex + 1
        textLineCache[pageNum]?.let {
            textLines = it
            return@LaunchedEffect
        }
        val extracted = withContext(Dispatchers.IO) {
            textMutex.withLock {
                textLineCache[pageNum]?.let { return@withLock it }
                try {
                    extractPositionedTextLines(file, pageNum).also {
                        textLineCache[pageNum] = it
                    }
                } catch (_: Throwable) {
                    emptyList()
                }
            }
        }
        textLines = extracted
    }

    LaunchedEffect(renderer, pageIndex, rotation) {
        val rendered = withContext(Dispatchers.IO) {
            renderMutex.withLock {
                if (isClosed.get()) return@withLock null
                try {
                    val page = renderer.openPage(pageIndex)
                    try {
                        val maxDim = 2048f
                        val desiredScale = 2.0f
                        val fitScale = minOf(
                            desiredScale,
                            maxDim / page.width.coerceAtLeast(1),
                            maxDim / page.height.coerceAtLeast(1),
                        ).coerceAtLeast(0.5f)
                        val w = (page.width * fitScale).toInt().coerceAtLeast(256)
                        val h = (page.height * fitScale).toInt().coerceAtLeast(256)
                        val bmp = try {
                            Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                        } catch (_: OutOfMemoryError) {
                            Bitmap.createBitmap((w / 2).coerceAtLeast(128), (h / 2).coerceAtLeast(128), Bitmap.Config.ARGB_8888)
                        }
                        bmp.eraseColor(AndroidColor.WHITE)
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        val deg = ((rotation % 360) + 360) % 360
                        if (deg != 0) {
                            val mat = Matrix().apply { postRotate(deg.toFloat()) }
                            val rot = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, mat, true)
                            if (rot != bmp) bmp.recycle()
                            rot
                        } else {
                            bmp
                        }
                    } finally {
                        page.close()
                    }
                } catch (_: OutOfMemoryError) {
                    null
                } catch (_: Exception) {
                    null
                }
            }
        }
        bitmap = rendered
    }

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Color.White,
        shadowElevation = 2.dp,
        border = BorderStroke(1.dp, Color(0x22000000)),
        modifier = if (fitPage) Modifier.wrapContentSize() else Modifier.fillMaxWidth(),
    ) {
        val bmp = bitmap
        if (bmp != null) {
            val ratio = (bmp.width.toFloat() / bmp.height.coerceAtLeast(1).toFloat()).coerceAtLeast(0.1f)
            Box(
                modifier = (if (fitPage) Modifier.fillMaxHeight() else Modifier.fillMaxWidth())
                    .aspectRatio(ratio)
            ) {
                Image(
                    bitmap = bmp.asImageBitmap(),
                    contentDescription = "PDF Page ${pageIndex + 1}",
                    contentScale = ContentScale.FillBounds,
                    colorFilter = colorFilter,
                    modifier = Modifier.fillMaxSize(),
                )

                // Native direct on-page text selection (long-press any word on the PDF to copy/share directly)
                if (annotTool == PdfAnnotTool.NONE && ((rotation % 360) + 360) % 360 == 0 && textLines.isNotEmpty()) {
                    val density = LocalDensity.current
                    SelectionContainer(modifier = Modifier.matchParentSize()) {
                        BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                            val pageW = maxWidth
                            val pageH = maxHeight
                            textLines.forEach { line ->
                                val fontSp = with(density) { (pageH * line.hNorm * 0.85f).toSp() }
                                Text(
                                    text = line.text,
                                    color = Color.Transparent,
                                    fontSize = fontSp,
                                    lineHeight = fontSp,
                                    maxLines = 1,
                                    softWrap = false,
                                    modifier = Modifier
                                        .offset(x = pageW * line.xNorm, y = pageH * line.yNorm)
                                        .width(pageW * line.wNorm)
                                        .height(pageH * line.hNorm),
                                )
                            }
                        }
                    }
                }

                Canvas(
                    modifier = Modifier
                        .matchParentSize()
                        .then(
                            if (annotTool != PdfAnnotTool.NONE) {
                                Modifier.pointerInput(annotTool, annotColorHex, pageIndex) {
                                    detectDragGestures(
                                        onDragStart = { offset ->
                                            draftStart = Offset(offset.x / size.width, offset.y / size.height)
                                            draftEnd = draftStart
                                        },
                                        onDrag = { change, _ ->
                                            change.consume()
                                            draftEnd = Offset(
                                                (change.position.x / size.width).coerceIn(0f, 1f),
                                                (change.position.y / size.height).coerceIn(0f, 1f),
                                            )
                                        },
                                        onDragEnd = {
                                            val s = draftStart
                                            val e = draftEnd
                                            draftStart = null
                                            draftEnd = null
                                            if (s != null && e != null && hypot(e.x - s.x, e.y - s.y) > 0.02f) {
                                                latestOnAddAnnotation(
                                                    PdfStrokeAnnotation(
                                                        id = "${System.nanoTime()}",
                                                        page = pageIndex + 1,
                                                        tool = annotTool,
                                                        colorHex = annotColorHex,
                                                        x1 = s.x,
                                                        y1 = s.y,
                                                        x2 = e.x,
                                                        y2 = e.y,
                                                    ),
                                                )
                                            }
                                        },
                                        onDragCancel = {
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
                    annotations.forEach { a ->
                        if (a.tool == PdfAnnotTool.HIGHLIGHT) {
                            val left = min(a.x1, a.x2) * size.width
                            val top = min(a.y1, a.y2) * size.height
                            val w = max(12f, abs(a.x2 - a.x1) * size.width)
                            val h = max(18f, abs(a.y2 - a.y1) * size.height)
                            drawRect(Color(a.colorHex).copy(alpha = 0.45f), Offset(left, top), Size(w, h))
                        } else {
                            val y = if (a.tool == PdfAnnotTool.UNDERLINE) max(a.y1, a.y2) * size.height else ((a.y1 + a.y2) / 2f) * size.height
                            drawLine(
                                color = if (a.tool == PdfAnnotTool.UNDERLINE) Color(0xFF2563EB) else Color(0xFFE11D48),
                                start = Offset(a.x1 * size.width, y),
                                end = Offset(a.x2 * size.width, y),
                                strokeWidth = 5f,
                                cap = StrokeCap.Round,
                            )
                        }
                    }
                    val ds = draftStart
                    val de = draftEnd
                    if (ds != null && de != null && annotTool == PdfAnnotTool.HIGHLIGHT) {
                        val left = min(ds.x, de.x) * size.width
                        val top = min(ds.y, de.y) * size.height
                        val w = max(12f, abs(de.x - ds.x) * size.width)
                        val h = max(18f, abs(de.y - ds.y) * size.height)
                        drawRect(Color(annotColorHex).copy(alpha = 0.45f), Offset(left, top), Size(w, h))
                    }
                }
            }
        } else {
            Box(
                modifier = Modifier.fillMaxWidth().height(360.dp),
                contentAlignment = Alignment.Center,
            ) {
                CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
            }
        }
    }
}
