package bd.edu.btec.notebook.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

data class PdfViewerTarget(
    val title: String,
    val originalUrl: String,
    val directPdfUrl: String? = null,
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
    if (target.originalUrl.lowercase().endsWith(".pdf")) return target.originalUrl
    val id = extractDriveFileId(target.originalUrl) ?: return null
    return "https://drive.google.com/uc?export=download&id=$id"
}

private suspend fun downloadPdfToCache(context: Context, url: String): File = withContext(Dispatchers.IO) {
    val dir = File(context.cacheDir, "pdf_preview")
    if (!dir.exists()) dir.mkdirs()
    val safeName = url.hashCode().toString().replace("-", "n") + ".pdf"
    val file = File(dir, safeName)
    if (file.exists() && file.length() > 1000L && isPdfFile(file)) {
        return@withContext file
    }

    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15000
        readTimeout = 30000
        instanceFollowRedirects = true
        setRequestProperty("User-Agent", "BTEC-NOTEBOOK-Android")
    }
    try {
        if (conn.responseCode !in 200..299) {
            throw IllegalStateException("Could not load PDF (HTTP ${conn.responseCode}).")
        }
        val temp = File(dir, "$safeName.part")
        conn.inputStream.use { input ->
            FileOutputStream(temp).use { output ->
                input.copyTo(output, bufferSize = 16 * 1024)
            }
        }
        if (!isPdfFile(temp)) {
            temp.delete()
            throw IllegalStateException("This file requires Google Drive to open (private, non-PDF, or large file).")
        }
        if (file.exists()) file.delete()
        temp.renameTo(file)
        file
    } finally {
        conn.disconnect()
    }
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

@Composable
fun PdfViewerScreen(
    target: PdfViewerTarget,
    onBack: () -> Unit,
    onOpenExternal: (String) -> Unit,
) {
    val context = LocalContext.current
    val progressPrefs = remember { context.getSharedPreferences("btec_pdf_progress", Context.MODE_PRIVATE) }
    val progressKey = remember(target.originalUrl) { target.originalUrl.hashCode().toString() }

    var loading by remember(target) { mutableStateOf(true) }
    var errorMsg by remember(target) { mutableStateOf<String?>(null) }
    var pageCount by remember(target) { mutableIntStateOf(0) }
    var renderer by remember(target) { mutableStateOf<PdfRenderer?>(null) }
    var pfd by remember(target) { mutableStateOf<ParcelFileDescriptor?>(null) }
    var zoom by remember(target) { mutableFloatStateOf(1f) }
    var resumedBanner by remember(target) { mutableStateOf<String?>(null) }
    val renderMutex = remember(target) { Mutex() }
    val listState = rememberLazyListState()

    val currentPage by remember {
        derivedStateOf {
            if (pageCount == 0) 0 else (listState.firstVisibleItemIndex + 1).coerceIn(1, pageCount)
        }
    }

    fun saveProgress(index: Int, offset: Int) {
        if (pageCount <= 0) return
        progressPrefs.edit()
            .putInt("${progressKey}_page", index)
            .putInt("${progressKey}_offset", offset)
            .apply()
    }

    LaunchedEffect(target) {
        loading = true
        errorMsg = null
        val directUrl = resolveDirectPdfUrl(target)
        if (directUrl == null) {
            errorMsg = "In-app preview is available for PDF links. Tap below to open externally."
            loading = false
            return@LaunchedEffect
        }
        try {
            val file = downloadPdfToCache(context, directUrl)
            val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
            val pdfRenderer = PdfRenderer(descriptor)
            pfd = descriptor
            renderer = pdfRenderer
            pageCount = pdfRenderer.pageCount

            // Restore last read position automatically
            val savedPage = progressPrefs.getInt("${progressKey}_page", 0)
            val savedOffset = progressPrefs.getInt("${progressKey}_offset", 0)
            if (savedPage in 0 until pdfRenderer.pageCount && (savedPage > 0 || savedOffset > 0)) {
                listState.scrollToItem(savedPage, savedOffset)
                resumedBanner = "Resumed from page ${savedPage + 1}"
            }
        } catch (e: Exception) {
            errorMsg = e.message ?: "Unable to open this PDF inside the app."
        } finally {
            loading = false
        }
    }

    // Auto-hide resume pill
    LaunchedEffect(resumedBanner) {
        if (resumedBanner != null) {
            delay(2500)
            resumedBanner = null
        }
    }

    // Continuously save reading position as user scrolls
    LaunchedEffect(listState, pageCount, progressKey) {
        if (pageCount <= 0) return@LaunchedEffect
        snapshotFlow { listState.firstVisibleItemIndex to listState.firstVisibleItemScrollOffset }
            .distinctUntilChanged()
            .collect { (idx, off) ->
                saveProgress(idx, off)
            }
    }

    DisposableEffect(target) {
        onDispose {
            saveProgress(listState.firstVisibleItemIndex, listState.firstVisibleItemScrollOffset)
            try { renderer?.close() } catch (_: Exception) {}
            try { pfd?.close() } catch (_: Exception) {}
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        // Clean PDF Toolbar
        Surface(
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 0.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Surface(
                        onClick = {
                            saveProgress(listState.firstVisibleItemIndex, listState.firstVisibleItemScrollOffset)
                            onBack()
                        },
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.size(36.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Back", modifier = Modifier.size(18.dp))
                        }
                    }

                    Column(Modifier.weight(1f)) {
                        Text(
                            text = target.title,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = when {
                                loading -> "Loading PDF..."
                                pageCount > 0 -> "Page $currentPage / $pageCount • ${(zoom * 100).toInt()}%"
                                else -> "PDF Reader"
                            },
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    if (pageCount > 0) {
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(
                                    onClick = { zoom = (zoom - 0.25f).coerceAtLeast(1f) },
                                    modifier = Modifier.size(30.dp),
                                ) {
                                    Icon(Icons.Outlined.ZoomOut, contentDescription = "Zoom out", modifier = Modifier.size(16.dp))
                                }
                                if (zoom > 1.01f) {
                                    TextButton(
                                        onClick = { zoom = 1f },
                                        contentPadding = PaddingValues(horizontal = 4.dp),
                                        modifier = Modifier.height(30.dp),
                                    ) {
                                        Text("${(zoom * 100).toInt()}%", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                                    }
                                }
                                IconButton(
                                    onClick = { zoom = (zoom + 0.25f).coerceAtMost(4f) },
                                    modifier = Modifier.size(30.dp),
                                ) {
                                    Icon(Icons.Outlined.ZoomIn, contentDescription = "Zoom in", modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                    }

                    Surface(
                        onClick = { onOpenExternal(target.originalUrl) },
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f),
                        modifier = Modifier.size(36.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.AutoMirrored.Outlined.OpenInNew,
                                contentDescription = "Open externally",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f))
            }
        }

        Box(Modifier.fillMaxSize()) {
            when {
                loading -> {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                            Text("Opening PDF...", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }

                errorMsg != null -> {
                    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(Icons.Outlined.PictureAsPdf, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(40.dp))
                                Text("Open in Google Drive", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                Text(errorMsg!!, fontSize = 12.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Button(
                                    onClick = { onOpenExternal(target.originalUrl) },
                                    shape = RoundedCornerShape(12.dp),
                                ) {
                                    Icon(Icons.AutoMirrored.Outlined.OpenInNew, contentDescription = null, modifier = Modifier.size(17.dp))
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
                        val hScroll = rememberScrollState()
                        BoxWithConstraints(
                            modifier = Modifier
                                .fillMaxSize()
                                // Double-tap toggles 1x <-> 2x zoom cleanly
                                .pointerInput(target) {
                                    detectTapGestures(
                                        onDoubleTap = {
                                            zoom = if (zoom > 1.2f) 1f else 2f
                                        },
                                    )
                                }
                                // Two-finger pinch-to-zoom without hijacking 1-finger LazyColumn scroll!
                                .pointerInput(target) {
                                    awaitEachGesture {
                                        do {
                                            val event = awaitPointerEvent()
                                            val pressedCount = event.changes.count { it.pressed }
                                            if (pressedCount >= 2) {
                                                val zoomFactor = event.calculateZoom()
                                                if (zoomFactor != 1f) {
                                                    zoom = (zoom * zoomFactor).coerceIn(1f, 4f)
                                                    event.changes.forEach { it.consume() }
                                                }
                                            }
                                        } while (event.changes.any { it.pressed })
                                    }
                                },
                        ) {
                            val pageWidthDp = maxWidth * zoom
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .then(if (zoom > 1.01f) Modifier.horizontalScroll(hScroll) else Modifier),
                            ) {
                                LazyColumn(
                                    state = listState,
                                    modifier = Modifier
                                        .width(pageWidthDp)
                                        .fillMaxHeight(),
                                    contentPadding = PaddingValues(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp),
                                ) {
                                    items(pageCount, key = { it }) { pageIndex ->
                                        PdfPageItem(
                                            renderer = activeRenderer,
                                            pageIndex = pageIndex,
                                            renderMutex = renderMutex,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Subtle "Resumed from page X" toast pill
            resumedBanner?.let { msg ->
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(bottom = 20.dp),
                ) {
                    Text(
                        text = msg,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun PdfPageItem(
    renderer: PdfRenderer,
    pageIndex: Int,
    renderMutex: Mutex,
) {
    var bitmap by remember(renderer, pageIndex) { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(renderer, pageIndex) {
        val rendered = withContext(Dispatchers.IO) {
            renderMutex.withLock {
                try {
                    val page = renderer.openPage(pageIndex)
                    try {
                        val scale = 2.5f
                        val w = (page.width * scale).toInt().coerceIn(500, 2200)
                        val h = (page.height * scale).toInt().coerceIn(500, 3100)
                        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(AndroidColor.WHITE)
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        bmp
                    } finally {
                        page.close()
                    }
                } catch (_: Exception) {
                    null
                }
            }
        }
        bitmap = rendered
    }

    DisposableEffect(bitmap) {
        val bmp = bitmap
        onDispose {
            bmp?.recycle()
        }
    }

    Surface(
        shape = RoundedCornerShape(8.dp),
        color = Color.White,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        val bmp = bitmap
        if (bmp != null) {
            Image(
                bitmap = bmp.asImageBitmap(),
                contentDescription = "PDF Page ${pageIndex + 1}",
                contentScale = ContentScale.FillWidth,
                modifier = Modifier.fillMaxWidth(),
            )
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
