package bd.edu.btec.notebook.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.RestoreFromTrash
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import bd.edu.btec.notebook.data.*
import bd.edu.btec.notebook.ui.theme.BtecColors
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

private enum class AdminSection(val label: String) {
    OVERVIEW("Overview"),
    PENDING("Pending"),
    REPORTS("Reports"),
    RESOURCES("Resources"),
    SYLLABUS("Syllabus"),
    SUBJECTS("Subjects"),
    DONORS("Donors"),
    TRASH("Trash"),
}

@Composable
fun AdminPanelScreen(
    departmentsCount: Int,
    subjects: List<Subject>,
    resources: List<ResourceItem>,
    pendingResources: List<ResourceItem>,
    pendingLabs: List<LabReportItem>,
    pdfReports: List<PdfReportItem> = emptyList(),
    trashItems: List<TrashItem> = emptyList(),
    syllabus: List<SyllabusItem>,
    bloodDonors: List<BloodDonor>,
    searchQuery: String,
    darkMode: Boolean,
    onOpenUrl: (String) -> Unit,
    onApproveResource: (String) -> Unit,
    onRejectResource: (String) -> Unit,
    onApproveLab: (String) -> Unit,
    onRejectLab: (String) -> Unit,
    onApproveReport: (PdfReportItem) -> Unit = {},
    onRejectReport: (String) -> Unit = {},
    onRestoreTrash: (TrashItem) -> Unit = {},
    onDeleteTrashForever: (String) -> Unit = {},
    onCleanExpiredTrash: () -> Unit = {},
    onCreateResource: suspend (Subject, String, String, String, String) -> Unit,
    onUpdateResource: suspend (ResourceItem, String, String, String, String, String, Int, Int, String) -> Unit,
    onDeleteResource: (String) -> Unit,
    onCreateSyllabus: suspend (String, Int, Int, String, String, String, String) -> Unit,
    onUpdateSyllabus: suspend (String, String, Int, Int, String, String, String, String) -> Unit,
    onDeleteSyllabus: (String) -> Unit,
    onCreateSubject: suspend (String, String, String, Int, Int, Boolean) -> Unit,
    onUpdateSubject: suspend (String, String, String, String, Int, Int, Boolean) -> Unit,
    onDeleteSubject: (String) -> Unit,
    onCreateDonor: suspend (String, String, String, String, String, Int, Boolean) -> Unit,
    onUpdateDonor: suspend (String, String, String, String, String, String, Int, Boolean) -> Unit,
    onDeleteDonor: (String) -> Unit,
) {
    var section by remember {
        mutableStateOf(
            when {
                pendingResources.isNotEmpty() || pendingLabs.isNotEmpty() -> AdminSection.PENDING
                pdfReports.isNotEmpty() -> AdminSection.REPORTS
                else -> AdminSection.OVERVIEW
            }
        )
    }
    var filterDept by remember { mutableStateOf("ALL") }

    var showResourceDialog by remember { mutableStateOf(false) }
    var editingResource by remember { mutableStateOf<ResourceItem?>(null) }

    var showSyllabusDialog by remember { mutableStateOf(false) }
    var editingSyllabus by remember { mutableStateOf<SyllabusItem?>(null) }

    var showSubjectDialog by remember { mutableStateOf(false) }
    var editingSubject by remember { mutableStateOf<Subject?>(null) }

    var showDonorDialog by remember { mutableStateOf(false) }
    var editingDonor by remember { mutableStateOf<BloodDonor?>(null) }

    var busyPendingId by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(pendingResources, pendingLabs) { busyPendingId = null }
    LaunchedEffect(busyPendingId) {
        if (busyPendingId != null) {
            kotlinx.coroutines.delay(5000)
            busyPendingId = null
        }
    }

    var busyReportId by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(pdfReports) { busyReportId = null }
    LaunchedEffect(busyReportId) {
        if (busyReportId != null) {
            kotlinx.coroutines.delay(5000)
            busyReportId = null
        }
    }

    var busyTrashId by remember { mutableStateOf<String?>(null) }
    var cleaningTrash by remember { mutableStateOf(false) }
    LaunchedEffect(trashItems) {
        busyTrashId = null
        cleaningTrash = false
    }
    LaunchedEffect(busyTrashId) {
        if (busyTrashId != null) {
            kotlinx.coroutines.delay(5000)
            busyTrashId = null
        }
    }
    LaunchedEffect(cleaningTrash) {
        if (cleaningTrash) {
            kotlinx.coroutines.delay(5000)
            cleaningTrash = false
        }
    }

    var confirmDeleteTitle by remember { mutableStateOf<String?>(null) }
    var confirmDeleteAction by remember { mutableStateOf<(() -> Unit)?>(null) }

    val q = searchQuery.trim().lowercase()
    val filteredReports = remember(pdfReports, q) {
        if (q.isEmpty()) pdfReports
        else pdfReports.filter {
            "${it.resourceTitle} ${it.currentSubjectCode} ${it.suggestedSubjectCode.orEmpty()} ${it.suggestedTitle} ${it.reason} ${it.reportedBy}".lowercase().contains(q)
        }
    }
    val filteredTrash = remember(trashItems, q) {
        if (q.isEmpty()) trashItems
        else trashItems.filter {
            "${it.title} ${it.originalCollection} ${it.deletedBy}".lowercase().contains(q)
        }
    }
    val expiredTrashCount = remember(trashItems) {
        val now = System.currentTimeMillis()
        trashItems.count { (parseIsoMillis(it.expiresAt) ?: Long.MAX_VALUE) <= now }
    }
    val totalPending = pendingResources.size + pendingLabs.size
    val amberAccent = if (darkMode) BtecColors.DarkAmberAccent else Color(0xFFB45309)
    val mintAccent = if (darkMode) BtecColors.DarkMintAccent else Color(0xFF059669)
    val roseAccent = if (darkMode) BtecColors.DarkCoralAccent else Color(0xFFE11D48)
    val blueAccent = if (darkMode) BtecColors.DarkBlueAccent else Color(0xFF2563EB)

    val filteredPendingRes = remember(pendingResources, q) {
        if (q.isEmpty()) pendingResources
        else pendingResources.filter {
            "${it.title} ${it.subjectCode} ${it.category} ${it.submittedBy} ${it.url}".lowercase().contains(q)
        }
    }
    val filteredPendingLabs = remember(pendingLabs, q) {
        if (q.isEmpty()) pendingLabs
        else pendingLabs.filter { "${it.title} ${it.subjectCode} ${it.url}".lowercase().contains(q) }
    }
    val filteredResources = remember(resources, filterDept, q) {
        resources.filter { r ->
            (filterDept == "ALL" || r.department == filterDept) &&
                (q.isEmpty() || "${r.title} ${r.subjectCode} ${r.category} ${r.department}".lowercase().contains(q))
        }.sortedByDescending { it.uploadDate }
    }
    val filteredSyllabus = remember(syllabus, filterDept, q) {
        syllabus.filter { s ->
            (filterDept == "ALL" || s.department == filterDept) &&
                (q.isEmpty() || "${s.title} ${s.subjectCode} ${s.subjectName} ${s.department}".lowercase().contains(q))
        }.sortedBy { "${it.department}-${it.level}-${it.term}" }
    }
    val filteredSubjects = remember(subjects, filterDept, q) {
        subjects.filter { s ->
            (filterDept == "ALL" || s.department == filterDept) &&
                (q.isEmpty() || "${s.code} ${s.name} ${s.department}".lowercase().contains(q))
        }.sortedBy { it.code }
    }
    val filteredDonors = remember(bloodDonors, filterDept, q) {
        bloodDonors.filter { d ->
            (filterDept == "ALL" || d.department == filterDept) &&
                (q.isEmpty() || "${d.name} ${d.bloodGroup} ${d.location} ${d.contactNumber}".lowercase().contains(q))
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        // Horizontal section pills
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            AdminSection.entries.forEach { tab ->
                val selected = section == tab
                val label = when {
                    tab == AdminSection.PENDING && totalPending > 0 -> "${tab.label} ($totalPending)"
                    tab == AdminSection.REPORTS && pdfReports.isNotEmpty() -> "${tab.label} (${pdfReports.size})"
                    tab == AdminSection.TRASH && trashItems.isNotEmpty() -> "${tab.label} (${trashItems.size})"
                    else -> tab.label
                }
                FilterChip(
                    selected = selected,
                    onClick = { section = tab },
                    label = {
                        Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                    },
                    shape = CircleShape,
                )
            }
        }

        // Optional dept filter + Add button row
        if (section != AdminSection.OVERVIEW && section != AdminSection.PENDING && section != AdminSection.REPORTS && section != AdminSection.TRASH) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    (listOf("ALL") + DEPT_ORDER).forEach { dept ->
                        FilterChip(
                            selected = filterDept == dept,
                            onClick = { filterDept = dept },
                            label = { Text(if (dept == "ALL") "All" else dept, fontSize = 11.sp) },
                            shape = CircleShape,
                        )
                    }
                }
                Spacer(Modifier.width(8.dp))
                FilledTonalButton(
                    onClick = {
                        when (section) {
                            AdminSection.RESOURCES -> { editingResource = null; showResourceDialog = true }
                            AdminSection.SYLLABUS -> { editingSyllabus = null; showSyllabusDialog = true }
                            AdminSection.SUBJECTS -> { editingSubject = null; showSubjectDialog = true }
                            AdminSection.DONORS -> { editingDonor = null; showDonorDialog = true }
                            else -> Unit
                        }
                    },
                    shape = RoundedCornerShape(12.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Add", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        AnimatedContent(
            targetState = section,
            transitionSpec = { BtecMotion.screenEnter togetherWith BtecMotion.screenExit },
            label = "adminSection",
            modifier = Modifier.fillMaxSize(),
        ) { activeSection ->
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                when (activeSection) {
                    AdminSection.OVERVIEW -> {
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                AdminStatBox(Modifier.weight(1f), "Pending", totalPending, Icons.Filled.PendingActions, amberAccent) {
                                    section = AdminSection.PENDING
                                }
                                AdminStatBox(Modifier.weight(1f), "Resources", resources.size, Icons.Filled.FolderOpen, MaterialTheme.colorScheme.primary) {
                                    section = AdminSection.RESOURCES
                                }
                            }
                        }
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                AdminStatBox(Modifier.weight(1f), "Subjects", subjects.size, Icons.AutoMirrored.Filled.MenuBook, MaterialTheme.colorScheme.secondary) {
                                    section = AdminSection.SUBJECTS
                                }
                                AdminStatBox(Modifier.weight(1f), "Syllabus", syllabus.size, Icons.AutoMirrored.Filled.Assignment, mintAccent) {
                                    section = AdminSection.SYLLABUS
                                }
                            }
                        }
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                AdminStatBox(Modifier.weight(1f), "Reports", pdfReports.size, Icons.Outlined.Flag, amberAccent) {
                                    section = AdminSection.REPORTS
                                }
                                AdminStatBox(Modifier.weight(1f), "Trash", trashItems.size, Icons.Outlined.Delete, MaterialTheme.colorScheme.onSurfaceVariant) {
                                    section = AdminSection.TRASH
                                }
                            }
                        }
                        item {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                AdminStatBox(Modifier.weight(1f), "Donors", bloodDonors.size, Icons.Filled.Bloodtype, roseAccent) {
                                    section = AdminSection.DONORS
                                }
                                AdminStatBox(Modifier.weight(1f), "Depts", departmentsCount, Icons.Filled.School, MaterialTheme.colorScheme.onSurfaceVariant) {}
                            }
                        }
                        item {
                            val resBtnIx = rememberBtecInteraction()
                            val sylBtnIx = rememberBtecInteraction()
                            val subBtnIx = rememberBtecInteraction()
                            val donBtnIx = rememberBtecInteraction()
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Text("Quick Actions", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(
                                            modifier = Modifier.weight(1f).pressScale(resBtnIx),
                                            interactionSource = resBtnIx,
                                            onClick = { editingResource = null; showResourceDialog = true },
                                            shape = RoundedCornerShape(12.dp),
                                        ) {
                                            Text("+ Resource", fontSize = 12.sp)
                                        }
                                        OutlinedButton(
                                            modifier = Modifier.weight(1f).pressScale(sylBtnIx),
                                            interactionSource = sylBtnIx,
                                            onClick = { editingSyllabus = null; showSyllabusDialog = true },
                                            shape = RoundedCornerShape(12.dp),
                                        ) {
                                            Text("+ Syllabus", fontSize = 12.sp)
                                        }
                                    }
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedButton(
                                            modifier = Modifier.weight(1f).pressScale(subBtnIx),
                                            interactionSource = subBtnIx,
                                            onClick = { editingSubject = null; showSubjectDialog = true },
                                            shape = RoundedCornerShape(12.dp),
                                        ) {
                                            Text("+ Subject", fontSize = 12.sp)
                                        }
                                        OutlinedButton(
                                            modifier = Modifier.weight(1f).pressScale(donBtnIx),
                                            interactionSource = donBtnIx,
                                            onClick = { editingDonor = null; showDonorDialog = true },
                                            shape = RoundedCornerShape(12.dp),
                                        ) {
                                            Text("+ Donor", fontSize = 12.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    AdminSection.PENDING -> {
                        val count = filteredPendingRes.size + filteredPendingLabs.size
                        if (count == 0) {
                            item {
                                EmptyStateCard(
                                    icon = Icons.Filled.TaskAlt,
                                    title = "All caught up",
                                    subtitle = "No pending submissions waiting for review.",
                                )
                            }
                        } else {
                            itemsIndexed(filteredPendingRes, key = { _, item -> "res_${item.id}" }) { _, item ->
                                val itemKey = "res:${item.id}"
                                val isBusy = busyPendingId == itemKey
                                AdminPendingCard(
                                    meta = "${item.subjectCode} • ${formatCategoryLabel(item.category)}",
                                    title = item.title,
                                    url = item.url,
                                    submittedBy = item.submittedBy,
                                    amberAccent = amberAccent,
                                    busy = isBusy,
                                    onOpenUrl = { onOpenUrl(item.url) },
                                    onApprove = {
                                        if (busyPendingId == null) {
                                            busyPendingId = itemKey
                                            onApproveResource(item.id)
                                        }
                                    },
                                    onReject = {
                                        if (busyPendingId == null) {
                                            busyPendingId = itemKey
                                            onRejectResource(item.id)
                                        }
                                    },
                                )
                            }
                            itemsIndexed(filteredPendingLabs, key = { _, item -> "lab_${item.id}" }) { _, item ->
                                val itemKey = "lab:${item.id}"
                                val isBusy = busyPendingId == itemKey
                                AdminPendingCard(
                                    meta = "${item.subjectCode} • Lab Report",
                                    title = item.title,
                                    url = item.url,
                                    submittedBy = null,
                                    amberAccent = amberAccent,
                                    busy = isBusy,
                                    onOpenUrl = { onOpenUrl(item.url) },
                                    onApprove = {
                                        if (busyPendingId == null) {
                                            busyPendingId = itemKey
                                            onApproveLab(item.id)
                                        }
                                    },
                                    onReject = {
                                        if (busyPendingId == null) {
                                            busyPendingId = itemKey
                                            onRejectLab(item.id)
                                        }
                                    },
                                )
                            }
                        }
                    }

                    AdminSection.REPORTS -> {
                        item {
                            Text(
                                "${filteredReports.size} pending report(s) — changes apply only when approved.",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (filteredReports.isEmpty()) {
                            item {
                                EmptyStateCard(
                                    icon = Icons.Filled.TaskAlt,
                                    title = "No pending reports",
                                    subtitle = "User-reported PDF edits, moves, or removals will appear here.",
                                )
                            }
                        } else {
                            itemsIndexed(filteredReports, key = { _, r -> r.id }) { _, report ->
                                val actionLabel = when (report.action) {
                                    "remove" -> "Remove PDF"
                                    "rename" -> "Change Name"
                                    else -> "Move / Subject"
                                }
                                val badgeColor = when (report.action) {
                                    "remove" -> roseAccent
                                    "rename" -> blueAccent
                                    else -> amberAccent
                                }
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Surface(
                                                shape = CircleShape,
                                                color = badgeColor.copy(alpha = 0.16f),
                                            ) {
                                                Text(
                                                    actionLabel,
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = badgeColor,
                                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                                                )
                                            }
                                            Text(
                                                formatDisplayDate(report.createdAt),
                                                fontFamily = FontFamily.Monospace,
                                                fontSize = 10.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                        }
                                        Text(
                                            report.resourceTitle,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp,
                                        )
                                        Text(
                                            "Current: ${report.currentDepartment} L${report.currentLevel}T${report.currentTerm} • ${report.currentSubjectCode} • ${formatCategoryLabel(report.currentCategory)}",
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 10.5.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        if (report.action == "rename" && report.suggestedTitle.isNotBlank()) {
                                            Text(
                                                "New name → ${report.suggestedTitle}",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = MaterialTheme.colorScheme.primary,
                                            )
                                        } else if (report.action == "move") {
                                            Text(
                                                "Move to → ${report.suggestedDepartment ?: report.currentDepartment} L${report.suggestedLevel ?: report.currentLevel}T${report.suggestedTerm ?: report.currentTerm} • ${report.suggestedSubjectCode ?: report.currentSubjectCode} • ${formatCategoryLabel(report.suggestedCategory ?: report.currentCategory)}",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = MaterialTheme.colorScheme.primary,
                                            )
                                        }
                                        if (report.reason.isNotBlank()) {
                                            Text(
                                                "Reason: ${report.reason}",
                                                fontSize = 12.sp,
                                                color = MaterialTheme.colorScheme.onSurface,
                                            )
                                        }
                                        Text(
                                            "Reported by: ${report.reportedBy}",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            TextButton(
                                                onClick = { onOpenUrl(report.resourceUrl) },
                                                contentPadding = PaddingValues(horizontal = 6.dp),
                                            ) {
                                                Icon(Icons.Outlined.Link, null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("Open", fontSize = 12.sp)
                                            }
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                val reportBusy = busyReportId == report.id
                                                OutlinedButton(
                                                    enabled = !reportBusy,
                                                    onClick = {
                                                        if (busyReportId == null) {
                                                            busyReportId = report.id
                                                            onRejectReport(report.id)
                                                        }
                                                    },
                                                    shape = RoundedCornerShape(10.dp),
                                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                                ) {
                                                    Text(if (reportBusy) "..." else "Dismiss", fontSize = 12.sp)
                                                }
                                                Button(
                                                    enabled = !reportBusy,
                                                    onClick = {
                                                        if (busyReportId == null) {
                                                            busyReportId = report.id
                                                            onApproveReport(report)
                                                        }
                                                    },
                                                    shape = RoundedCornerShape(10.dp),
                                                    colors = if (report.action == "remove") {
                                                        ButtonDefaults.buttonColors(
                                                            containerColor = Color(0xFFE11D48),
                                                            contentColor = Color.White,
                                                        )
                                                    } else {
                                                        ButtonDefaults.buttonColors()
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                                ) {
                                                    Text(if (reportBusy) "..." else "Approve", fontSize = 12.sp)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    AdminSection.RESOURCES -> {
                        item {
                            Text(
                                "${filteredResources.size} of ${resources.size} approved resources",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        itemsIndexed(filteredResources, key = { _, item -> item.id }) { _, item ->
                            AdminItemCard(
                                meta = "${item.subjectCode} • ${item.department} L${item.level}T${item.term} • ${item.platform}",
                                title = item.title,
                                subtitle = "${formatCategoryLabel(item.category)} • ${formatDisplayDate(item.uploadDate)}",
                                onOpen = { onOpenUrl(item.url) },
                                onEdit = { editingResource = item; showResourceDialog = true },
                                onDelete = {
                                    confirmDeleteTitle = item.title
                                    confirmDeleteAction = { onDeleteResource(item.id) }
                                },
                            )
                        }
                    }

                    AdminSection.SYLLABUS -> {
                        item {
                            Text(
                                "${filteredSyllabus.size} syllabus PDFs",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        itemsIndexed(filteredSyllabus, key = { _, item -> item.id }) { _, item ->
                            AdminItemCard(
                                meta = "${item.department} • Level ${item.level} Term ${item.term}",
                                title = item.title,
                                subtitle = "${item.subjectCode} — ${item.subjectName}",
                                onOpen = { onOpenUrl(item.url) },
                                onEdit = { editingSyllabus = item; showSyllabusDialog = true },
                                onDelete = {
                                    confirmDeleteTitle = item.title
                                    confirmDeleteAction = { onDeleteSyllabus(item.id) }
                                },
                            )
                        }
                    }

                    AdminSection.SUBJECTS -> {
                        item {
                            Text(
                                "${filteredSubjects.size} subjects",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        itemsIndexed(filteredSubjects, key = { _, item -> item.id }) { _, item ->
                            val files = resources.count { it.subjectCode == item.code && it.department == item.department }
                            AdminItemCard(
                                meta = "${item.code} • ${item.department} L${item.level}T${item.term}" + if (item.isPractical) " • Lab" else "",
                                title = item.name,
                                subtitle = "$files linked file(s)",
                                onOpen = null,
                                onEdit = { editingSubject = item; showSubjectDialog = true },
                                onDelete = {
                                    confirmDeleteTitle = "${item.code} ${item.name}"
                                    confirmDeleteAction = { onDeleteSubject(item.id) }
                                },
                            )
                        }
                    }

                    AdminSection.DONORS -> {
                        item {
                            Text(
                                "${filteredDonors.size} blood donors (public directory stays read-only)",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (filteredDonors.isEmpty()) {
                            item {
                                EmptyStateCard(
                                    icon = Icons.Filled.Bloodtype,
                                    title = "No blood donors yet",
                                    subtitle = "Tap Add to insert verified donors into Firestore.",
                                )
                            }
                        } else {
                            itemsIndexed(filteredDonors, key = { _, d -> d.id }) { _, d ->
                                AdminItemCard(
                                    meta = "${d.bloodGroup} • ${d.department} Batch ${d.batch} • " + if (d.available) "Available" else "Unavailable",
                                    title = d.name,
                                    subtitle = "${d.contactNumber} • ${d.location}",
                                    onOpen = null,
                                    onEdit = { editingDonor = d; showDonorDialog = true },
                                    onDelete = {
                                        confirmDeleteTitle = d.name
                                        confirmDeleteAction = { onDeleteDonor(d.id) }
                                    },
                                )
                            }
                        }
                    }

                    AdminSection.TRASH -> {
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    "${filteredTrash.size} item(s) — auto-recovery for 30 days",
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                if (expiredTrashCount > 0) {
                                    TextButton(
                                        enabled = !cleaningTrash,
                                        onClick = {
                                            if (!cleaningTrash) {
                                                cleaningTrash = true
                                                onCleanExpiredTrash()
                                            }
                                        },
                                    ) {
                                        Text(
                                            if (cleaningTrash) "Cleaning..." else "Clean ($expiredTrashCount)",
                                            fontSize = 12.sp,
                                            color = MaterialTheme.colorScheme.error,
                                        )
                                    }
                                }
                            }
                        }
                        if (filteredTrash.isEmpty()) {
                            item {
                                EmptyStateCard(
                                    icon = Icons.Outlined.Delete,
                                    title = "Trash is empty",
                                    subtitle = "Deleted items stay here for 30 days so you can restore them anytime.",
                                )
                            }
                        } else {
                            itemsIndexed(filteredTrash, key = { _, t -> t.id }) { _, trash ->
                                val trashBusy = busyTrashId == trash.id
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Text(
                                            "${trash.originalCollection} • deleted ${formatDisplayDate(trash.deletedAt)}",
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 10.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        Text(trash.title, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                        Text(
                                            "By ${trash.deletedBy} • expires ${formatDisplayDate(trash.expiresAt)}",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                                        ) {
                                            TextButton(
                                                enabled = !trashBusy,
                                                onClick = {
                                                    confirmDeleteTitle = trash.title
                                                    confirmDeleteAction = {
                                                        busyTrashId = trash.id
                                                        onDeleteTrashForever(trash.id)
                                                    }
                                                },
                                            ) {
                                                Text("Delete Forever", fontSize = 12.sp, color = MaterialTheme.colorScheme.error)
                                            }
                                            FilledTonalButton(
                                                enabled = !trashBusy,
                                                onClick = {
                                                    if (busyTrashId == null) {
                                                        busyTrashId = trash.id
                                                        onRestoreTrash(trash)
                                                    }
                                                },
                                                shape = RoundedCornerShape(10.dp),
                                            ) {
                                                Icon(Icons.Outlined.RestoreFromTrash, null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text(if (trashBusy) "..." else "Restore", fontSize = 12.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                item { Spacer(Modifier.height(14.dp)) }
            }
        }
    }

    // Confirm Delete Dialog
    if (confirmDeleteTitle != null && confirmDeleteAction != null) {
        AlertDialog(
            onDismissRequest = { confirmDeleteTitle = null; confirmDeleteAction = null },
            title = { Text("Confirm Delete", fontWeight = FontWeight.Bold) },
            text = { Text("Delete \"$confirmDeleteTitle\"? This cannot be undone.") },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    onClick = {
                        val action = confirmDeleteAction
                        confirmDeleteTitle = null
                        confirmDeleteAction = null
                        action?.invoke()
                    },
                ) { Text("Delete") }
            },
            dismissButton = {
                TextButton(onClick = { confirmDeleteTitle = null; confirmDeleteAction = null }) {
                    Text("Cancel")
                }
            },
        )
    }

    // Resource Add/Edit Dialog
    if (showResourceDialog) {
        AdminResourceDialog(
            subjects = subjects,
            editing = editingResource,
            onDismiss = { showResourceDialog = false; editingResource = null },
            onSave = { subj, title, url, cat, desc ->
                if (editingResource != null) {
                    onUpdateResource(editingResource!!, title, url, cat, desc, subj.department, subj.level, subj.term, subj.code)
                } else {
                    onCreateResource(subj, title, url, cat, desc)
                }
            },
        )
    }

    // Syllabus Add/Edit Dialog
    if (showSyllabusDialog) {
        AdminSyllabusDialog(
            editing = editingSyllabus,
            onDismiss = { showSyllabusDialog = false; editingSyllabus = null },
            onSave = { dept, lvl, term, code, subjName, title, url ->
                if (editingSyllabus != null) {
                    onUpdateSyllabus(editingSyllabus!!.id, dept, lvl, term, code, subjName, title, url)
                } else {
                    onCreateSyllabus(dept, lvl, term, code, subjName, title, url)
                }
            },
        )
    }

    // Subject Add/Edit Dialog
    if (showSubjectDialog) {
        AdminSubjectDialog(
            editing = editingSubject,
            onDismiss = { showSubjectDialog = false; editingSubject = null },
            onSave = { code, name, dept, lvl, term, practical ->
                if (editingSubject != null) {
                    onUpdateSubject(editingSubject!!.id, code, name, dept, lvl, term, practical)
                } else {
                    onCreateSubject(code, name, dept, lvl, term, practical)
                }
            },
        )
    }

    // Donor Add/Edit Dialog
    if (showDonorDialog) {
        AdminDonorDialog(
            editing = editingDonor,
            onDismiss = { showDonorDialog = false; editingDonor = null },
            onSave = { name, bg, phone, loc, dept, batch, avail ->
                if (editingDonor != null) {
                    onUpdateDonor(editingDonor!!.id, name, bg, phone, loc, dept, batch, avail)
                } else {
                    onCreateDonor(name, bg, phone, loc, dept, batch, avail)
                }
            },
        )
    }
}

@Composable
private fun AdminStatBox(
    modifier: Modifier,
    label: String,
    count: Int,
    icon: ImageVector,
    accent: Color,
    onClick: () -> Unit,
) {
    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onClick,
        interactionSource = interaction,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.pressScale(interaction),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(22.dp))
            Text(count.toString(), fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(label, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun AdminPendingCard(
    meta: String,
    title: String,
    url: String,
    submittedBy: String?,
    amberAccent: Color,
    busy: Boolean = false,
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
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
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
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                FilledTonalButton(
                    enabled = !busy,
                    onClick = onReject,
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    ),
                    shape = RoundedCornerShape(12.dp),
                ) { Text(if (busy) "..." else "Reject", fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }
                Button(enabled = !busy, onClick = onApprove, shape = RoundedCornerShape(12.dp)) {
                    Text(if (busy) "..." else "Approve", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun AdminItemCard(
    meta: String,
    title: String,
    subtitle: String,
    onOpen: (() -> Unit)?,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onOpen ?: onEdit,
        interactionSource = interaction,
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth().pressScale(interaction),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(meta, fontFamily = FontFamily.Monospace, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary)
            Text(title, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(subtitle, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (onOpen != null) {
                    TextButton(onClick = onOpen, contentPadding = PaddingValues(0.dp)) {
                        Text("Open Link", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                } else {
                    Spacer(Modifier.width(1.dp))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(onClick = onEdit, modifier = Modifier.size(34.dp)) {
                        Icon(Icons.Outlined.Edit, contentDescription = "Edit", modifier = Modifier.size(18.dp))
                    }
                    IconButton(onClick = onDelete, modifier = Modifier.size(34.dp)) {
                        Icon(Icons.Outlined.Delete, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun AdminResourceDialog(
    subjects: List<Subject>,
    editing: ResourceItem?,
    onDismiss: () -> Unit,
    onSave: suspend (Subject, String, String, String, String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var dept by remember { mutableStateOf(editing?.department ?: "AE") }
    var level by remember { mutableIntStateOf(editing?.level ?: 1) }
    var term by remember { mutableIntStateOf(editing?.term ?: 1) }
    var selectedCode by remember { mutableStateOf(editing?.subjectCode.orEmpty()) }
    var title by remember { mutableStateOf(editing?.title.orEmpty()) }
    var url by remember { mutableStateOf(editing?.url.orEmpty()) }
    var category by remember { mutableStateOf(editing?.category ?: "Class Notes") }
    var description by remember { mutableStateOf(editing?.description.orEmpty()) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val matchingSubjects = remember(subjects, dept, level, term) {
        subjects.filter { it.department == dept && it.level == level && it.term == term }.sortedBy { it.code }
    }
    val activeSubject = matchingSubjects.firstOrNull { it.code == selectedCode }
        ?: if (editing != null && selectedCode == editing.subjectCode) {
            Subject(
                id = "",
                code = editing.subjectCode,
                name = "${editing.subjectCode} (current)",
                department = dept,
                level = level,
                term = term,
            )
        } else {
            matchingSubjects.firstOrNull()
        }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(if (editing != null) "Edit Resource" else "Publish Resource", fontWeight = FontWeight.Bold) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                DeptLevelTermSelector(dept, { dept = it; selectedCode = "" }, level, { level = it; selectedCode = "" }, term, { term = it; selectedCode = "" })
                if (matchingSubjects.isNotEmpty()) {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        matchingSubjects.forEach { subj ->
                            FilterChip(
                                selected = activeSubject?.code == subj.code,
                                onClick = { selectedCode = subj.code },
                                label = { Text(subj.code, fontSize = 10.sp) },
                            )
                        }
                    }
                }
                if (activeSubject != null) {
                    Text("Subject: ${activeSubject.code} — ${activeSubject.name}", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                }
                OutlinedTextField(title, { title = it }, label = { Text("Title") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(url, { url = it }, label = { Text("Google Drive URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    RESOURCE_CATEGORIES.forEach { cat ->
                        FilterChip(selected = category == cat, onClick = { category = cat }, label = { Text(formatCategoryLabel(cat), fontSize = 10.sp) })
                    }
                }
                OutlinedTextField(description, { description = it }, label = { Text("Description (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy,
                onClick = {
                    if (busy) return@Button
                    val cleanTitle = title.trim()
                    val cleanUrl = url.trim()
                    val cleanDesc = description.trim()
                    if (cleanTitle.isBlank()) { error = "Title is required."; return@Button }
                    if (!isValidResourceUrl(cleanUrl)) { error = "Use a valid Google Drive https:// link."; return@Button }
                    if (activeSubject == null) { error = "No subject for this semester."; return@Button }
                    busy = true; error = null
                    scope.launch {
                        try {
                            onSave(activeSubject, cleanTitle, cleanUrl, category, cleanDesc)
                            onDismiss()
                        } catch (ce: CancellationException) {
                            throw ce
                        } catch (e: Exception) {
                            error = e.message ?: "Failed to save."
                        } finally {
                            busy = false
                        }
                    }
                },
            ) { Text(if (busy) "Saving..." else "Save") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AdminSyllabusDialog(
    editing: SyllabusItem?,
    onDismiss: () -> Unit,
    onSave: suspend (String, Int, Int, String, String, String, String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var dept by remember { mutableStateOf(editing?.department ?: "AE") }
    var level by remember { mutableIntStateOf(editing?.level ?: 1) }
    var term by remember { mutableIntStateOf(editing?.term ?: 1) }
    var code by remember { mutableStateOf(editing?.subjectCode.orEmpty()) }
    var subjectName by remember { mutableStateOf(editing?.subjectName.orEmpty()) }
    var title by remember { mutableStateOf(editing?.title.orEmpty()) }
    var url by remember { mutableStateOf(editing?.url.orEmpty()) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(if (editing != null) "Edit Syllabus" else "Add Syllabus PDF", fontWeight = FontWeight.Bold) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                DeptLevelTermSelector(dept, { dept = it }, level, { level = it }, term, { term = it })
                OutlinedTextField(code, { code = it }, label = { Text("Code (e.g. AE-L1-T1)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(subjectName, { subjectName = it }, label = { Text("Semester / Subject Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(title, { title = it }, label = { Text("PDF Title") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(url, { url = it }, label = { Text("Drive URL") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy,
                onClick = {
                    if (busy) return@Button
                    val cleanCode = code.trim()
                    val cleanSubjectName = subjectName.trim()
                    val cleanTitle = title.trim()
                    val cleanUrl = url.trim()
                    if (cleanCode.isBlank() || cleanSubjectName.isBlank() || cleanTitle.isBlank()) { error = "All fields required."; return@Button }
                    if (!isValidResourceUrl(cleanUrl)) { error = "Use a valid Google Drive https:// link."; return@Button }
                    busy = true; error = null
                    scope.launch {
                        try {
                            onSave(dept, level, term, cleanCode, cleanSubjectName, cleanTitle, cleanUrl)
                            onDismiss()
                        } catch (ce: CancellationException) {
                            throw ce
                        } catch (e: Exception) {
                            error = e.message ?: "Failed to save."
                        } finally {
                            busy = false
                        }
                    }
                },
            ) { Text(if (busy) "Saving..." else "Save") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AdminSubjectDialog(
    editing: Subject?,
    onDismiss: () -> Unit,
    onSave: suspend (String, String, String, Int, Int, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var dept by remember { mutableStateOf(editing?.department ?: "AE") }
    var level by remember { mutableIntStateOf(editing?.level ?: 1) }
    var term by remember { mutableIntStateOf(editing?.term ?: 1) }
    var code by remember { mutableStateOf(editing?.code.orEmpty()) }
    var name by remember { mutableStateOf(editing?.name.orEmpty()) }
    var practical by remember { mutableStateOf(editing?.isPractical ?: false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(if (editing != null) "Edit Subject" else "Add Subject", fontWeight = FontWeight.Bold) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                DeptLevelTermSelector(dept, { dept = it }, level, { level = it }, term, { term = it })
                OutlinedTextField(code, { code = it }, label = { Text("Course Code") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(name, { name = it }, label = { Text("Course Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = practical, onCheckedChange = { practical = it })
                    Text("Practical / Lab course", fontSize = 13.sp)
                }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy,
                onClick = {
                    if (busy) return@Button
                    val cleanCode = code.trim()
                    val cleanName = name.trim()
                    if (cleanCode.isBlank() || cleanName.isBlank()) { error = "Code and name required."; return@Button }
                    busy = true; error = null
                    scope.launch {
                        try {
                            onSave(cleanCode, cleanName, dept, level, term, practical)
                            onDismiss()
                        } catch (ce: CancellationException) {
                            throw ce
                        } catch (e: Exception) {
                            error = e.message ?: "Failed to save."
                        } finally {
                            busy = false
                        }
                    }
                },
            ) { Text(if (busy) "Saving..." else "Save") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
private fun AdminDonorDialog(
    editing: BloodDonor?,
    onDismiss: () -> Unit,
    onSave: suspend (String, String, String, String, String, Int, Boolean) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf(editing?.name.orEmpty()) }
    var bg by remember { mutableStateOf(editing?.bloodGroup ?: "O+") }
    var phone by remember { mutableStateOf(editing?.contactNumber.orEmpty()) }
    var location by remember { mutableStateOf(editing?.location.orEmpty()) }
    var dept by remember { mutableStateOf(editing?.department ?: "AE") }
    var batch by remember { mutableIntStateOf(editing?.batch ?: 14) }
    var available by remember { mutableStateOf(editing?.available ?: true) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(if (editing != null) "Edit Donor" else "Add Blood Donor", fontWeight = FontWeight.Bold) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(name, { name = it }, label = { Text("Full Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    BLOOD_GROUPS.forEach { g ->
                        FilterChip(selected = bg == g, onClick = { bg = g }, label = { Text(g, fontSize = 11.sp) })
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    DEPT_ORDER.forEach { d ->
                        FilterChip(selected = dept == d, onClick = { dept = d }, label = { Text(d, fontSize = 11.sp) })
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    (12..17).forEach { b ->
                        FilterChip(selected = batch == b, onClick = { batch = b }, label = { Text("B$b", fontSize = 11.sp) })
                    }
                }
                OutlinedTextField(phone, { phone = it }, label = { Text("Phone (+8801...)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(location, { location = it }, label = { Text("Location") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = available, onCheckedChange = { available = it })
                    Text("Available to donate", fontSize = 13.sp)
                }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp) }
            }
        },
        confirmButton = {
            Button(
                enabled = !busy,
                onClick = {
                    if (busy) return@Button
                    val cleanName = name.trim()
                    val cleanPhone = phone.trim()
                    val cleanLocation = location.trim()
                    if (cleanName.isBlank() || cleanLocation.isBlank()) { error = "Name and location required."; return@Button }
                    if (!Regex("^[+0-9 ()-]{6,30}$").matches(cleanPhone)) { error = "Enter valid phone number."; return@Button }
                    busy = true; error = null
                    scope.launch {
                        try {
                            onSave(cleanName, bg, cleanPhone, cleanLocation, dept, batch, available)
                            onDismiss()
                        } catch (ce: CancellationException) {
                            throw ce
                        } catch (e: Exception) {
                            error = e.message ?: "Failed to save."
                        } finally {
                            busy = false
                        }
                    }
                },
            ) { Text(if (busy) "Saving..." else "Save") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
internal fun DeptLevelTermSelector(
    dept: String,
    onDept: (String) -> Unit,
    level: Int,
    onLevel: (Int) -> Unit,
    term: Int,
    onTerm: (Int) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            DEPT_ORDER.forEach { d ->
                FilterChip(selected = dept == d, onClick = { onDept(d) }, label = { Text(d, fontSize = 11.sp) })
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            (1..4).forEach { l ->
                FilterChip(selected = level == l, onClick = { onLevel(l) }, label = { Text("L$l", fontSize = 11.sp) })
            }
            (1..2).forEach { t ->
                FilterChip(selected = term == t, onClick = { onTerm(t) }, label = { Text("T$t", fontSize = 11.sp) })
            }
        }
    }
}
