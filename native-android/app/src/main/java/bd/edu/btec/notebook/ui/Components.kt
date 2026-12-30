package bd.edu.btec.notebook.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.NoteAdd
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import bd.edu.btec.notebook.data.*
import bd.edu.btec.notebook.ui.theme.BtecColors
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.launch

@Composable
fun PastelResourceCard(
    title: String,
    description: String,
    subjectCode: String,
    platform: String,
    uploadDate: String,
    category: String,
    bgColor: Color,
    fgColor: Color,
    onClick: () -> Unit,
    onReport: (() -> Unit)? = null,
    url: String = "",
    pageCount: Int? = null,
    borderColor: Color = MaterialTheme.colorScheme.outlineVariant,
    modifier: Modifier = Modifier,
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val pageCacheVersion = DrivePdfPageCounts.version
    val resolvedPages = remember(url, pageCount, pageCacheVersion) {
        DrivePdfPageCounts.resolve(context, url, pageCount)
    }
    LaunchedEffect(url, description, resolvedPages) {
        if (resolvedPages == null && url.isNotBlank()) {
            DrivePdfPageCounts.fetchIfMissing(context, url, description)
        }
    }
    val pageLabel = remember(resolvedPages, description) { DrivePdfPageCounts.formatLabel(resolvedPages, description) }
    val displayCategory = remember(category) { formatCategoryLabel(category) }
    val displayDate = remember(uploadDate) { formatDisplayDate(uploadDate) }
    val interaction = rememberBtecInteraction()

    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = bgColor,
        contentColor = MaterialTheme.colorScheme.onSurface,
        border = BorderStroke(1.dp, borderColor),
        interactionSource = interaction,
        modifier = modifier
            .fillMaxWidth()
            .pressScale(interaction),
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.padding(14.dp),
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                // Crisp accent icon tile
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(fgColor.copy(alpha = 0.14f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = if (platform == "Drive") Icons.Outlined.Description else Icons.AutoMirrored.Outlined.Send,
                        contentDescription = null,
                        tint = fgColor,
                        modifier = Modifier.size(20.dp),
                    )
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(end = if (onReport != null) 34.dp else 0.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Surface(
                                shape = RoundedCornerShape(6.dp),
                                color = fgColor.copy(alpha = 0.14f),
                            ) {
                                Text(
                                    text = subjectCode.ifBlank { "PDF" },
                                    fontSize = 10.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    color = fgColor,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                )
                            }
                            if (displayCategory.isNotBlank()) {
                                Text(
                                    text = displayCategory,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        if (onReport == null) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }

                    Text(
                        text = title,
                        fontSize = 14.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        lineHeight = 19.sp,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = if (onReport != null) Modifier.padding(end = 24.dp) else Modifier,
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = pageLabel,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = FontFamily.Monospace,
                            color = fgColor,
                            maxLines = 1,
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            if (displayDate.isNotBlank()) {
                                Text(
                                    text = displayDate,
                                    fontSize = 11.sp,
                                    fontFamily = FontFamily.Monospace,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                )
                            }
                            if (onReport != null) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(14.dp),
                                )
                            }
                        }
                    }
                }
            }

            if (onReport != null) {
                val reportInteraction = rememberBtecInteraction()
                IconButton(
                    onClick = onReport,
                    interactionSource = reportInteraction,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .size(48.dp)
                        .pressScale(reportInteraction, pressedScale = 0.9f),
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Flag,
                        contentDescription = "Report PDF",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
        }
    }
}

@Composable
fun DashedAddFileCard(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val borderColor = MaterialTheme.colorScheme.outlineVariant
    val surfaceColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = surfaceColor,
        interactionSource = interaction,
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 84.dp)
            .pressScale(interaction),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 84.dp)
                .drawBehind {
                    drawRoundRect(
                        color = borderColor,
                        cornerRadius = CornerRadius(16.dp.toPx()),
                        style = Stroke(
                            width = 1.5.dp.toPx(),
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f), 0f),
                        ),
                    )
                }
                .padding(horizontal = 16.dp, vertical = 14.dp),
            contentAlignment = Alignment.Center,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Outlined.NoteAdd,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(22.dp),
                )
                Text(
                    text = "Submit a Note or Link",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
fun FilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    leadingIcon: ImageVector? = null,
    modifier: Modifier = Modifier,
) {
    val interaction = rememberBtecInteraction()
    val bgColor by animateColorAsState(
        targetValue = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
        animationSpec = BtecMotion.fast(),
        label = "filterPillBg",
    )
    val fgColor by animateColorAsState(
        targetValue = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
        animationSpec = BtecMotion.fast(),
        label = "filterPillFg",
    )
    val strokeColor by animateColorAsState(
        targetValue = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
        animationSpec = BtecMotion.fast(),
        label = "filterPillBorder",
    )

    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = bgColor,
        contentColor = fgColor,
        border = BorderStroke(1.dp, strokeColor),
        interactionSource = interaction,
        modifier = modifier.pressScale(interaction, pressedScale = 0.95f),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 13.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            if (leadingIcon != null) {
                Icon(imageVector = leadingIcon, contentDescription = null, modifier = Modifier.size(15.dp))
            }
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun HeaderIconAction(
    icon: ImageVector,
    contentDescription: String,
    backgroundColor: Color,
    onClick: () -> Unit,
    badgeCount: Int = 0,
) {
    val interaction = rememberBtecInteraction()
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = Color.Transparent,
        interactionSource = interaction,
        modifier = Modifier
            .size(48.dp)
            .pressScale(interaction, pressedScale = 0.92f),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(CircleShape)
                    .background(backgroundColor),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = contentDescription,
                    tint = Color.White,
                    modifier = Modifier.size(18.dp),
                )
            }
            if (badgeCount > 0) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(top = 3.dp, end = 3.dp)
                        .defaultMinSize(minWidth = 16.dp, minHeight = 16.dp)
                        .clip(CircleShape)
                        .background(Color(0xFFFBBF24))
                        .padding(horizontal = 3.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = if (badgeCount > 99) "99+" else badgeCount.toString(),
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF1C1A24),
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
fun BtecTopHeader(
    title: String,
    searchPlaceholder: String,
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    user: FirebaseUser?,
    isAdmin: Boolean,
    pendingCount: Int,
    darkMode: Boolean,
    onToggleDarkMode: () -> Unit,
    onSignIn: () -> Unit,
    onSignOut: () -> Unit,
    onOpenAdmin: () -> Unit,
    onLogoClick: () -> Unit,
    showSearchBar: Boolean = true,
) {
    val headerBrush = Brush.linearGradient(
        colors = listOf(BtecColors.BrandPurple, BtecColors.BrandBlue),
    )
    val logoInteraction = rememberBtecInteraction()
    val authInteraction = rememberBtecInteraction()

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(bottomStart = 22.dp, bottomEnd = 22.dp))
            .background(headerBrush)
            .windowInsetsPadding(
                WindowInsets.systemBars.union(WindowInsets.displayCutout)
                    .only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)
            ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .pressScale(logoInteraction, pressedScale = 0.98f)
                        .clickable(
                            interactionSource = logoInteraction,
                            indication = null,
                            role = Role.Button,
                            onClickLabel = "Go to Home",
                            onClick = onLogoClick,
                        ),
                ) {
                    Box(
                        modifier = Modifier
                            .size(35.dp)
                            .clip(CircleShape)
                            .background(Color.White.copy(alpha = 0.18f)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.MenuBook,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(19.dp),
                        )
                    }
                    Column(Modifier.weight(1f)) {
                        Text(
                            text = title,
                            fontSize = 16.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = (-0.2).sp,
                            color = Color.White,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = "Hello, ${user?.displayName?.substringBefore(" ")?.ifBlank { "Student" } ?: "Student"}",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color.White.copy(alpha = 0.95f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = "AE • WPE • YE • FE",
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            color = Color.White.copy(alpha = 0.82f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (isAdmin) {
                        HeaderIconAction(
                            icon = Icons.Filled.VerifiedUser,
                            contentDescription = "Admin Panel",
                            backgroundColor = Color.White.copy(alpha = 0.22f),
                            onClick = onOpenAdmin,
                            badgeCount = pendingCount,
                        )
                    }

                    HeaderIconAction(
                        icon = if (darkMode) Icons.Outlined.LightMode else Icons.Outlined.DarkMode,
                        contentDescription = if (darkMode) "Switch to light mode" else "Switch to dark mode",
                        backgroundColor = Color.White.copy(alpha = 0.18f),
                        onClick = onToggleDarkMode,
                    )

                    if (user == null) {
                        Surface(
                            onClick = onSignIn,
                            shape = CircleShape,
                            color = Color.Transparent,
                            interactionSource = authInteraction,
                            modifier = Modifier
                                .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                                .pressScale(authInteraction, pressedScale = 0.95f),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(Color.White.copy(alpha = 0.22f))
                                        .padding(horizontal = 10.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.AccountCircle,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(16.dp),
                                    )
                                    Text(
                                        text = "Sign in",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color.White,
                                        maxLines = 1,
                                    )
                                }
                            }
                        }
                    } else {
                        Surface(
                            onClick = onSignOut,
                            shape = CircleShape,
                            color = Color.Transparent,
                            interactionSource = authInteraction,
                            modifier = Modifier
                                .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                                .pressScale(authInteraction, pressedScale = 0.95f),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Row(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(Color.White.copy(alpha = 0.22f))
                                        .padding(horizontal = 10.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Text(
                                        text = if (isAdmin) "Admin" else (user.displayName?.substringBefore(" ")?.take(10)?.ifBlank { "Out" } ?: "Out"),
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color.White,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Outlined.Logout,
                                        contentDescription = "Sign out",
                                        tint = Color.White.copy(alpha = 0.9f),
                                        modifier = Modifier.size(14.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (showSearchBar) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = onSearchChange,
                    placeholder = {
                        Text(
                            searchPlaceholder,
                            fontSize = 13.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            color = if (darkMode) BtecColors.DarkTextMuted else Color(0xFF64748B),
                        )
                    },
                    leadingIcon = {
                        Icon(
                            Icons.Outlined.Search,
                            contentDescription = null,
                            tint = if (darkMode) BtecColors.DarkTextMuted else BtecColors.BrandPurple,
                            modifier = Modifier.size(19.dp),
                        )
                    },
                    trailingIcon = {
                        if (searchQuery.isNotEmpty()) {
                            IconButton(onClick = { onSearchChange("") }) {
                                Icon(
                                    Icons.Outlined.Close,
                                    contentDescription = "Clear search",
                                    tint = if (darkMode) BtecColors.DarkTextMuted else Color(0xFF64748B),
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    },
                    singleLine = true,
                    shape = CircleShape,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = if (darkMode) Color(0xFF141418) else Color.White,
                        unfocusedContainerColor = if (darkMode) Color(0xFF141418) else Color.White,
                        focusedBorderColor = if (darkMode) Color.White.copy(alpha = 0.28f) else Color.Transparent,
                        unfocusedBorderColor = if (darkMode) Color.White.copy(alpha = 0.14f) else Color.Transparent,
                        focusedTextColor = if (darkMode) Color.White else Color(0xFF1C1A24),
                        unfocusedTextColor = if (darkMode) Color.White else Color(0xFF1C1A24),
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                )
            }
        }
    }
}

@Composable
fun BtecBottomNav(activeTab: AppTab, onSelect: (AppTab) -> Unit) {
    val items = remember {
        listOf(
            Triple(AppTab.HOME, Icons.Filled.Home, Icons.Outlined.Home),
            Triple(AppTab.NOTES, Icons.Filled.Description, Icons.Outlined.Description),
            Triple(AppTab.SAVED, Icons.Filled.Bookmark, Icons.Outlined.BookmarkBorder),
            Triple(AppTab.BLOOD, Icons.Filled.Bloodtype, Icons.Outlined.Bloodtype),
        )
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface),
    ) {
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f))
        NavigationBar(
            containerColor = MaterialTheme.colorScheme.surface,
            tonalElevation = 0.dp,
            windowInsets = WindowInsets.systemBars.union(WindowInsets.displayCutout)
                .only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal),
        ) {
            items.forEach { (tab, filledIcon, outlinedIcon) ->
                val selected = activeTab == tab
                val tabInteraction = rememberBtecInteraction()
                val iconScale by animateFloatAsState(
                    targetValue = if (selected) 1.1f else 1f,
                    animationSpec = BtecMotion.pressSpring,
                    label = "navIconScale",
                )
                val itemTint by animateColorAsState(
                    targetValue = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                    animationSpec = BtecMotion.fast(),
                    label = "navItemTint",
                )
                val indicatorBg by animateColorAsState(
                    targetValue = if (selected) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f) else Color.Transparent,
                    animationSpec = BtecMotion.fast(),
                    label = "navIndicatorBg",
                )

                NavigationBarItem(
                    selected = selected,
                    onClick = { onSelect(tab) },
                    interactionSource = tabInteraction,
                    icon = {
                        Icon(
                            imageVector = if (selected) filledIcon else outlinedIcon,
                            contentDescription = tab.label,
                            tint = itemTint,
                            modifier = Modifier
                                .pressScale(tabInteraction, pressedScale = 0.9f)
                                .graphicsLayer {
                                    scaleX = iconScale
                                    scaleY = iconScale
                                },
                        )
                    },
                    label = {
                        Text(
                            text = tab.label,
                            fontSize = 11.sp,
                            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                            color = itemTint,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = MaterialTheme.colorScheme.primary,
                        selectedTextColor = MaterialTheme.colorScheme.primary,
                        unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        indicatorColor = indicatorBg,
                    ),
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddResourceSheet(
    subjects: List<Subject>,
    initialSubject: Subject?,
    defaultCategory: String,
    onDismiss: () -> Unit,
    onSubmit: suspend (subject: Subject, title: String, url: String, category: String, description: String) -> Unit,
) {
    var selectedDept by remember { mutableStateOf(initialSubject?.department ?: "WPE") }
    var selectedSubject by remember { mutableStateOf(initialSubject) }
    var title by remember { mutableStateOf("") }
    var url by remember { mutableStateOf("") }
    var category by remember { mutableStateOf(if (defaultCategory in RESOURCE_CATEGORIES) defaultCategory else "Class Notes") }
    var description by remember { mutableStateOf("") }
    var deptMenuExpanded by remember { mutableStateOf(false) }
    var subjMenuExpanded by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val deptSubjects = remember(subjects, selectedDept) {
        subjects.filter { it.department == selectedDept }.sortedWith(compareBy({ it.level }, { it.term }, { it.code }))
    }

    LaunchedEffect(deptSubjects) {
        if (selectedSubject == null || selectedSubject?.department != selectedDept) {
            selectedSubject = deptSubjects.firstOrNull()
        }
    }

    val scope = rememberCoroutineScope()
    val submitInteraction = rememberBtecInteraction()

    AlertDialog(
        onDismissRequest = { if (!submitting) onDismiss() },
        shape = RoundedCornerShape(18.dp),
        containerColor = MaterialTheme.colorScheme.surfaceVariant,
        title = {
            Column {
                Text("Add File Link", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                Text(
                    "Submitted items appear after Admin approval.",
                    fontSize = 12.sp,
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
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("File Name *") },
                    placeholder = { Text("e.g. Dyeing Kinetics Lecture 3") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                OutlinedTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = { Text("Google Drive Link *") },
                    placeholder = { Text("https://drive.google.com/...") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                if (initialSubject == null) {
                    ExposedDropdownMenuBox(
                        expanded = deptMenuExpanded,
                        onExpandedChange = { deptMenuExpanded = it },
                    ) {
                        OutlinedTextField(
                            value = selectedDept,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Department") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = deptMenuExpanded) },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .menuAnchor(MenuAnchorType.PrimaryNotEditable),
                        )
                        ExposedDropdownMenu(
                            expanded = deptMenuExpanded,
                            onDismissRequest = { deptMenuExpanded = false },
                        ) {
                            DEPT_ORDER.forEach { d ->
                                DropdownMenuItem(
                                    text = { Text(d) },
                                    onClick = {
                                        selectedDept = d
                                        deptMenuExpanded = false
                                    },
                                )
                            }
                        }
                    }

                    ExposedDropdownMenuBox(
                        expanded = subjMenuExpanded && deptSubjects.isNotEmpty(),
                        onExpandedChange = { if (deptSubjects.isNotEmpty()) subjMenuExpanded = it },
                    ) {
                        OutlinedTextField(
                            value = selectedSubject?.let { "${it.code} — ${it.name}" }
                                ?: if (deptSubjects.isEmpty()) "No subjects loaded" else "Select subject",
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Subject") },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = subjMenuExpanded) },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .menuAnchor(MenuAnchorType.PrimaryNotEditable),
                        )
                        ExposedDropdownMenu(
                            expanded = subjMenuExpanded && deptSubjects.isNotEmpty(),
                            onDismissRequest = { subjMenuExpanded = false },
                        ) {
                            deptSubjects.forEach { s ->
                                DropdownMenuItem(
                                    text = {
                                        Text(
                                            "L${s.level}-T${s.term} · ${s.code} — ${s.name}",
                                            fontSize = 12.sp,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    },
                                    onClick = {
                                        selectedSubject = s
                                        subjMenuExpanded = false
                                    },
                                )
                            }
                        }
                    }
                } else {
                    Text(
                        text = "${initialSubject.department} L${initialSubject.level}-T${initialSubject.term} · ${initialSubject.code} — ${initialSubject.name}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }

                // Category chips — 2-column grid so labels never wrap vertically on small phones
                Text(
                    "Category",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    RESOURCE_CATEGORIES.chunked(2).forEach { rowCats ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            rowCats.forEach { c ->
                                val chipInteraction = rememberBtecInteraction()
                                FilterChip(
                                    selected = category == c,
                                    onClick = { category = c },
                                    interactionSource = chipInteraction,
                                    modifier = Modifier
                                        .weight(1f)
                                        .pressScale(chipInteraction, pressedScale = 0.96f),
                                    label = {
                                        Text(
                                            text = when (c) {
                                                "Previous Questions" -> "Question & Solve"
                                                "Important Materials" -> "Important"
                                                "Other Resources" -> "Other"
                                                else -> c
                                            },
                                            fontSize = 11.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    },
                                )
                            }
                        }
                    }
                }

                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description (optional)") },
                    maxLines = 2,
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
                enabled = !submitting,
                shape = RoundedCornerShape(12.dp),
                interactionSource = submitInteraction,
                modifier = Modifier.pressScale(submitInteraction, pressedScale = 0.96f),
                onClick = {
                    val subj = selectedSubject
                    if (title.isBlank()) {
                        errorMsg = "Please enter a file name."
                        return@Button
                    }
                    if (subj == null) {
                        errorMsg = "Please select a subject."
                        return@Button
                    }
                    if (!isValidResourceUrl(url)) {
                        errorMsg = "Enter a valid https:// Google Drive URL."
                        return@Button
                    }
                    errorMsg = null
                    submitting = true
                    scope.launch {
                        try {
                            onSubmit(subj, title.trim(), url.trim(), category, description.trim())
                            onDismiss()
                        } catch (e: Exception) {
                            errorMsg = e.message ?: "Failed to submit. Please try again."
                        } finally {
                            submitting = false
                        }
                    }
                },
            ) {
                Text(if (submitting) "Submitting..." else "Submit")
            }
        },
        dismissButton = {
            TextButton(enabled = !submitting, onClick = onDismiss) {
                Text("Cancel")
            }
        },
    )
}
