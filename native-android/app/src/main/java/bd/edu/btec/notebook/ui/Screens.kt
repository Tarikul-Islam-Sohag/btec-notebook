package bd.edu.btec.notebook.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import bd.edu.btec.notebook.data.*
import bd.edu.btec.notebook.ui.theme.BtecColors

/** Clean equal-width segmented row — zero horizontal scrolling needed! */
@Composable
private fun <T> SegmentedSelector(
    options: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            options.forEach { (value, label) ->
                val active = value == selected
                Surface(
                    onClick = { onSelect(value) },
                    shape = RoundedCornerShape(9.dp),
                    color = if (active) MaterialTheme.colorScheme.primary else Color.Transparent,
                    contentColor = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f),
                ) {
                    Box(
                        modifier = Modifier.padding(vertical = 8.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = label,
                            fontSize = 12.5.sp,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun EmptyStateCard(icon: ImageVector, title: String, subtitle: String) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(30.dp))
            Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(subtitle, fontSize = 12.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
    onNavigateDept: (String) -> Unit,
    onOpenSubject: (Subject) -> Unit,
    onNavigateTab: (AppTab) -> Unit,
    onQuickAdd: () -> Unit,
) {
    val q = searchQuery.trim().lowercase()
    val resByCode = remember(resources) { resources.groupBy { it.subjectCode } }

    val matchedResources = remember(resources, q) {
        if (q.isEmpty()) emptyList()
        else resources.filter { r ->
            "${r.title} ${r.subjectCode} ${r.department} ${r.category} ${r.description}".lowercase().contains(q)
        }
    }

    val matchedSubjects = remember(subjects, q) {
        if (q.isEmpty()) emptyList()
        else subjects.filter {
            it.code.lowercase().contains(q) || it.name.lowercase().contains(q) || it.department.lowercase().contains(q)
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
            // 1. Clean 2x2 Department Cards
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Choose Department", fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    Text(
                        "${resources.size} notes",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
            }

            if (loading) {
                item {
                    Box(Modifier.fillMaxWidth().height(120.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                    }
                }
            } else {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        departments.chunked(2).forEach { rowItems ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                rowItems.forEach { dept ->
                                    val (bg, fg) = BtecColors.deptPastel(dept.code, darkMode)
                                    val deptBorder = BtecColors.deptBorder(dept.code, darkMode)
                                    val deptSubjects = subjects.filter { it.department == dept.code }
                                    val noteCount = deptSubjects.map { it.code }.toSet().sumOf { resByCode[it]?.size ?: 0 }
                                    val shortName = when (dept.code) {
                                        "AE" -> "Apparel"
                                        "WPE" -> "Wet Process"
                                        "YE" -> "Yarn"
                                        else -> "Fabric"
                                    }

                                    Surface(
                                        onClick = { onNavigateDept(dept.code) },
                                        shape = RoundedCornerShape(16.dp),
                                        color = bg,
                                        border = BorderStroke(1.dp, deptBorder),
                                        modifier = Modifier.weight(1f).heightIn(min = 104.dp),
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
                                                Text(
                                                    dept.code,
                                                    fontFamily = FontFamily.Monospace,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    fontSize = 15.sp,
                                                    color = fg,
                                                )
                                                Icon(
                                                    Icons.Outlined.ChevronRight,
                                                    contentDescription = null,
                                                    tint = fg,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                            }
                                            Column(Modifier.padding(top = 8.dp)) {
                                                Text(
                                                    shortName,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 14.sp,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                )
                                                Text(
                                                    "$noteCount notes • ${deptSubjects.size} courses",
                                                    fontSize = 11.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                        }
                                    }
                                }
                                if (rowItems.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
            }

            // 2. Quick Access 2x3 Pastel Grid — Exact Screenshot Match
            item {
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
                            bg = if (darkMode) Color(0xFF14111F) else BtecColors.CardLavender,
                            iconBg = BtecColors.IconPurple,
                            border = if (darkMode) Color(0xFF2E244F) else Color.Transparent,
                            onClick = { onNavigateTab(AppTab.NOTES) },
                        )
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Syllabus",
                            subtitle = "Level 1–4, Term I–II",
                            icon = Icons.AutoMirrored.Outlined.MenuBook,
                            bg = if (darkMode) Color(0xFF0D1626) else BtecColors.CardSky,
                            iconBg = BtecColors.IconBlue,
                            border = if (darkMode) Color(0xFF1E3A5F) else Color.Transparent,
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
                            border = if (darkMode) Color(0xFF4A3410) else Color.Transparent,
                            onClick = { onNavigateTab(AppTab.SAVED) },
                        )
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Questionbank",
                            subtitle = "Past exams & solutions",
                            icon = Icons.Outlined.Quiz,
                            bg = if (darkMode) Color(0xFF0B1E14) else Color(0xFFE7F8EE),
                            iconBg = Color(0xFF15803D),
                            border = if (darkMode) Color(0xFF1B4A31) else Color.Transparent,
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
                            bg = if (darkMode) Color(0xFF131426) else Color(0xFFEEF2FF),
                            iconBg = Color(0xFF4F46E5),
                            border = if (darkMode) Color(0xFF2A2D5C) else Color.Transparent,
                            onClick = onQuickAdd,
                        )
                        StitchQuickCard(
                            modifier = Modifier.weight(1f),
                            title = "Blood",
                            subtitle = "Donor directory & contacts",
                            icon = Icons.Outlined.Bloodtype,
                            bg = if (darkMode) Color(0xFF1F0F14) else BtecColors.CardRose,
                            iconBg = BtecColors.IconCoral,
                            border = if (darkMode) Color(0xFF4C1D2A) else Color.Transparent,
                            onClick = { onNavigateTab(AppTab.BLOOD) },
                        )
                    }
                }
            }

            // 3. Recently Viewed Files — Clean Horizontal Row Cards matching screenshot
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Recently Viewed", fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (recentlyViewed.isNotEmpty()) {
                            TextButton(onClick = onClearRecent, contentPadding = PaddingValues(horizontal = 8.dp)) {
                                Text("Clear", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        TextButton(onClick = { onNavigateTab(AppTab.NOTES) }, contentPadding = PaddingValues(horizontal = 6.dp)) {
                            Text("View All", fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = BtecColors.BrandPurple)
                        }
                    }
                }
            }

            if (recentlyViewed.isEmpty()) {
                item {
                    EmptyStateCard(
                        icon = Icons.Outlined.History,
                        title = "No recently viewed files yet",
                        subtitle = "Open any note or syllabus PDF and it will show up here for quick access.",
                    )
                }
            } else {
                itemsIndexed(recentlyViewed) { _, item ->
                    Surface(
                        onClick = { onOpenRecent(item) },
                        shape = RoundedCornerShape(16.dp),
                        color = if (darkMode) Color(0xFF111111) else Color.White,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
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
                                    color = if (darkMode) Color(0xFFC6BFFF) else BtecColors.BrandPurple,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = item.title,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = item.category.ifBlank { "Academic Note" },
                                    fontSize = 11.5.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            Surface(
                                shape = CircleShape,
                                color = if (darkMode) Color(0xFF172554) else Color(0xFFDBEAFE),
                            ) {
                                Text(
                                    text = if (item.platform == "Telegram") "TG" else "PDF",
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (darkMode) Color(0xFF93C5FD) else Color(0xFF1D4ED8),
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                }
            }
        } else {
            // Search Results Mode
            if (matchedSubjects.isNotEmpty()) {
                item { Text("Subjects", fontSize = 16.sp, fontWeight = FontWeight.Bold) }
                itemsIndexed(matchedSubjects) { _, subj ->
                    SubjectListRow(
                        subject = subj,
                        fileCount = resByCode[subj.code]?.size ?: 0,
                        darkMode = darkMode,
                        onClick = { onOpenSubject(subj) },
                    )
                }
            }

            item {
                Text("Files (${matchedResources.size})", fontSize = 17.sp, fontWeight = FontWeight.Bold)
            }

            if (matchedResources.isEmpty()) {
                item {
                    EmptyStateCard(
                        icon = Icons.Outlined.SearchOff,
                        title = "No matching notes",
                        subtitle = "Try another subject code or keyword.",
                    )
                }
            } else {
                itemsIndexed(matchedResources) { idx, item ->
                    val (bg, fg, border) = BtecColors.notePastel(idx, darkMode)
                    PastelResourceCard(
                        title = item.title,
                        description = item.description,
                        subjectCode = item.subjectCode,
                        platform = item.platform,
                        uploadDate = item.uploadDate,
                        category = item.category,
                        bgColor = bg,
                        fgColor = fg,
                        borderColor = border,
                        onClick = { onOpenUrl(item.url) },
                    )
                }
            }
        }

        item { DashedAddFileCard(onClick = onQuickAdd) }
        item { Spacer(Modifier.height(10.dp)) }
    }
}

@Composable
private fun UtilityChipTile(
    label: String,
    icon: ImageVector,
    tint: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier,
    ) {
        Column(
            modifier = Modifier.padding(vertical = 12.dp, horizontal = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(tint.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(18.dp))
            }
            Text(label, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
        }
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

    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = if (hasFiles) bg else MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, if (hasFiles) border else MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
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
                    subject.code,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (hasFiles) fg else MaterialTheme.colorScheme.onSurfaceVariant,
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
    val resByCode = remember(resources) { resources.groupBy { it.subjectCode } }

    // Sort subjects WITH files first so students immediately find active notes!
    val visibleSubjects = remember(subjects, selectedDept, selectedLevel, selectedTerm, q, resByCode) {
        val list = if (q.isNotEmpty()) {
            subjects.filter {
                it.code.lowercase().contains(q) || it.name.lowercase().contains(q) || it.department.lowercase().contains(q)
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
        // Zero-scroll Segmented Filters!
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SegmentedSelector(
                    options = DEPT_ORDER.map { it to it },
                    selected = selectedDept,
                    onSelect = onSelectDept,
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SegmentedSelector(
                        options = (1..4).map { it to "L$it" },
                        selected = selectedLevel,
                        onSelect = onSelectLevel,
                        modifier = Modifier.weight(1.35f),
                    )
                    SegmentedSelector(
                        options = listOf(1 to "T1", 2 to "T2"),
                        selected = selectedTerm,
                        onSelect = onSelectTerm,
                        modifier = Modifier.weight(0.9f),
                    )
                }
            }
        }

        item {
            Text(
                text = if (q.isNotEmpty()) {
                    "${visibleSubjects.size} matching subjects"
                } else {
                    "$selectedDept Level $selectedLevel Term ${if (selectedTerm == 1) "I" else "II"} • ${visibleSubjects.size} subjects"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 2.dp),
            )
        }

        if (loading) {
            item {
                Box(Modifier.fillMaxWidth().height(120.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                }
            }
        } else if (visibleSubjects.isEmpty()) {
            item {
                EmptyStateCard(
                    icon = Icons.Outlined.FolderOff,
                    title = "No subjects found",
                    subtitle = "Try a different department, level, or search term.",
                )
            }
        } else {
            itemsIndexed(visibleSubjects) { _, subj ->
                SubjectListRow(
                    subject = subj,
                    fileCount = resByCode[subj.code]?.size ?: 0,
                    darkMode = darkMode,
                    onClick = { onOpenSubject(subj) },
                )
            }
        }

        item { Spacer(Modifier.height(10.dp)) }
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
) {
    var activeCategory by remember(subject.id) { mutableStateOf("All") }
    var localSearch by remember(subject.id) { mutableStateOf("") }
    val q = localSearch.trim().lowercase()

    val subjResources = remember(resources, subject.code) {
        resources
            .filter { it.subjectCode == subject.code }
            .sortedByDescending { it.uploadDate }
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

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        // Slim Single Focused Top Bar (gives maximum space to PDFs!)
        Surface(color = MaterialTheme.colorScheme.surface) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Surface(
                        onClick = onBack,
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
                            subject.code,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = heroFg,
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
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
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
            item {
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
                        Column(Modifier.weight(1f)) {
                            Text(
                                "${subject.department} • Level ${subject.level} Term ${if (subject.term == 1) "I" else "II"}",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = heroFg,
                            )
                            Text(
                                "Tap any PDF to read right inside the app",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Surface(shape = CircleShape, color = heroFg.copy(alpha = 0.16f)) {
                            Text(
                                "${subjResources.size} files",
                                fontFamily = FontFamily.Monospace,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = heroFg,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
            }

            if (subjResources.size > 4) {
                item {
                    OutlinedTextField(
                        value = localSearch,
                        onValueChange = { localSearch = it },
                        placeholder = { Text("Filter files in ${subject.code}...", fontSize = 13.sp) },
                        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                        trailingIcon = {
                            if (localSearch.isNotEmpty()) {
                                IconButton(onClick = { localSearch = "" }, modifier = Modifier.size(30.dp)) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Clear", modifier = Modifier.size(16.dp))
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

            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    (listOf("All") + RESOURCE_CATEGORIES).forEach { cat ->
                        val count = if (cat == "All") subjResources.size else subjResources.count { it.category == cat }
                        if (cat == "All" || count > 0) {
                            FilterPill(
                                label = if (count > 0) "$cat ($count)" else cat,
                                selected = activeCategory == cat,
                                onClick = { activeCategory = cat },
                            )
                        }
                    }
                }
            }

            if (filteredResources.isEmpty()) {
                item {
                    EmptyStateCard(
                        icon = Icons.Outlined.Description,
                        title = "No files yet",
                        subtitle = "Tap + Add to submit a Google Drive or Telegram link.",
                    )
                }
            } else {
                itemsIndexed(filteredResources) { idx, item ->
                    val (bg, fg, border) = BtecColors.notePastel(idx, darkMode)
                    PastelResourceCard(
                        title = item.title,
                        description = item.description,
                        subjectCode = item.subjectCode,
                        platform = item.platform,
                        uploadDate = item.uploadDate,
                        category = item.category,
                        bgColor = bg,
                        fgColor = fg,
                        borderColor = border,
                        onClick = { onOpenUrl(item.url) },
                    )
                }
            }

            item {
                DashedAddFileCard(onClick = {
                    onAddFile(if (activeCategory == "All") "Class Notes" else activeCategory)
                })
            }
            item { Spacer(Modifier.height(10.dp)) }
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
    val locations = remember(bloodDonors) { bloodDonors.map { it.location }.filter { it.isNotBlank() }.distinct().sorted() }

    val filteredDonors = remember(bloodDonors, bloodGroupFilter, locationFilter, q) {
        bloodDonors.filter { d ->
            if (bloodGroupFilter != "ALL" && d.bloodGroup != bloodGroupFilter) return@filter false
            if (locationFilter != "ALL" && d.location != locationFilter) return@filter false
            if (q.isNotEmpty() && !"${d.name} ${d.location} ${d.department} ${d.bloodGroup} batch ${d.batch}".lowercase().contains(q)) {
                return@filter false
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
        item {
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
            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FilterPill("All", bloodGroupFilter == "ALL", { bloodGroupFilter = "ALL" })
                    BLOOD_GROUPS.forEach { bg -> FilterPill(bg, bloodGroupFilter == bg, { bloodGroupFilter = bg }) }
                }
            }
        }
        if (locations.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FilterPill("All Locations", locationFilter == "ALL", { locationFilter = "ALL" })
                    locations.forEach { loc -> FilterPill(loc, locationFilter == loc, { locationFilter = loc }) }
                }
            }
        }

        if (loading) {
            item { Box(Modifier.fillMaxWidth().height(100.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() } }
        } else if (filteredDonors.isEmpty()) {
            item {
                EmptyStateCard(
                    icon = Icons.Outlined.Bloodtype,
                    title = if (bloodDonors.isEmpty()) "No donors added yet" else "No donors found",
                    subtitle = if (bloodDonors.isEmpty()) "Verified donor entries will appear here once added." else "Try another blood group or location.",
                )
            }
        } else {
            itemsIndexed(filteredDonors) { _, donor ->
                val coralAccent = if (darkMode) BtecColors.DarkCoralAccent else Color(0xFFE11D48)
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
                                .size(48.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(coralAccent.copy(alpha = 0.14f)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(donor.bloodGroup, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, color = coralAccent)
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(donor.name, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text(
                                "${donor.department} • Batch ${donor.batch} • ${donor.location}",
                                fontSize = 11.5.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Box(
                                    modifier = Modifier.size(7.dp).clip(CircleShape)
                                        .background(if (donor.available) BtecColors.Success else MaterialTheme.colorScheme.onSurfaceVariant),
                                )
                                Text(donor.contactNumber, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
                            }
                        }
                        FilledTonalButton(
                            onClick = { onCallDonor(donor.contactNumber) },
                            shape = CircleShape,
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        ) {
                            Icon(Icons.Filled.Call, contentDescription = "Call", modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Call", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(10.dp)) }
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
        item {
            SegmentedSelector(
                options = DEPT_ORDER.map { it to it },
                selected = selectedDept,
                onSelect = onSelectDept,
            )
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(deptFullName, fontSize = 18.sp, fontWeight = FontWeight.ExtraBold)
                Text(
                    "Tap any Term button to read its PDF right inside the app",
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (loading) {
            item { Box(Modifier.fillMaxWidth().height(120.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() } }
        } else if (deptItems.isEmpty()) {
            item {
                EmptyStateCard(
                    icon = Icons.AutoMirrored.Outlined.MenuBook,
                    title = "No syllabus added yet",
                    subtitle = "Level & term syllabus PDFs will appear here.",
                )
            }
        } else {
            itemsIndexed((1..4).toList()) { _, level ->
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
                                Surface(
                                    onClick = { if (item != null) onOpenSyllabusPdf(item) },
                                    enabled = item != null,
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (item != null) accentBg else MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, if (item != null) accentBorder else MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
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
                                                tint = accentFg,
                                                modifier = Modifier.size(18.dp),
                                            )
                                            Text(
                                                "Term ${if (term == 1) "I" else "II"}",
                                                fontSize = 13.5.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.onSurface,
                                            )
                                        }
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
        item { Spacer(Modifier.height(10.dp)) }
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
        item {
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
            item {
                EmptyStateCard(
                    icon = Icons.Filled.TaskAlt,
                    title = "All caught up",
                    subtitle = "No pending submissions waiting for review.",
                )
            }
        } else {
            itemsIndexed(resList) { _, item ->
                PendingCard(
                    meta = "${item.subjectCode} • ${item.category}",
                    title = item.title,
                    url = item.url,
                    submittedBy = item.submittedBy,
                    amberAccent = amberAccent,
                    onOpenUrl = { onOpenUrl(item.url) },
                    onApprove = { onApproveResource(item.id) },
                    onReject = { onRejectResource(item.id) },
                )
            }
            itemsIndexed(labList) { _, item ->
                PendingCard(
                    meta = "${item.subjectCode} • Lab Report",
                    title = item.title,
                    url = item.url,
                    submittedBy = null,
                    amberAccent = amberAccent,
                    onOpenUrl = { onOpenUrl(item.url) },
                    onApprove = { onApproveLab(item.id) },
                    onReject = { onRejectLab(item.id) },
                )
            }
        }
        item { Spacer(Modifier.height(10.dp)) }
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
                    Text(meta, fontFamily = FontFamily.Monospace, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
                    Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp, modifier = Modifier.padding(top = 2.dp))
                }
                Surface(shape = CircleShape, color = amberAccent.copy(alpha = 0.16f)) {
                    Text("pending", fontFamily = FontFamily.Monospace, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = amberAccent, modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
                }
            }
            TextButton(onClick = onOpenUrl, contentPadding = PaddingValues(0.dp)) {
                Icon(Icons.Outlined.Link, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(compactUrl(url), fontFamily = FontFamily.Monospace, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (!submittedBy.isNullOrBlank()) {
                Text("Submitted by: $submittedBy", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                ) {
                    Text("Reject", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
                Button(onClick = onApprove, shape = RoundedCornerShape(12.dp)) {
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
    onBrowseNotes: () -> Unit,
) {
    val q = searchQuery.trim().lowercase()
    val filtered = remember(pinnedPdfs, q) {
        if (q.isEmpty()) pinnedPdfs
        else pinnedPdfs.filter {
            it.title.lowercase().contains(q) ||
                it.subjectCode.lowercase().contains(q) ||
                it.category.lowercase().contains(q)
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Pinned & Saved", fontSize = 18.sp, fontWeight = FontWeight.Bold)
                    Text(
                        "${pinnedPdfs.size} favourite PDF${if (pinnedPdfs.size == 1) "" else "s"} ready for quick access",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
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
                item {
                    Button(
                        onClick = onBrowseNotes,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Outlined.FolderOpen, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Browse Notes", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        } else {
            itemsIndexed(filtered, key = { _, item -> item.url }) { idx, item ->
                val (bg, fg, border) = BtecColors.notePastel(idx, darkMode)
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    PastelResourceCard(
                        title = item.title,
                        description = "",
                        subjectCode = item.subjectCode,
                        platform = item.platform,
                        uploadDate = item.viewedAt,
                        category = item.category,
                        bgColor = bg,
                        fgColor = fg,
                        borderColor = border,
                        onClick = { onOpenPinned(item) },
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
                        horizontalArrangement = Arrangement.End,
                    ) {
                        TextButton(
                            onClick = { onUnpin(item.url) },
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                            modifier = Modifier.height(28.dp),
                        ) {
                            Icon(Icons.Filled.PushPin, null, modifier = Modifier.size(14.dp), tint = MaterialTheme.colorScheme.primary)
                            Spacer(Modifier.width(4.dp))
                            Text("Unpin", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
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
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(18.dp),
        color = bg,
        border = BorderStroke(1.dp, border),
        modifier = modifier.heightIn(min = 112.dp),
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
) {
    var deptFilter by remember { mutableStateOf("ALL") }
    var levelFilter by remember { mutableIntStateOf(0) }
    val q = searchQuery.trim().lowercase()

    val items = remember(resources, deptFilter, levelFilter, q) {
        resources
            .filter { it.category == "Previous Questions" || it.category == "Suggestions" }
            .filter { deptFilter == "ALL" || it.department == deptFilter }
            .filter { levelFilter == 0 || it.level == levelFilter }
            .filter {
                q.isEmpty() ||
                    "${it.title} ${it.subjectCode} ${it.department} ${it.category} ${it.description}"
                        .lowercase()
                        .contains(q)
            }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                (listOf("ALL") + DEPT_ORDER).forEach { dept ->
                    FilterChip(
                        selected = deptFilter == dept,
                        onClick = { deptFilter = dept },
                        label = { Text(if (dept == "ALL") "All Depts" else dept, fontSize = 12.sp) },
                    )
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf(0, 1, 2, 3, 4).forEach { lvl ->
                    FilterChip(
                        selected = levelFilter == lvl,
                        onClick = { levelFilter = lvl },
                        label = { Text(if (lvl == 0) "All Levels" else "L$lvl", fontSize = 12.sp) },
                    )
                }
            }
        }

        if (items.isEmpty()) {
            item {
                EmptyStateCard(
                    icon = Icons.Outlined.Quiz,
                    title = "No question papers found",
                    subtitle = "Try changing the department or level filter, or submit a past exam PDF.",
                )
            }
            item {
                Button(
                    onClick = onSubmitPdf,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Icon(Icons.Outlined.UploadFile, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Submit PDF", fontWeight = FontWeight.SemiBold)
                }
            }
        } else {
            itemsIndexed(items, key = { _, it -> it.id }) { _, item ->
                Surface(
                    onClick = { onOpenUrl(item.url) },
                    shape = RoundedCornerShape(16.dp),
                    color = if (darkMode) Color(0xFF111111) else Color.White,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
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
                                )
                                Text(
                                    text = "L${item.level}-T${item.term}",
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 9.sp,
                                    color = if (darkMode) Color(0xFF86EFAC) else Color(0xFF15803D),
                                )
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
                            Text(
                                text = "${item.subjectCode} • ${item.category}",
                                fontSize = 11.5.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Surface(
                            shape = CircleShape,
                            color = if (darkMode) Color(0xFF172554) else Color(0xFFDBEAFE),
                        ) {
                            Text(
                                text = if (item.platform == "Telegram") "TG" else "PDF",
                                fontFamily = FontFamily.Monospace,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (darkMode) Color(0xFF93C5FD) else Color(0xFF1D4ED8),
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}

