package bd.edu.btec.notebook.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.DriveFileMove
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
import kotlinx.coroutines.launch

private data class ReportActionOption(
    val id: String,
    val label: String,
    val icon: ImageVector,
)

private val REPORT_ACTION_OPTIONS = listOf(
    ReportActionOption("move", "Move / Subject", Icons.Outlined.DriveFileMove),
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

    val curDept = matched?.department ?: target.department.ifBlank { "AE" }
    val curLevel = matched?.level ?: target.level.coerceIn(1, 4)
    val curTerm = matched?.term ?: if (target.term == 2) 2 else 1
    val curSubjectCode = matched?.subjectCode ?: target.subjectCode.ifBlank { "UNKNOWN" }
    val curCategory = matched?.category ?: target.category.ifBlank { "Class Notes" }

    var action by remember { mutableStateOf("move") }
    var suggestedTitle by remember { mutableStateOf(matched?.title ?: target.title) }
    var suggestedDept by remember { mutableStateOf(curDept) }
    var suggestedLevel by remember { mutableIntStateOf(curLevel) }
    var suggestedTerm by remember { mutableIntStateOf(curTerm) }
    var suggestedSubjectCode by remember { mutableStateOf(curSubjectCode) }
    var suggestedCategory by remember { mutableStateOf(curCategory) }
    var reason by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    var subjectMenuExpanded by remember { mutableStateOf(false) }
    var categoryMenuExpanded by remember { mutableStateOf(false) }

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
        ?: suggestedSubjectCode.ifBlank { curSubjectCode }

    val effectiveSubjectLabel = filteredSubjects.firstOrNull { it.code == effectiveSubjectCode }
        ?.let { "${it.code} — ${it.name}" }
        ?: effectiveSubjectCode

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
                            matched?.title ?: target.title,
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
                        val activeBg = if (isRemove) Color(0xFFFFE4E6) else MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                        val activeFg = if (isRemove) Color(0xFFBE123C) else MaterialTheme.colorScheme.primary
                        Surface(
                            onClick = { action = opt.id },
                            shape = RoundedCornerShape(12.dp),
                            color = if (active) activeBg else MaterialTheme.colorScheme.surface,
                            border = BorderStroke(
                                width = if (active) 1.5.dp else 1.dp,
                                color = if (active) activeFg else MaterialTheme.colorScheme.outlineVariant,
                            ),
                            modifier = Modifier.weight(1f),
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 9.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(3.dp),
                            ) {
                                Icon(
                                    opt.icon,
                                    contentDescription = null,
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
                                onDept = { suggestedDept = it; suggestedSubjectCode = "" },
                                level = suggestedLevel,
                                onLevel = { suggestedLevel = it; suggestedSubjectCode = "" },
                                term = suggestedTerm,
                                onTerm = { suggestedTerm = it; suggestedSubjectCode = "" },
                            )
                            ExposedDropdownMenuBox(
                                expanded = subjectMenuExpanded,
                                onExpandedChange = { subjectMenuExpanded = it },
                            ) {
                                OutlinedTextField(
                                    value = effectiveSubjectLabel,
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text("Suggested Subject", fontSize = 11.sp) },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = subjectMenuExpanded) },
                                    singleLine = true,
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .menuAnchor(MenuAnchorType.PrimaryNotEditable),
                                )
                                ExposedDropdownMenu(
                                    expanded = subjectMenuExpanded,
                                    onDismissRequest = { subjectMenuExpanded = false },
                                ) {
                                    if (filteredSubjects.isEmpty()) {
                                        DropdownMenuItem(
                                            text = { Text(effectiveSubjectCode) },
                                            onClick = { subjectMenuExpanded = false },
                                        )
                                    } else {
                                        filteredSubjects.forEach { subj ->
                                            DropdownMenuItem(
                                                text = { Text("${subj.code} — ${subj.name}", fontSize = 12.sp) },
                                                onClick = {
                                                    suggestedSubjectCode = subj.code
                                                    subjectMenuExpanded = false
                                                },
                                            )
                                        }
                                    }
                                }
                            }
                            ExposedDropdownMenuBox(
                                expanded = categoryMenuExpanded,
                                onExpandedChange = { categoryMenuExpanded = it },
                            ) {
                                OutlinedTextField(
                                    value = formatCategoryLabel(suggestedCategory),
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text("Suggested Category", fontSize = 11.sp) },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = categoryMenuExpanded) },
                                    singleLine = true,
                                    shape = RoundedCornerShape(10.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .menuAnchor(MenuAnchorType.PrimaryNotEditable),
                                )
                                ExposedDropdownMenu(
                                    expanded = categoryMenuExpanded,
                                    onDismissRequest = { categoryMenuExpanded = false },
                                ) {
                                    RESOURCE_CATEGORIES.forEach { cat ->
                                        DropdownMenuItem(
                                            text = { Text(formatCategoryLabel(cat), fontSize = 12.sp) },
                                            onClick = {
                                                suggestedCategory = cat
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
                        onValueChange = { suggestedTitle = it },
                        label = { Text("Suggested Name *") },
                        placeholder = { Text("Enter correct file name") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                OutlinedTextField(
                    value = reason,
                    onValueChange = { reason = it },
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
            Button(
                enabled = !busy,
                shape = RoundedCornerShape(12.dp),
                colors = if (action == "remove") {
                    ButtonDefaults.buttonColors(containerColor = Color(0xFFE11D48), contentColor = Color.White)
                } else {
                    ButtonDefaults.buttonColors()
                },
                onClick = {
                    if (action == "rename" && suggestedTitle.isBlank()) {
                        errorMsg = "Please enter the suggested new name."
                        return@Button
                    }
                    if (action == "move" && effectiveSubjectCode.isBlank()) {
                        errorMsg = "Please pick a valid destination subject."
                        return@Button
                    }
                    busy = true
                    errorMsg = null
                    scope.launch {
                        try {
                            onSubmit(
                                matched?.id ?: target.resourceId,
                                (matched?.title ?: target.title).take(200),
                                (matched?.url ?: target.url).take(1000),
                                curDept,
                                curLevel,
                                curTerm,
                                curSubjectCode,
                                curCategory,
                                action,
                                reason.trim().take(500),
                                if (action == "rename") suggestedTitle.trim().take(200) else null,
                                if (action == "move") suggestedDept else null,
                                if (action == "move") suggestedLevel else null,
                                if (action == "move") suggestedTerm else null,
                                if (action == "move") effectiveSubjectCode.take(20) else null,
                                if (action == "move") suggestedCategory else null,
                            )
                            onDismiss()
                        } catch (e: Exception) {
                            errorMsg = e.message ?: "Failed to submit report. Please try again."
                        } finally {
                            busy = false
                        }
                    }
                },
            ) {
                Text(if (busy) "Submitting..." else "Submit Report")
            }
        },
        dismissButton = {
            TextButton(enabled = !busy, onClick = onDismiss) {
                Text("Cancel")
            }
        },
    )
}
