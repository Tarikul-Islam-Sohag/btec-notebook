package bd.edu.btec.notebook.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.DriveFileMove
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Flag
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
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

private data class ReportActionOption(
    val id: String,
    val label: String,
    val icon: ImageVector,
)

private val REPORT_ACTION_OPTIONS = listOf(
    ReportActionOption("move", "Move / Subject", Icons.AutoMirrored.Outlined.DriveFileMove),
    ReportActionOption("rename", "Change Name", Icons.Outlined.Edit),
    ReportActionOption("remove", "Remove PDF", Icons.Outlined.DeleteOutline),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReportPdfDialog(
    target: ReportPdfTarget,
    resources: List<ResourceItem>,
    subjects: List<Subject>,
    onDismiss: () -> Unit,
    onSubmit: suspend (
        resourceId: String,
        resourceTitle: String,
        resourceUrl: String,
        currentDepartment: String,
        currentLevel: Int,
        currentTerm: Int,
        currentSubjectCode: String,
        currentCategory: String,
        action: String,
        reason: String,
        suggestedTitle: String?,
        suggestedDepartment: String?,
        suggestedLevel: Int?,
        suggestedTerm: Int?,
        suggestedSubjectCode: String?,
        suggestedCategory: String?,
    ) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val matched = remember(target, resources) {
        (if (target.resourceId.isNotBlank()) resources.firstOrNull { it.id == target.resourceId } else null)
            ?: resources.firstOrNull { it.url == target.url }
    }

    val rawDept = matched?.department ?: target.department
    val curDept = if (rawDept in DEPT_ORDER) rawDept else "AE"
    val curLevel = (matched?.level ?: target.level).coerceIn(1, 4)
    val curTerm = if ((matched?.term ?: target.term) == 2) 2 else 1
    val curSubjectCode = (matched?.subjectCode ?: target.subjectCode).trim().ifBlank { "UNKNOWN" }
    val rawCategory = matched?.category ?: target.category
    val curCategory = if (rawCategory in RESOURCE_CATEGORIES) rawCategory else "Class Notes"
    val curTitle = (matched?.title ?: target.title).trim().ifBlank { "PDF Document" }
    val curUrl = (matched?.url ?: target.url).trim()

    val stateKey = remember(target, matched?.id) {
        "${target.resourceId}|${target.url}|${matched?.id.orEmpty()}"
    }

    var action by remember(stateKey) { mutableStateOf("move") }
    var suggestedTitle by remember(stateKey) { mutableStateOf(curTitle) }
    var suggestedDept by remember(stateKey) { mutableStateOf(curDept) }
    var suggestedLevel by remember(stateKey) { mutableIntStateOf(curLevel) }
    var suggestedTerm by remember(stateKey) { mutableIntStateOf(curTerm) }
    var suggestedSubjectCode by remember(stateKey) { mutableStateOf(curSubjectCode) }
    var suggestedCategory by remember(stateKey) { mutableStateOf(curCategory) }
    var reason by remember(stateKey) { mutableStateOf("") }
    var busy by remember(stateKey) { mutableStateOf(false) }
    var errorMsg by remember(stateKey) { mutableStateOf<String?>(null) }
    val submitGuard = remember(stateKey) { AtomicBoolean(false) }

    var subjectMenuExpanded by remember(stateKey) { mutableStateOf(false) }
    var categoryMenuExpanded by remember(stateKey) { mutableStateOf(false) }

    val filteredSubjects = remember(subjects, suggestedDept, suggestedLevel, suggestedTerm) {
        subjects
            .filter {
                it.department == suggestedDept &&
                    it.level == suggestedLevel &&
                    it.term == suggestedTerm
            }
            .sortedBy { it.code }
    }

    val effectiveSubjectCode = filteredSubjects.firstOrNull { it.code == suggestedSubjectCode }?.code
        ?: filteredSubjects.firstOrNull()?.code
        ?: if (suggestedDept == curDept && suggestedLevel == curLevel && suggestedTerm == curTerm) curSubjectCode else ""

    val effectiveSubjectLabel = filteredSubjects.firstOrNull { it.code == effectiveSubjectCode }
        ?.let { "${it.code} — ${it.name}" }
        ?: effectiveSubjectCode.ifBlank { "No subjects for $suggestedDept L${suggestedLevel}T$suggestedTerm" }

    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        shape = RoundedCornerShape(20.dp),
        containerColor = MaterialTheme.colorScheme.surfaceVariant,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        Icons.Outlined.Flag,
                        contentDescription = null,
                        tint = Color(0xFFD97706),
                        modifier = Modifier.size(21.dp),
                    )
                    Text("Report PDF / Request Edit", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                }
                Text(
                    "Changes take effect only after an Admin reviews and approves your report.",
                    fontSize = 11.5.sp,
                    lineHeight = 15.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            "$curDept L${curLevel}T$curTerm • $curSubjectCode • ${formatCategoryLabel(curCategory)}",
                            fontFamily = FontFamily.Monospace,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.primary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            curTitle,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                // Action selector: Move / Subject, Change Name, Remove PDF
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    REPORT_ACTION_OPTIONS.forEach { opt ->
                        val active = action == opt.id
                        val isRemove = opt.id == "remove"
                        val activeBg = if (isRemove) {
                            MaterialTheme.colorScheme.error.copy(alpha = 0.15f)
                        } else {
                            MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                        }
                        val activeFg = if (isRemove) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.primary
                        }
                        val optInteraction = rememberBtecInteraction()
                        Surface(
                            onClick = {
                                if (!busy) {
                                    action = opt.id
                                    errorMsg = null
                                }
                            },
                            enabled = !busy,
                            interactionSource = optInteraction,
                            shape = RoundedCornerShape(12.dp),
                            color = if (active) activeBg else MaterialTheme.colorScheme.surface,
                            border = BorderStroke(
                                width = if (active) 1.5.dp else 1.dp,
                                color = if (active) activeFg else MaterialTheme.colorScheme.outlineVariant,
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 56.dp)
                                .pressScale(optInteraction, 0.96f),
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 9.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(3.dp),
                            ) {
                                Icon(
                                    opt.icon,
                                    contentDescription = opt.label,
                                    tint = if (active) activeFg else MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    opt.label,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (active) activeFg else MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                    }
                }

                if (action == "move") {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                "Move to correct location:",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            DeptLevelTermSelector(
                                dept = suggestedDept,
                                onDept = {
                                    if (!busy) {
                                        suggestedDept = it
                                        suggestedSubjectCode = ""
                                        errorMsg = null
                                    }
                                },
                                level = suggestedLevel,
                                onLevel = {
                                    if (!busy) {
                                        suggestedLevel = it
                                        suggestedSubjectCode = ""
                                        errorMsg = null
                                    }
                                },
                                term = suggestedTerm,
                                onTerm = {
                                    if (!busy) {
                                        suggestedTerm = it
                                        suggestedSubjectCode = ""
                                        errorMsg = null
                                    }
                                },
                            )
                            ExposedDropdownMenuBox(
                                expanded = subjectMenuExpanded && !busy,
                                onExpandedChange = { if (!busy) subjectMenuExpanded = it },
                            ) {
                                OutlinedTextField(
                                    value = effectiveSubjectLabel,
                                    onValueChange = {},
                                    readOnly = true,
                                    enabled = !busy,
                                    label = { Text("Suggested Subject", fontSize = 11.sp) },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = subjectMenuExpanded && !busy) },
                                    singleLine = true,
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .menuAnchor(MenuAnchorType.PrimaryNotEditable),
                                )
                                ExposedDropdownMenu(
                                    expanded = subjectMenuExpanded && !busy,
                                    onDismissRequest = { subjectMenuExpanded = false },
                                ) {
                                    if (filteredSubjects.isEmpty()) {
                                        DropdownMenuItem(
                                            text = { Text(effectiveSubjectLabel, fontSize = 12.sp) },
                                            onClick = { subjectMenuExpanded = false },
                                        )
                                    } else {
                                        filteredSubjects.forEach { subj ->
                                            DropdownMenuItem(
                                                text = { Text("${subj.code} — ${subj.name}", fontSize = 12.sp) },
                                                onClick = {
                                                    suggestedSubjectCode = subj.code
                                                    errorMsg = null
                                                    subjectMenuExpanded = false
                                                },
                                            )
                                        }
                                    }
                                }
                            }
                            ExposedDropdownMenuBox(
                                expanded = categoryMenuExpanded && !busy,
                                onExpandedChange = { if (!busy) categoryMenuExpanded = it },
                            ) {
                                OutlinedTextField(
                                    value = formatCategoryLabel(suggestedCategory),
                                    onValueChange = {},
                                    readOnly = true,
                                    enabled = !busy,
                                    label = { Text("Suggested Category", fontSize = 11.sp) },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = categoryMenuExpanded && !busy) },
                                    singleLine = true,
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .menuAnchor(MenuAnchorType.PrimaryNotEditable),
                                )
                                ExposedDropdownMenu(
                                    expanded = categoryMenuExpanded && !busy,
                                    onDismissRequest = { categoryMenuExpanded = false },
                                ) {
                                    RESOURCE_CATEGORIES.forEach { cat ->
                                        DropdownMenuItem(
                                            text = { Text(formatCategoryLabel(cat), fontSize = 12.sp) },
                                            onClick = {
                                                suggestedCategory = cat
                                                errorMsg = null
                                                categoryMenuExpanded = false
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (action == "rename") {
                    OutlinedTextField(
                        value = suggestedTitle,
                        onValueChange = {
                            if (!busy) {
                                suggestedTitle = it
                                errorMsg = null
                            }
                        },
                        enabled = !busy,
                        label = { Text("Suggested Name *") },
                        placeholder = { Text("Enter correct file name") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                OutlinedTextField(
                    value = reason,
                    onValueChange = {
                        if (!busy) {
                            reason = it
                            if (errorMsg != null) errorMsg = null
                        }
                    },
                    enabled = !busy,
                    label = { Text("Reason / Note (optional)") },
                    placeholder = {
                        Text(
                            when (action) {
                                "remove" -> "e.g. Duplicate file, broken link..."
                                "move" -> "e.g. Uploaded in wrong subject/term..."
                                else -> "e.g. Wrong lecture number or name..."
                            },
                            fontSize = 12.sp,
                        )
                    },
                    maxLines = 3,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                errorMsg?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
                }
            }
        },
        confirmButton = {
            val submitInteraction = rememberBtecInteraction()
            Button(
                enabled = !busy,
                interactionSource = submitInteraction,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .heightIn(min = 44.dp)
                    .pressScale(submitInteraction),
                colors = if (action == "remove") {
                    ButtonDefaults.buttonColors(containerColor = Color(0xFFE11D48), contentColor = Color.White)
                } else {
                    ButtonDefaults.buttonColors()
                },
                onClick = {
                    if (busy) return@Button
                    if (curUrl.length < 10) {
                        errorMsg = "This PDF cannot be reported because its link is invalid."
                        return@Button
                    }
                    val trimmedNewTitle = suggestedTitle.trim()
                    if (action == "rename") {
                        if (trimmedNewTitle.isEmpty()) {
                            errorMsg = "Please enter the suggested new name."
                            return@Button
                        }
                        if (trimmedNewTitle.length < 2) {
                            errorMsg = "Suggested name must be at least 2 characters."
                            return@Button
                        }
                        if (trimmedNewTitle == curTitle) {
                            errorMsg = "Suggested name is identical to the current name."
                            return@Button
                        }
                    }
                    if (action == "move") {
                        if (effectiveSubjectCode.isBlank() || effectiveSubjectCode == "UNKNOWN") {
                            errorMsg = "Please pick a valid destination subject."
                            return@Button
                        }
                        val unchanged = suggestedDept == curDept &&
                            suggestedLevel == curLevel &&
                            suggestedTerm == curTerm &&
                            effectiveSubjectCode == curSubjectCode &&
                            suggestedCategory == curCategory
                        if (unchanged) {
                            errorMsg = "Please choose a different subject, category, or term to move to."
                            return@Button
                        }
                    }
                    if (!submitGuard.compareAndSet(false, true)) return@Button
                    busy = true
                    errorMsg = null
                    scope.launch {
                        try {
                            onSubmit(
                                matched?.id ?: target.resourceId,
                                curTitle.take(200),
                                curUrl.take(1000),
                                curDept,
                                curLevel,
                                curTerm,
                                curSubjectCode.take(20),
                                curCategory,
                                action,
                                reason.trim().take(500),
                                if (action == "rename") trimmedNewTitle.take(200) else null,
                                if (action == "move") suggestedDept else null,
                                if (action == "move") suggestedLevel else null,
                                if (action == "move") suggestedTerm else null,
                                if (action == "move") effectiveSubjectCode.take(20) else null,
                                if (action == "move") suggestedCategory else null,
                            )
                            onDismiss()
                        } catch (ce: CancellationException) {
                            busy = false
                            submitGuard.set(false)
                            throw ce
                        } catch (e: Exception) {
                            errorMsg = e.message ?: "Failed to submit report. Please try again."
                            busy = false
                            submitGuard.set(false)
                        }
                    }
                },
            ) {
                if (busy) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(15.dp),
                        strokeWidth = 2.dp,
                        color = LocalContentColor.current,
                    )
                    Spacer(Modifier.width(8.dp))
                }
                Text(if (busy) "Submitting..." else "Submit Report")
            }
        },
        dismissButton = {
            val cancelInteraction = rememberBtecInteraction()
            TextButton(
                enabled = !busy,
                interactionSource = cancelInteraction,
                onClick = onDismiss,
                modifier = Modifier
                    .heightIn(min = 44.dp)
                    .pressScale(cancelInteraction),
            ) {
                Text("Cancel")
            }
        },
    )
}
