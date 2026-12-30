package bd.edu.btec.notebook.ui

import android.content.ActivityNotFoundException
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.MenuBook
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import bd.edu.btec.notebook.data.*
import bd.edu.btec.notebook.ui.theme.BtecColors

/** Strips hyphens & spaces so "wpe 2103" or "wpe2103" matches "WPE-2103". */
private fun normalizeSearchToken(raw: String): String =
    buildString(raw.length) {
        for (ch in raw) {
            if (ch != '-' && ch != ' ' && ch != '_') append(ch.lowercaseChar())
        }
    }

/** Guards external URL / dialer callbacks against ActivityNotFoundException or malformed input. */
private inline fun safeInvokeAction(action: () -> Unit) {
    try {
        action()
    } catch (_: ActivityNotFoundException) {
    } catch (_: Exception) {
    }
}

/**
 * Lightweight GPU-only alpha pulse skeleton shown ONLY while loading == true.
 * Uses graphicsLayer alpha so it never triggers layout or allocation per frame.
 */
@Composable
private fun BtecLoadingSkeletonList(count: Int = 4, modifier: Modifier = Modifier) {
    val transition = rememberInfiniteTransition(label = "btecSkeleton")
    val pulseAlpha by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 0.9f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850, easing = BtecMotion.Emphasized),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "skeletonAlpha",
    )
    Column(
        modifier = modifier
            .fillMaxWidth()
            .graphicsLayer { alpha = pulseAlpha },
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        repeat(count) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f)),
                    )
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.72f)
                                .height(13.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.65f)),
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.45f)
                                .height(10.dp)
                                .clip(RoundedCornerShape(5.dp))
                                .background(MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.45f)),
                        )
                    }
                }
            }
        }
    }
}

/** Sleek capsule pill-group with a GPU-composited sliding blue indicator. */
@Composable
private fun <T> SegmentedSelector(
    options: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    val count = options.size.coerceAtLeast(1)
    val selectedIdx = options.indexOfFirst { it.first == selected }.coerceAtLeast(0)
    val density = LocalDensity.current

    Surface(
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .padding(3.dp),
        ) {
            val gap = 2.dp
            val totalGap = gap * (count - 1)
            val segWidth = ((maxWidth - totalGap) / count).coerceAtLeast(0.dp)
            val targetOffset = (segWidth + gap) * selectedIdx
            val animatedOffset by animateDpAsState(
                targetValue = targetOffset,
                animationSpec = BtecMotion.medium(),
                label = "pillSlide",
            )
            val offsetPx = with(density) { animatedOffset.toPx() }

            // Sliding blue active capsule (GPU translationX, zero re-layout)
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.primary,
                shadowElevation = 1.dp,
                modifier = Modifier
                    .width(segWidth)
                    .height(34.dp)
                    .graphicsLayer { translationX = offsetPx },
            ) {}

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(gap),
            ) {
                options.forEach { (value, label) ->
                    val active = value == selected
                    val interaction = rememberBtecInteraction()
                    val segFg by animateColorAsState(
                        targetValue = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                        animationSpec = BtecMotion.fast(),
                        label = "segFg",
                    )
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(34.dp)
                            .clip(CircleShape)
                            .pressScale(interaction, pressedScale = 0.96f)
                            .clickable(
                                interactionSource = interaction,
                                indication = null,
                                role = Role.Tab,
                                onClick = { onSelect(value) },
                            )
                            .padding(horizontal = 4.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = label,
                            color = segFg,
                            fontSize = 12.sp,
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun EmptyStateCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    modifier: Modifier = Modifier,
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(30.dp),
            )
            Text(
                title,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                textAlign = TextAlign.Center,
            )
            Text(
                subtitle,
                fontSize = 12.5.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
fun HomeScreen(
    departments: List<Department>,
    subjects: List<Subject>,
    resources: List<ResourceItem>,
    recentlyViewed: List<RecentlyViewedItem>,
    searchQuery: String,
    loading: Boolean,
    darkMode: Boolean,
    onOpenUrl: (String) -> Unit,
    onOpenRecent: (RecentlyViewedItem) -> Unit,
    onClearRecent: () -> Unit,
    onReportResource: (ResourceItem) -> Unit = {},
    onReportRecent: (RecentlyViewedItem) -> Unit = {},
    onNavigateDept: (String) -> Unit,
    onOpenSubject: (Subject) -> Unit,
    onNavigateTab: (AppTab) -> Unit,
    onQuickAdd: () -> Unit,
) {
    val q = searchQuery.trim().lowercase()
    val qNorm = remember(q) { normalizeSearchToken(q) }
    val resByCode = remember(resources) { resources.groupBy { it.subjectCode } }
    val uniqueRecent = remember(recentlyViewed) {
        recentlyViewed.filter { it.url.isNotBlank() }.distinctBy { it.url }
    }

    val matchedResources = remember(resources, q, qNorm) {
        if (q.isEmpty()) emptyList()
        else resources.filter { r ->
            "${r.title} ${r.subjectCode} ${r.department} ${r.category} ${r.description}".lowercase().contains(q) ||
                (qNorm.length >= 2 && normalizeSearchToken(r.subjectCode).contains(qNorm))
        }
    }

    val matchedSubjects = remember(subjects, q, qNorm) {
        if (q.isEmpty()) emptyList()
        else subjects.filter {
            it.code.lowercase().contains(q) ||
                it.name.lowercase().contains(q) ||
                it.department.lowercase().contains(q) ||
                (qNorm.length >= 2 && normalizeSearchToken(it.code).contains(qNorm))
        }.take(6)
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        if (q.isEmpty()) {
            // 1. Quick Access 2x3 Pastel Grid
            item(key = "home_quick_access") {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Quick Access", fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Notes",
                            subtitle = "Lecture notes & lab reports",
                            icon = Icons.Outlined.Description,
                            bg = if (darkMode) Color(0xFF0B162B) else BtecColors.CardLavender,
                            iconBg = BtecColors.IconPurple,
                            border = if (darkMode) Color(0xFF2563EB).copy(alpha = 0.4f) else BtecColors.BorderPastelBlue,
                            onClick = { onNavigateTab(AppTab.NOTES) },
                        )
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Syllabus",
                            subtitle = "Level 1–4, Term I–II",
                            icon = Icons.AutoMirrored.Outlined.MenuBook,
                            bg = if (darkMode) Color(0xFF0D1626) else BtecColors.CardSky,
                            iconBg = BtecColors.IconBlue,
                            border = if (darkMode) Color(0xFF2563EB).copy(alpha = 0.4f) else BtecColors.BorderPastelBlue,
                            onClick = { onNavigateTab(AppTab.SYLLABUS) },
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Pinned",
                            subtitle = "Saved & bookmarked files",
                            icon = Icons.Outlined.BookmarkBorder,
                            bg = if (darkMode) Color(0xFF1C1709) else BtecColors.CardCream,
                            iconBg = BtecColors.IconAmber,
                            border = if (darkMode) Color(0xFF4A3410) else BtecColors.BorderPastelYellow,
                            onClick = { onNavigateTab(AppTab.SAVED) },
                        )
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Questionbank",
                            subtitle = "Past exams & solutions",
                            icon = Icons.Outlined.Quiz,
                            bg = if (darkMode) Color(0xFF0B1E14) else Color(0xFFE7F8EE),
                            iconBg = Color(0xFF15803D),
                            border = if (darkMode) Color(0xFF1B4A31) else Color(0xFFBBF7D0),
                            onClick = { onNavigateTab(AppTab.QUESTIONBANK) },
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Submit PDF",
                            subtitle = "Share notes & reports",
                            icon = Icons.Outlined.UploadFile,
                            bg = if (darkMode) Color(0xFF0B162B) else Color(0xFFEFF6FF),
                            iconBg = Color(0xFF2563EB),
                            border = if (darkMode) Color(0xFF2563EB).copy(alpha = 0.4f) else BtecColors.BorderPastelBlue,
                            onClick = onQuickAdd,
                        )
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Blood",
                            subtitle = "Donor directory & contacts",
                            icon = Icons.Outlined.Bloodtype,
                            bg = if (darkMode) Color(0xFF1F0F14) else BtecColors.CardRose,
                            iconBg = BtecColors.IconCoral,
                            border = if (darkMode) Color(0xFF4C1D2A) else BtecColors.BorderPastelCoral,
                            onClick = { onNavigateTab(AppTab.BLOOD) },
                        )
                    }
                }
            }

            // 2. Recently Viewed Files
            item(key = "home_recent_header") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Recently Viewed", fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        AnimatedVisibility(
                            visible = uniqueRecent.isNotEmpty(),
                            enter = BtecMotion.popEnter,
                            exit = BtecMotion.popExit,
                        ) {
                            val clearInteraction = rememberBtecInteraction()
                            TextButton(
                                onClick = onClearRecent,
                                interactionSource = clearInteraction,
                                contentPadding = PaddingValues(horizontal = 10.dp),
                                modifier = Modifier.pressScale(clearInteraction, pressedScale = 0.95f),
                            ) {
                                Text("Clear", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        val viewAllInteraction = rememberBtecInteraction()
                        TextButton(
                            onClick = { onNavigateTab(AppTab.NOTES) },
                            interactionSource = viewAllInteraction,
                            contentPadding = PaddingValues(horizontal = 10.dp),
                            modifier = Modifier.pressScale(viewAllInteraction, pressedScale = 0.95f),
                        ) {
                            Text("View All", fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }

            if (uniqueRecent.isEmpty()) {
                item(key = "home_recent_empty") {
                    if (loading && subjects.isEmpty()) {
                        BtecLoadingSkeletonList(count = 2)
                    } else {
                        EmptyStateCard(
                            icon = Icons.Outlined.History,
                            title = "No recently viewed files yet",
                            subtitle = "Open any note or syllabus PDF and it will show up here for quick access.",
                        )
                    }
                }
            } else {
                itemsIndexed(
                    items = uniqueRecent,
                    key = { idx, item -> "recent_${item.url.ifBlank { idx.toString() }}" },
                ) { _, item ->
                    val cardInteraction = rememberBtecInteraction()
                    val reportInteraction = rememberBtecInteraction()
                    Surface(
                        onClick = {
                            if (item.url.isNotBlank()) {
                                safeInvokeAction { onOpenRecent(item) }
                            }
                        },
                        shape = RoundedCornerShape(16.dp),
                        color = if (darkMode) Color(0xFF111111) else Color.White,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        interactionSource = cardInteraction,
                        modifier = Modifier
                            .fillMaxWidth()
                            .pressScale(cardInteraction),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(start = 12.dp, top = 10.dp, bottom = 10.dp, end = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(if (darkMode) BtecColors.BrandPurple.copy(alpha = 0.22f) else BtecColors.CardLavender),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = item.subjectCode.ifBlank { "PDF" }.take(6),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (darkMode) Color(0xFF60A5FA) else BtecColors.BrandPurple,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            val ctx = androidx.compose.ui.platform.LocalContext.current
                            val pageCacheVersion = DrivePdfPageCounts.version
                            val recentPages = remember(item.url, pageCacheVersion) { DrivePdfPageCounts.resolve(ctx, item.url) }
                            LaunchedEffect(item.url, recentPages) {
                                if (recentPages == null && item.url.isNotBlank()) {
                                    DrivePdfPageCounts.fetchIfMissing(ctx, item.url)
                                }
                            }
                            Column(Modifier.weight(1f)) {
                                val recentPagesText = if (recentPages != null && recentPages > 0) " • ${DrivePdfPageCounts.formatLabel(recentPages)}" else ""
                                Text(
                                    text = item.title,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = "${formatCategoryLabel(item.category.ifBlank { "Academic Note" })}$recentPagesText",
                                    fontSize = 11.5.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Surface(
                                shape = CircleShape,
                                color = if (darkMode) Color(0xFF2563EB).copy(alpha = 0.25f) else Color(0xFFDBEAFE),
                            ) {
                                Text(
                                    text = DrivePdfPageCounts.formatCompactBadge(recentPages, item.platform),
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (darkMode) Color(0xFF93C5FD) else Color(0xFF1D4ED8),
                                    maxLines = 1,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                )
                            }
                            IconButton(
                                onClick = { onReportRecent(item) },
                                interactionSource = reportInteraction,
                                modifier = Modifier.pressScale(reportInteraction, pressedScale = 0.9f),
                            ) {
                                Icon(
                                    Icons.Outlined.Flag,
                                    contentDescription = "Report PDF",
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(17.dp),
                                )
                            }
                        }
                    }
                }
            }
        } else {
            // Search Results Mode
            if (matchedSubjects.isNotEmpty()) {
                item(key = "home_search_subjects_header") {
                    Text("Subjects", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
                itemsIndexed(
                    items = matchedSubjects,
                    key = { idx, subj -> "home_subj_${subj.id.ifBlank { "${subj.department}_${subj.code}_$idx" }}" },
                ) { _, subj ->
                    SubjectListRow(
                        subject = subj,
                        fileCount = resByCode[subj.code]?.size ?: 0,
                        darkMode = darkMode,
                        onClick = { onOpenSubject(subj) },
                    )
                }
            }

            item(key = "home_search_files_header") {
                Text("Files (${matchedResources.size})", fontSize = 17.sp, fontWeight = FontWeight.Bold)
            }

            if (loading && matchedResources.isEmpty()) {
                item(key = "home_search_loading") {
                    BtecLoadingSkeletonList(count = 4)
                }
            } else if (matchedResources.isEmpty()) {
                item(key = "home_search_empty") {
                    EmptyStateCard(
                        icon = Icons.Outlined.SearchOff,
                        title = "No matching notes",
                        subtitle = "Try another subject code or keyword.",
                    )
                }
            } else {
                itemsIndexed(
                    items = matchedResources,
                    key = { idx, item -> "home_res_${item.id.ifBlank { idx.toString() }}" },
                ) { idx, item ->
                    val (bg, fg, border) = BtecColors.notePastel(idx, darkMode)
                    PastelResourceCard(
                        title = item.title,
                        description = item.description,
                        subjectCode = item.subjectCode,
                        platform = item.platform,
                        uploadDate = item.uploadDate,
                        category = item.category,
                        url = item.url,
                        bgColor = bg,
                        fgColor = fg,
                        borderColor = border,
                        onClick = {
                            val cleanUrl = item.url.trim()
                            if (cleanUrl.isNotBlank()) safeInvokeAction { onOpenUrl(cleanUrl) }
                        },
                        onReport = { onReportResource(item) },
                    )
                }
            }
        }

        item(key = "home_add_card") { DashedAddFileCard(onClick = onQuickAdd) }
        item(key = "home_bottom_spacer") { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
private fun SubjectListRow(
    subject: Subject,
    fileCount: Int,
    darkMode: Boolean,
    onClick: () -> Unit,
) {
    val (bg, fg) = BtecColors.deptPastel(subject.department, darkMode)
    val border = BtecColors.deptBorder(subject.department, darkMode)
    val hasFiles = fileCount > 0
    val interaction = rememberBtecInteraction()

    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = if (hasFiles) bg else MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, if (hasFiles) border else MaterialTheme.colorScheme.outlineVariant),
        interactionSource = interaction,
        modifier = Modifier
            .fillMaxWidth()
            .pressScale(interaction),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 13.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(9.dp),
                color = if (hasFiles) fg.copy(alpha = 0.15f) else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.35f),
            ) {
                Text(
                    subject.code.ifBlank { subject.department },
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (hasFiles) fg else MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                )
            }

            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    subject.name,
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    "${subject.department} • L${subject.level}-T${subject.term}" +
                        if (hasFiles) " • $fileCount PDF${if (fileCount == 1) "" else "s"}" else " • No files yet",
                    fontSize = 11.sp,
                    color = if (hasFiles) fg else MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = if (hasFiles) FontWeight.Medium else FontWeight.Normal,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Icon(
                Icons.Outlined.ChevronRight,
                contentDescription = null,
                tint = if (hasFiles) fg else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(18.dp),
            )
        }
    }
}

@Composable
fun NotesScreen(
    subjects: List<Subject>,
    resources: List<ResourceItem>,
    searchQuery: String,
    loading: Boolean,
    darkMode: Boolean,
    selectedDept: String,
    selectedLevel: Int,
    selectedTerm: Int,
    onSelectDept: (String) -> Unit,
    onSelectLevel: (Int) -> Unit,
    onSelectTerm: (Int) -> Unit,
    onOpenSubject: (Subject) -> Unit,
) {
    val q = searchQuery.trim().lowercase()
    val qNorm = remember(q) { normalizeSearchToken(q) }
    val resByCode = remember(resources) { resources.groupBy { it.subjectCode } }

    // Sort subjects WITH files first so students immediately find active notes!
    val visibleSubjects = remember(subjects, selectedDept, selectedLevel, selectedTerm, q, qNorm, resByCode) {
        val list = if (q.isNotEmpty()) {
            subjects.filter {
                it.code.lowercase().contains(q) ||
                    it.name.lowercase().contains(q) ||
                    it.department.lowercase().contains(q) ||
                    (qNorm.length >= 2 && normalizeSearchToken(it.code).contains(qNorm))
            }
        } else {
            subjects.filter {
                it.department == selectedDept && it.level == selectedLevel && it.term == selectedTerm
            }
        }
        list.sortedWith(
            compareByDescending<Subject> { (resByCode[it.code]?.size ?: 0) > 0 }
                .thenBy { it.code }
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // Sleek Filter Pill Bar (Dept + Level + Term with smooth sliding pill indicator)
        item(key = "notes_filters") {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        SegmentedSelector(
                            options = DEPT_ORDER.map { it to it },
                            selected = selectedDept,
                            onSelect = onSelectDept,
                            modifier = Modifier.weight(1.45f),
                        )
                        SegmentedSelector(
                            options = listOf(1 to "Term I", 2 to "Term II"),
                            selected = selectedTerm,
                            onSelect = onSelectTerm,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    SegmentedSelector(
                        options = (1..4).map { it to "Level $it" },
                        selected = selectedLevel,
                        onSelect = onSelectLevel,
                    )
                }
            }
        }

        item(key = "notes_count_label") {
            Text(
                text = if (q.isNotEmpty()) {
                    "${visibleSubjects.size} matching subject${if (visibleSubjects.size == 1) "" else "s"} across all semesters"
                } else {
                    "$selectedDept Level $selectedLevel Term ${if (selectedTerm == 1) "I" else "II"} • ${visibleSubjects.size} subject${if (visibleSubjects.size == 1) "" else "s"}"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 2.dp),
            )
        }

        if (loading && subjects.isEmpty()) {
            item(key = "notes_loading") {
                BtecLoadingSkeletonList(count = 5)
            }
        } else if (visibleSubjects.isEmpty()) {
            item(key = "notes_empty") {
                EmptyStateCard(
                    icon = Icons.Outlined.FolderOff,
                    title = "No subjects found",
                    subtitle = "Try a different department, level, or search term.",
                )
            }
        } else {
            itemsIndexed(
                items = visibleSubjects,
                key = { idx, subj -> "note_subj_${subj.id.ifBlank { "${subj.department}_${subj.code}_$idx" }}" },
            ) { _, subj ->
                SubjectListRow(
                    subject = subj,
                    fileCount = resByCode[subj.code]?.size ?: 0,
                    darkMode = darkMode,
                    onClick = { onOpenSubject(subj) },
                )
            }
        }

        item(key = "notes_bottom_spacer") { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
fun SubjectDetailScreen(
    subject: Subject,
    resources: List<ResourceItem>,
    darkMode: Boolean,
    onBack: () -> Unit,
    onOpenUrl: (String) -> Unit,
    onAddFile: (String) -> Unit,
    onReportResource: (ResourceItem) -> Unit = {},
) {
    var activeCategory by remember(subject.id) { mutableStateOf("All") }
    var localSearch by remember(subject.id) { mutableStateOf("") }
    val q = localSearch.trim().lowercase()

    val subjResources = remember(resources, subject.code) {
        resources
            .filter { it.subjectCode == subject.code }
            .sortedByDescending { it.uploadDate }
    }

    val availableCategories = remember(subjResources) {
        val extra = subjResources.map { it.category }.filter { it.isNotBlank() && it !in RESOURCE_CATEGORIES }.distinct()
        RESOURCE_CATEGORIES + extra
    }

    LaunchedEffect(subjResources, activeCategory) {
        if (activeCategory != "All" && subjResources.none { it.category == activeCategory }) {
            activeCategory = "All"
        }
    }

    val filteredResources = remember(subjResources, activeCategory, q) {
        subjResources.filter { r ->
            val matchCat = activeCategory == "All" || r.category == activeCategory
            val matchQ = q.isEmpty() || "${r.title} ${r.category} ${r.description}".lowercase().contains(q)
            matchCat && matchQ
        }
    }

    val (heroBg, heroFg) = BtecColors.deptPastel(subject.department, darkMode)
    val heroBorder = BtecColors.deptBorder(subject.department, darkMode)
    val backInteraction = rememberBtecInteraction()
    val addInteraction = rememberBtecInteraction()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        // Slim Single Focused Top Bar (48dp touch targets!)
        Surface(color = MaterialTheme.colorScheme.surface) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Surface(
                        onClick = onBack,
                        shape = CircleShape,
                        color = Color.Transparent,
                        interactionSource = backInteraction,
                        modifier = Modifier
                            .size(48.dp)
                            .pressScale(backInteraction, pressedScale = 0.92f),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.size(36.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        Icons.AutoMirrored.Outlined.ArrowBack,
                                        contentDescription = "Back",
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                        }
                    }
                    Column(Modifier.weight(1f)) {
                        Text(
                            subject.code,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = heroFg,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            subject.name,
                            fontSize = 14.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Button(
                        onClick = { onAddFile(if (activeCategory == "All") "Class Notes" else activeCategory) },
                        shape = CircleShape,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        interactionSource = addInteraction,
                        modifier = Modifier
                            .padding(end = 4.dp)
                            .pressScale(addInteraction, pressedScale = 0.95f),
                    ) {
                        Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Add", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f))
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            item(key = "detail_hero") {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = heroBg,
                    border = BorderStroke(1.dp, heroBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(Modifier.weight(1f).padding(end = 8.dp)) {
                            Text(
                                "${subject.department} • Level ${subject.level} Term ${if (subject.term == 1) "I" else "II"}",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = heroFg,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                "Tap any PDF to read right inside the app",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Surface(shape = CircleShape, color = heroFg.copy(alpha = 0.16f)) {
                            Text(
                                "${subjResources.size} file${if (subjResources.size == 1) "" else "s"}",
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = heroFg,
                                maxLines = 1,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
            }

            if (subjResources.size > 4) {
                item(key = "detail_local_search") {
                    OutlinedTextField(
                        value = localSearch,
                        onValueChange = { localSearch = it },
                        placeholder = {
                            Text(
                                "Filter files in ${subject.code}...",
                                fontSize = 13.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                        trailingIcon = {
                            if (localSearch.isNotEmpty()) {
                                IconButton(onClick = { localSearch = "" }) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear filter", modifier = Modifier.size(17.dp))
                                }
                            }
                        },
                        singleLine = true,
                        shape = CircleShape,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = MaterialTheme.colorScheme.surfaceVariant,
                            unfocusedContainerColor = MaterialTheme.colorScheme.surfaceVariant,
                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                            unfocusedBorderColor = MaterialTheme.colorScheme.outlineVariant,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            if (subjResources.isNotEmpty()) {
                item(key = "detail_category_pills") {
                    AnimatedVisibility(
                        visible = subjResources.isNotEmpty(),
                        enter = BtecMotion.popEnter,
                        exit = BtecMotion.popExit,
                    ) {
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            (listOf("All") + availableCategories).forEach { cat ->
                                val count = if (cat == "All") subjResources.size else subjResources.count { it.category == cat }
                                val catLabel = if (cat == "All") "All" else formatCategoryLabel(cat)
                                if (cat == "All" || count > 0) {
                                    FilterPill(
                                        label = if (count > 0) "$catLabel ($count)" else catLabel,
                                        selected = activeCategory == cat,
                                        onClick = { activeCategory = cat },
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (filteredResources.isEmpty()) {
                item(key = "detail_empty") {
                    EmptyStateCard(
                        icon = if (subjResources.isEmpty()) Icons.Outlined.Description else Icons.Outlined.SearchOff,
                        title = if (subjResources.isEmpty()) "No files yet" else "No matching files",
                        subtitle = if (subjResources.isEmpty()) {
                            "Tap + Add to submit a Google Drive link."
                        } else {
                            "Try clearing your filter or search keyword."
                        },
                    )
                }
            } else {
                itemsIndexed(
                    items = filteredResources,
                    key = { idx, item -> "detail_res_${item.id.ifBlank { idx.toString() }}" },
                ) { idx, item ->
                    val (bg, fg, border) = BtecColors.notePastel(idx, darkMode)
                    PastelResourceCard(
                        title = item.title,
                        description = item.description,
                        subjectCode = item.subjectCode,
                        platform = item.platform,
                        uploadDate = item.uploadDate,
                        category = item.category,
                        url = item.url,
                        bgColor = bg,
                        fgColor = fg,
                        borderColor = border,
                        onClick = {
                            val cleanUrl = item.url.trim()
                            if (cleanUrl.isNotBlank()) safeInvokeAction { onOpenUrl(cleanUrl) }
                        },
                        onReport = { onReportResource(item) },
                    )
                }
            }

            item(key = "detail_add_card") {
                DashedAddFileCard(onClick = {
                    onAddFile(if (activeCategory == "All") "Class Notes" else activeCategory)
                })
            }
            item(key = "detail_bottom_spacer") { Spacer(Modifier.height(10.dp)) }
        }
    }
}

@Composable
fun BloodScreen(
    bloodDonors: List<BloodDonor>,
    searchQuery: String,
    loading: Boolean,
    darkMode: Boolean,
    onCallDonor: (String) -> Unit,
) {
    var bloodGroupFilter by remember { mutableStateOf("ALL") }
    var locationFilter by remember { mutableStateOf("ALL") }

    val q = searchQuery.trim().lowercase()
    val qUpper = remember(q) { q.uppercase() }
    val locations = remember(bloodDonors) {
        bloodDonors.map { it.location.trim() }.filter { it.isNotBlank() }.distinct().sorted()
    }

    LaunchedEffect(locations, locationFilter) {
        if (locationFilter != "ALL" && locationFilter !in locations) {
            locationFilter = "ALL"
        }
    }

    val filteredDonors = remember(bloodDonors, bloodGroupFilter, locationFilter, q, qUpper) {
        val exactBloodQuery = qUpper in BLOOD_GROUPS
        bloodDonors.filter { d ->
            if (bloodGroupFilter != "ALL" && !d.bloodGroup.equals(bloodGroupFilter, ignoreCase = true)) return@filter false
            if (locationFilter != "ALL" && !d.location.trim().equals(locationFilter, ignoreCase = true)) return@filter false
            if (q.isNotEmpty()) {
                val matches = if (exactBloodQuery) {
                    // Prevent "b+" / "b-" from matching "ab+" / "ab-"
                    d.bloodGroup.equals(qUpper, ignoreCase = true)
                } else {
                    "${d.name} ${d.location} ${d.department} ${d.bloodGroup} ${d.contactNumber} batch ${d.batch}"
                        .lowercase()
                        .contains(q)
                }
                if (!matches) return@filter false
            }
            true
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "blood_header") {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("Blood Donors", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
                Text(
                    "Read-only donor directory • Tap Call to contact directly",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (bloodDonors.isNotEmpty()) {
            item(key = "blood_group_filters") {
                AnimatedVisibility(
                    visible = bloodDonors.isNotEmpty(),
                    enter = BtecMotion.popEnter,
                    exit = BtecMotion.popExit,
                ) {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        FilterPill("All", bloodGroupFilter == "ALL", { bloodGroupFilter = "ALL" })
                        BLOOD_GROUPS.forEach { bg ->
                            FilterPill(bg, bloodGroupFilter == bg, { bloodGroupFilter = bg })
                        }
                    }
                }
            }
        }
        if (locations.isNotEmpty()) {
            item(key = "blood_location_filters") {
                AnimatedVisibility(
                    visible = locations.isNotEmpty(),
                    enter = BtecMotion.popEnter,
                    exit = BtecMotion.popExit,
                ) {
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        FilterPill("All Locations", locationFilter == "ALL", { locationFilter = "ALL" })
                        locations.forEach { loc ->
                            FilterPill(loc, locationFilter == loc, { locationFilter = loc })
                        }
                    }
                }
            }
        }

        if (loading && bloodDonors.isEmpty()) {
            item(key = "blood_loading") { BtecLoadingSkeletonList(count = 4) }
        } else if (filteredDonors.isEmpty()) {
            item(key = "blood_empty") {
                EmptyStateCard(
                    icon = Icons.Outlined.Bloodtype,
                    title = if (bloodDonors.isEmpty()) "No donors added yet" else "No donors found",
                    subtitle = if (bloodDonors.isEmpty()) {
                        "Verified donor entries will appear here once added."
                    } else {
                        "Try another blood group or location."
                    },
                )
            }
        } else {
            itemsIndexed(
                items = filteredDonors,
                key = { idx, donor -> "donor_${donor.id.ifBlank { idx.toString() }}" },
            ) { _, donor ->
                val coralAccent = if (darkMode) BtecColors.DarkCoralAccent else Color(0xFFE11D48)
                val hasPhone = remember(donor.contactNumber) { donor.contactNumber.any { it.isDigit() } }
                val callInteraction = rememberBtecInteraction()
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    contentColor = MaterialTheme.colorScheme.onSurface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(coralAccent.copy(alpha = 0.14f)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                donor.bloodGroup,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 15.sp,
                                color = coralAccent,
                                maxLines = 1,
                            )
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                donor.name,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                "${donor.department} • Batch ${donor.batch}" +
                                    if (donor.location.isNotBlank()) " • ${donor.location}" else "",
                                fontSize = 11.5.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                val statusColor = if (donor.available) {
                                    if (darkMode) Color(0xFF22C55E) else BtecColors.Success
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                }
                                Box(
                                    modifier = Modifier
                                        .size(7.dp)
                                        .clip(CircleShape)
                                        .background(statusColor),
                                )
                                Text(
                                    text = donor.contactNumber.ifBlank { if (donor.available) "Available" else "Unavailable" },
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        FilledTonalButton(
                            onClick = {
                                if (hasPhone) {
                                    safeInvokeAction { onCallDonor(donor.contactNumber) }
                                }
                            },
                            enabled = hasPhone,
                            shape = CircleShape,
                            contentPadding = PaddingValues(horizontal = 13.dp, vertical = 8.dp),
                            interactionSource = callInteraction,
                            modifier = Modifier.pressScale(callInteraction, pressedScale = 0.94f),
                        ) {
                            Icon(
                                Icons.Filled.Call,
                                contentDescription = "Call ${donor.name}",
                                modifier = Modifier.size(16.dp),
                            )
                            Spacer(Modifier.width(4.dp))
                            Text("Call", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
        item(key = "blood_bottom_spacer") { Spacer(Modifier.height(10.dp)) }
    }
}

/** Effortless 3-second Syllabus screen: Pick Dept -> Tap Term I or Term II PDF on any Level card! */
@Composable
fun SyllabusScreen(
    syllabus: List<SyllabusItem>,
    selectedDept: String,
    onSelectDept: (String) -> Unit,
    loading: Boolean,
    darkMode: Boolean,
    onOpenSyllabusPdf: (SyllabusItem) -> Unit,
) {
    val deptItems = remember(syllabus, selectedDept) {
        syllabus.filter { it.department == selectedDept }
    }
    val (accentBg, accentFg) = BtecColors.deptPastel(selectedDept, darkMode)
    val accentBorder = BtecColors.deptBorder(selectedDept, darkMode)
    val deptFullName = when (selectedDept) {
        "AE" -> "Apparel Engineering"
        "WPE" -> "Wet Process Engineering"
        "YE" -> "Yarn Engineering"
        else -> "Fabric Engineering"
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "syl_dept_selector") {
            SegmentedSelector(
                options = DEPT_ORDER.map { it to it },
                selected = selectedDept,
                onSelect = onSelectDept,
            )
        }

        item(key = "syl_header") {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(deptFullName, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
                Text(
                    "Tap any Term button to read its PDF right inside the app",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (loading && syllabus.isEmpty()) {
            item(key = "syl_loading") { BtecLoadingSkeletonList(count = 4) }
        } else if (deptItems.isEmpty()) {
            item(key = "syl_empty") {
                EmptyStateCard(
                    icon = Icons.AutoMirrored.Outlined.MenuBook,
                    title = "No syllabus added yet",
                    subtitle = "Level & term syllabus PDFs will appear here.",
                )
            }
        } else {
            itemsIndexed(
                items = (1..4).toList(),
                key = { _, level -> "syl_level_$level" },
            ) { _, level ->
                val t1 = deptItems.firstOrNull { it.level == level && it.term == 1 }
                val t2 = deptItems.firstOrNull { it.level == level && it.term == 2 }
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Surface(shape = RoundedCornerShape(8.dp), color = accentFg.copy(alpha = 0.14f)) {
                                Text(
                                    "L$level",
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = accentFg,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                )
                            }
                            Text("Level $level", fontSize = 15.5.sp, fontWeight = FontWeight.Bold)
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            listOf(1 to t1, 2 to t2).forEach { (term, item) ->
                                val available = item != null
                                val termInteraction = rememberBtecInteraction()
                                val disabledFg = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f)
                                Surface(
                                    onClick = {
                                        if (item != null) {
                                            safeInvokeAction { onOpenSyllabusPdf(item) }
                                        }
                                    },
                                    enabled = available,
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (available) accentBg else MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(
                                        1.dp,
                                        if (available) accentBorder else MaterialTheme.colorScheme.outlineVariant,
                                    ),
                                    interactionSource = termInteraction,
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp)
                                        .then(
                                            if (available) Modifier.pressScale(termInteraction, pressedScale = 0.96f)
                                            else Modifier
                                        ),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 13.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(7.dp),
                                        ) {
                                            Icon(
                                                Icons.Outlined.PictureAsPdf,
                                                contentDescription = null,
                                                tint = if (available) accentFg else disabledFg,
                                                modifier = Modifier.size(18.dp),
                                            )
                                            Text(
                                                "Term ${if (term == 1) "I" else "II"}",
                                                fontSize = 13.5.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = if (available) MaterialTheme.colorScheme.onSurface else disabledFg,
                                                maxLines = 1,
                                            )
                                        }
                                        if (available) {
                                            Icon(
                                                Icons.Outlined.ChevronRight,
                                                contentDescription = null,
                                                tint = accentFg,
                                                modifier = Modifier.size(17.dp),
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
        item(key = "syl_bottom_spacer") { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
fun AdminApprovalScreen(
    pendingResources: List<ResourceItem>,
    pendingLabs: List<LabReportItem>,
    searchQuery: String,
    darkMode: Boolean,
    onOpenUrl: (String) -> Unit,
    onApproveResource: (String) -> Unit,
    onRejectResource: (String) -> Unit,
    onApproveLab: (String) -> Unit,
    onRejectLab: (String) -> Unit,
) {
    val q = searchQuery.trim().lowercase()
    val resList = remember(pendingResources, q) {
        if (q.isEmpty()) pendingResources
        else pendingResources.filter { "${it.title} ${it.subjectCode} ${it.category} ${it.submittedBy} ${it.url}".lowercase().contains(q) }
    }
    val labList = remember(pendingLabs, q) {
        if (q.isEmpty()) pendingLabs
        else pendingLabs.filter { "${it.title} ${it.subjectCode} ${it.url}".lowercase().contains(q) }
    }
    val total = resList.size + labList.size
    val amberAccent = if (darkMode) BtecColors.DarkAmberAccent else Color(0xFFB45309)

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "admin_pending_header") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Pending Queue", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                Surface(shape = CircleShape, color = amberAccent.copy(alpha = 0.16f)) {
                    Text(
                        "$total Pending",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = amberAccent,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
            }
        }

        if (total == 0) {
            item(key = "admin_pending_empty") {
                EmptyStateCard(
                    icon = Icons.Filled.TaskAlt,
                    title = "All caught up",
                    subtitle = "No pending submissions waiting for review.",
                )
            }
        } else {
            itemsIndexed(
                items = resList,
                key = { idx, item -> "pend_res_${item.id.ifBlank { idx.toString() }}" },
            ) { _, item ->
                PendingCard(
                    meta = "${item.subjectCode} • ${item.category}",
                    title = item.title,
                    url = item.url,
                    submittedBy = item.submittedBy,
                    amberAccent = amberAccent,
                    onOpenUrl = {
                        val cleanUrl = item.url.trim()
                        if (cleanUrl.isNotBlank()) safeInvokeAction { onOpenUrl(cleanUrl) }
                    },
                    onApprove = { onApproveResource(item.id) },
                    onReject = { onRejectResource(item.id) },
                )
            }
            itemsIndexed(
                items = labList,
                key = { idx, item -> "pend_lab_${item.id.ifBlank { idx.toString() }}" },
            ) { _, item ->
                PendingCard(
                    meta = "${item.subjectCode} • Lab Report",
                    title = item.title,
                    url = item.url,
                    submittedBy = null,
                    amberAccent = amberAccent,
                    onOpenUrl = {
                        val cleanUrl = item.url.trim()
                        if (cleanUrl.isNotBlank()) safeInvokeAction { onOpenUrl(cleanUrl) }
                    },
                    onApprove = { onApproveLab(item.id) },
                    onReject = { onRejectLab(item.id) },
                )
            }
        }
        item(key = "admin_pending_spacer") { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
private fun PendingCard(
    meta: String,
    title: String,
    url: String,
    submittedBy: String?,
    amberAccent: Color,
    onOpenUrl: () -> Unit,
    onApprove: () -> Unit,
    onReject: () -> Unit,
) {
    val rejectInteraction = rememberBtecInteraction()
    val approveInteraction = rememberBtecInteraction()

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(Modifier.weight(1f).padding(end = 8.dp)) {
                    Text(
                        meta,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        title,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                Surface(shape = CircleShape, color = amberAccent.copy(alpha = 0.16f)) {
                    Text(
                        "pending",
                        fontFamily = FontFamily.Monospace,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = amberAccent,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
            }
            TextButton(onClick = onOpenUrl, contentPadding = PaddingValues(horizontal = 4.dp, vertical = 6.dp)) {
                Icon(Icons.Outlined.Link, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(
                    compactUrl(url),
                    fontFamily = FontFamily.Monospace,
                    fontSize = 12.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (!submittedBy.isNullOrBlank()) {
                Text(
                    "Submitted by: $submittedBy",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
            ) {
                FilledTonalButton(
                    onClick = onReject,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    ),
                    shape = RoundedCornerShape(12.dp),
                    interactionSource = rejectInteraction,
                    modifier = Modifier.pressScale(rejectInteraction, pressedScale = 0.95f),
                ) {
                    Text("Reject", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
                Button(
                    onClick = onApprove,
                    shape = RoundedCornerShape(12.dp),
                    interactionSource = approveInteraction,
                    modifier = Modifier.pressScale(approveInteraction, pressedScale = 0.95f),
                ) {
                    Text("Approve", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
fun SavedPdfsScreen(
    pinnedPdfs: List<RecentlyViewedItem>,
    searchQuery: String,
    darkMode: Boolean,
    onOpenPinned: (RecentlyViewedItem) -> Unit,
    onUnpin: (String) -> Unit,
    onReportPinned: (RecentlyViewedItem) -> Unit = {},
    onBrowseNotes: () -> Unit,
) {
    val q = searchQuery.trim().lowercase()
    val qNorm = remember(q) { normalizeSearchToken(q) }
    val uniquePinned = remember(pinnedPdfs) {
        pinnedPdfs.filter { it.url.isNotBlank() }.distinctBy { it.url }
    }
    val filtered = remember(uniquePinned, q, qNorm) {
        if (q.isEmpty()) uniquePinned
        else uniquePinned.filter {
            it.title.lowercase().contains(q) ||
                it.subjectCode.lowercase().contains(q) ||
                it.category.lowercase().contains(q) ||
                (qNorm.length >= 2 && normalizeSearchToken(it.subjectCode).contains(qNorm))
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item(key = "saved_header") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Pinned & Saved", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    Text(
                        "${uniquePinned.size} favourite PDF${if (uniquePinned.size == 1) "" else "s"} ready for quick access",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item(key = "saved_empty") {
                EmptyStateCard(
                    icon = Icons.Outlined.PushPin,
                    title = if (q.isEmpty()) "No pinned PDFs yet" else "No matches found",
                    subtitle = if (q.isEmpty()) {
                        "Open any PDF or syllabus and tap the Pin icon in the top bar to save it here."
                    } else {
                        "Try searching with a different file name or subject code."
                    },
                )
            }
            if (q.isEmpty()) {
                item(key = "saved_browse_cta") {
                    val browseInteraction = rememberBtecInteraction()
                    Button(
                        onClick = onBrowseNotes,
                        shape = RoundedCornerShape(14.dp),
                        interactionSource = browseInteraction,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp)
                            .pressScale(browseInteraction, pressedScale = 0.97f),
                    ) {
                        Icon(Icons.Outlined.FolderOpen, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Browse Notes", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        } else {
            itemsIndexed(
                items = filtered,
                key = { idx, item -> "pinned_${item.url.ifBlank { idx.toString() }}" },
            ) { idx, item ->
                val (bg, fg, border) = BtecColors.notePastel(idx, darkMode)
                val unpinInteraction = rememberBtecInteraction()
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    PastelResourceCard(
                        title = item.title,
                        description = "",
                        subjectCode = item.subjectCode,
                        platform = item.platform,
                        uploadDate = item.viewedAt,
                        category = item.category,
                        url = item.url,
                        bgColor = bg,
                        fgColor = fg,
                        borderColor = border,
                        onClick = {
                            if (item.url.isNotBlank()) safeInvokeAction { onOpenPinned(item) }
                        },
                        onReport = { onReportPinned(item) },
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 4.dp),
                        horizontalArrangement = Arrangement.End,
                    ) {
                        TextButton(
                            onClick = { onUnpin(item.url) },
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                            interactionSource = unpinInteraction,
                            modifier = Modifier.pressScale(unpinInteraction, pressedScale = 0.95f),
                        ) {
                            Icon(
                                Icons.Filled.PushPin,
                                contentDescription = null,
                                modifier = Modifier.size(14.dp),
                                tint = MaterialTheme.colorScheme.primary,
                            )
                            Spacer(Modifier.width(4.dp))
                            Text("Unpin", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
        item(key = "saved_bottom_spacer") { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
private fun StitchQuickCard(
    modifier: Modifier = Modifier,
    title: String,
    subtitle: String,
    icon: ImageVector,
    bg: Color,
    iconBg: Color,
    border: Color,
    onClick: () -> Unit,
) {
    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(18.dp),
        color = bg,
        border = BorderStroke(1.dp, border),
        interactionSource = interaction,
        modifier = modifier
            .heightIn(min = 112.dp)
            .pressScale(interaction),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(iconBg),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                }
                Icon(
                    Icons.Outlined.ChevronRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp),
                )
            }
            Column(Modifier.padding(top = 10.dp)) {
                Text(
                    title,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    subtitle,
                    fontSize = 11.5.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
fun QuestionbankScreen(
    resources: List<ResourceItem>,
    searchQuery: String,
    darkMode: Boolean,
    onOpenUrl: (String) -> Unit,
    onSubmitPdf: () -> Unit,
    onReportResource: (ResourceItem) -> Unit = {},
) {
    var deptFilter by remember { mutableStateOf("ALL") }
    var levelFilter by remember { mutableIntStateOf(0) }
    val q = searchQuery.trim().lowercase()
    val qNorm = remember(q) { normalizeSearchToken(q) }

    val items = remember(resources, deptFilter, levelFilter, q, qNorm) {
        resources
            .filter { it.category == "Previous Questions" || it.category == "Suggestions" }
            .filter { deptFilter == "ALL" || it.department == deptFilter }
            .filter { levelFilter == 0 || it.level == levelFilter }
            .filter {
                q.isEmpty() ||
                    "${it.title} ${it.subjectCode} ${it.department} ${it.category} ${it.description}"
                        .lowercase()
                        .contains(q) ||
                    (qNorm.length >= 2 && normalizeSearchToken(it.subjectCode).contains(qNorm))
            }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(key = "qb_dept_filters") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                (listOf("ALL") + DEPT_ORDER).forEach { dept ->
                    FilterPill(
                        label = if (dept == "ALL") "All Depts" else dept,
                        selected = deptFilter == dept,
                        onClick = { deptFilter = dept },
                    )
                }
            }
        }

        item(key = "qb_level_filters") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                listOf(0, 1, 2, 3, 4).forEach { lvl ->
                    FilterPill(
                        label = if (lvl == 0) "All Levels" else "L$lvl",
                        selected = levelFilter == lvl,
                        onClick = { levelFilter = lvl },
                    )
                }
            }
        }

        if (items.isEmpty()) {
            item(key = "qb_empty") {
                EmptyStateCard(
                    icon = Icons.Outlined.Quiz,
                    title = "No question papers found",
                    subtitle = "Try changing the department or level filter, or submit a past exam PDF.",
                )
            }
            item(key = "qb_submit_cta") {
                val submitInteraction = rememberBtecInteraction()
                Button(
                    onClick = onSubmitPdf,
                    shape = RoundedCornerShape(14.dp),
                    interactionSource = submitInteraction,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .pressScale(submitInteraction, pressedScale = 0.97f),
                ) {
                    Icon(Icons.Outlined.UploadFile, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Submit PDF", fontWeight = FontWeight.SemiBold)
                }
            }
        } else {
            itemsIndexed(
                items = items,
                key = { idx, it -> "qb_${it.id.ifBlank { idx.toString() }}" },
            ) { _, item ->
                val cardInteraction = rememberBtecInteraction()
                val reportInteraction = rememberBtecInteraction()
                Surface(
                    onClick = {
                        val cleanUrl = item.url.trim()
                        if (cleanUrl.isNotBlank()) safeInvokeAction { onOpenUrl(cleanUrl) }
                    },
                    shape = RoundedCornerShape(16.dp),
                    color = if (darkMode) Color(0xFF111111) else Color.White,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    interactionSource = cardInteraction,
                    modifier = Modifier
                        .fillMaxWidth()
                        .pressScale(cardInteraction),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(start = 12.dp, top = 10.dp, bottom = 10.dp, end = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(if (darkMode) Color(0xFF0B1E14) else Color(0xFFE7F8EE)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    text = item.department,
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (darkMode) Color(0xFF86EFAC) else Color(0xFF15803D),
                                    maxLines = 1,
                                )
                                Text(
                                    text = "L${item.level}-T${item.term}",
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 9.sp,
                                    color = if (darkMode) Color(0xFF86EFAC) else Color(0xFF15803D),
                                    maxLines = 1,
                                )
                            }
                        }
                        val ctx = androidx.compose.ui.platform.LocalContext.current
                        val pageCacheVersion = DrivePdfPageCounts.version
                        val qbPages = remember(item.url, pageCacheVersion) { DrivePdfPageCounts.resolve(ctx, item.url) }
                        LaunchedEffect(item.url, item.description, qbPages) {
                            if (qbPages == null && item.url.isNotBlank()) {
                                DrivePdfPageCounts.fetchIfMissing(ctx, item.url, item.description)
                            }
                        }
                        Column(Modifier.weight(1f)) {
                            Text(
                                text = item.title,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.5.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            val qbLabel = if (qbPages != null && qbPages > 0) " • ${DrivePdfPageCounts.formatLabel(qbPages)}" else ""
                            Text(
                                text = "${item.subjectCode} • ${formatCategoryLabel(item.category)}$qbLabel",
                                fontSize = 11.5.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Surface(
                            shape = CircleShape,
                            color = if (darkMode) Color(0xFF2563EB).copy(alpha = 0.25f) else Color(0xFFDBEAFE),
                        ) {
                            Text(
                                text = DrivePdfPageCounts.formatCompactBadge(qbPages, item.platform),
                                fontFamily = FontFamily.Monospace,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (darkMode) Color(0xFF93C5FD) else Color(0xFF1D4ED8),
                                maxLines = 1,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                        IconButton(
                            onClick = { onReportResource(item) },
                            interactionSource = reportInteraction,
                            modifier = Modifier.pressScale(reportInteraction, pressedScale = 0.9f),
                        ) {
                            Icon(
                                Icons.Outlined.Flag,
                                contentDescription = "Report PDF",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(17.dp),
                            )
                        }
                    }
                }
            }
        }
        item(key = "qb_bottom_spacer") { Spacer(Modifier.height(10.dp)) }
    }
}

