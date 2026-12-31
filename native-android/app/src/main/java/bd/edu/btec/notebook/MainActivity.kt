package bd.edu.btec.notebook

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import bd.edu.btec.notebook.data.*
import bd.edu.btec.notebook.ui.*
import bd.edu.btec.notebook.ui.theme.BtecNotebookTheme
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

private val PDF_URL_REGEX = Regex("\\.pdf(\\?.*)?$", RegexOption.IGNORE_CASE)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        FirebaseApp.initializeApp(this)
        setContent {
            BtecNotebookApp(activity = this)
        }
    }
}

@Composable
private fun BtecNotebookApp(activity: ComponentActivity) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    val prefs = remember { context.getSharedPreferences("btec_prefs", Context.MODE_PRIVATE) }
    val repo = remember { BtecRepository() }

    var darkMode by remember { mutableStateOf(prefs.getBoolean("dark_mode", false)) }

    var activeTab by remember { mutableStateOf(AppTab.HOME) }
    var savedDept by remember { mutableStateOf(prefs.getString("last_dept", "YE") ?: "YE") }
    var savedLevel by remember { mutableIntStateOf(prefs.getInt("last_level", 1).coerceIn(1, 4)) }
    var savedTerm by remember { mutableIntStateOf(prefs.getInt("last_term", 1).coerceIn(1, 2)) }
    var openedSubject by remember { mutableStateOf<Subject?>(null) }
    var pdfTarget by remember { mutableStateOf<PdfViewerTarget?>(null) }

    val lightStatusBarOverlay = !darkMode && (openedSubject != null || pdfTarget != null)
    DisposableEffect(darkMode, lightStatusBarOverlay) {
        // Dark icons on white/light overlays; light icons over the dark blue header gradient
        val statusStyle = if (lightStatusBarOverlay) {
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        } else {
            SystemBarStyle.dark(Color.TRANSPARENT)
        }
        val navStyle = if (darkMode) {
            SystemBarStyle.dark(Color.TRANSPARENT)
        } else {
            SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        }
        activity.enableEdgeToEdge(
            statusBarStyle = statusStyle,
            navigationBarStyle = navStyle,
        )
        onDispose {}
    }

    var recentlyViewed by remember {
        mutableStateOf(loadRecentlyViewed(prefs))
    }

    fun recordViewed(item: RecentlyViewedItem) {
        val updated = (listOf(item) + recentlyViewed.filterNot { it.url == item.url }).take(10)
        recentlyViewed = updated
        saveRecentlyViewed(prefs, updated)
    }

    fun clearViewed() {
        recentlyViewed = emptyList()
        prefs.edit().remove("recently_viewed_json").apply()
    }

    var pinnedPdfs by remember {
        mutableStateOf(loadPinnedPdfs(prefs))
    }

    fun togglePin(item: RecentlyViewedItem) {
        val exists = pinnedPdfs.any { it.url == item.url }
        val updated = if (exists) {
            pinnedPdfs.filterNot { it.url == item.url }
        } else {
            listOf(item) + pinnedPdfs.filterNot { it.url == item.url }
        }
        pinnedPdfs = updated
        savePinnedPdfs(prefs, updated)
    }

    fun unpinPdf(url: String) {
        val updated = pinnedPdfs.filterNot { it.url == url }
        pinnedPdfs = updated
        savePinnedPdfs(prefs, updated)
    }

    fun updateDept(d: String) {
        savedDept = d
        prefs.edit().putString("last_dept", d).apply()
    }
    fun updateLevel(l: Int) {
        savedLevel = l
        prefs.edit().putInt("last_level", l).apply()
    }
    fun updateTerm(t: Int) {
        savedTerm = t
        prefs.edit().putInt("last_term", t).apply()
    }

    var addModalOpen by remember { mutableStateOf(false) }
    var addModalSubject by remember { mutableStateOf<Subject?>(null) }
    var addModalCategory by remember { mutableStateOf("Class Notes") }
    var pendingOpenAddAfterLogin by remember { mutableStateOf(false) }
    var reportTarget by remember { mutableStateOf<ReportPdfTarget?>(null) }

    val tabBackStack = remember { mutableStateListOf<AppTab>() }

    fun navigateToTab(next: AppTab) {
        openedSubject = null
        if (next != activeTab) {
            if (next == AppTab.HOME) {
                tabBackStack.clear()
            } else {
                if (tabBackStack.size > 15) tabBackStack.removeAt(0)
                tabBackStack.add(activeTab)
            }
            activeTab = next
        }
    }

    var user by remember { mutableStateOf<FirebaseUser?>(repo.auth.currentUser) }
    var isAdmin by remember { mutableStateOf(false) }

    // Intercept Android Back button/gesture across every screen, modal, PDF viewer, and tab
    BackHandler(enabled = reportTarget != null || pdfTarget != null || addModalOpen || openedSubject != null || tabBackStack.isNotEmpty() || activeTab != AppTab.HOME) {
        when {
            reportTarget != null -> reportTarget = null
            pdfTarget != null -> pdfTarget = null
            addModalOpen -> addModalOpen = false
            openedSubject != null -> openedSubject = null
            tabBackStack.isNotEmpty() -> {
                var prev: AppTab? = null
                while (tabBackStack.isNotEmpty()) {
                    val candidate = tabBackStack.removeAt(tabBackStack.lastIndex)
                    if (candidate != AppTab.ADMIN || isAdmin) {
                        prev = candidate
                        break
                    }
                }
                activeTab = prev ?: AppTab.HOME
            }
            activeTab != AppTab.HOME -> activeTab = AppTab.HOME
        }
    }

    val searchMap = remember {
        mutableStateMapOf(
            AppTab.HOME to "",
            AppTab.NOTES to "",
            AppTab.SAVED to "",
            AppTab.QUESTIONBANK to "",
            AppTab.BLOOD to "",
            AppTab.SYLLABUS to "",
            AppTab.ADMIN to "",
        )
    }

    var departments by remember { mutableStateOf<List<Department>>(emptyList()) }
    var subjects by remember { mutableStateOf<List<Subject>>(emptyList()) }
    var resources by remember { mutableStateOf<List<ResourceItem>>(emptyList()) }
    var labReports by remember { mutableStateOf<List<LabReportItem>>(emptyList()) }
    var syllabus by remember { mutableStateOf<List<SyllabusItem>>(emptyList()) }
    var bloodDonors by remember { mutableStateOf<List<BloodDonor>>(emptyList()) }
    var loadingPublic by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }

    var pendingResources by remember { mutableStateOf<List<ResourceItem>>(emptyList()) }
    var pendingLabs by remember { mutableStateOf<List<LabReportItem>>(emptyList()) }
    var pdfReports by remember { mutableStateOf<List<PdfReportItem>>(emptyList()) }
    var trashItems by remember { mutableStateOf<List<TrashItem>>(emptyList()) }

    var updateInfo by remember { mutableStateOf<AppUpdateInfo?>(null) }
    var updateDismissed by remember { mutableStateOf(false) }
    var isDownloadingUpdate by remember { mutableStateOf(false) }
    var updateProgress by remember { mutableStateOf(0f) }
    var downloadedApkFile by remember { mutableStateOf<File?>(null) }
    var needsInstallPermission by remember { mutableStateOf(false) }
    var updateError by remember { mutableStateOf<String?>(null) }

    fun openExternal(url: String) {
        try {
            val uri = Uri.parse(url)
            if (uri.scheme != "http" && uri.scheme != "https") {
                scope.launch { snackbarHostState.showSnackbar("Unsupported link scheme.") }
                return
            }
            val intent = Intent(Intent.ACTION_VIEW, uri)
            context.startActivity(intent)
        } catch (_: Exception) {
            scope.launch { snackbarHostState.showSnackbar("No app found to open this link.") }
        }
    }

    fun callNumber(phone: String) {
        try {
            val clean = phone.filter { it.isDigit() || it == '+' }
            if (clean.isEmpty()) {
                scope.launch { snackbarHostState.showSnackbar("Invalid phone number.") }
                return
            }
            context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean")))
        } catch (_: Exception) {
            scope.launch { snackbarHostState.showSnackbar("Could not open dialer.") }
        }
    }

    suspend fun refreshPublicData(forceRefresh: Boolean = true) {
        fun applyBundle(data: PublicDataBundle) {
            departments = data.departments
            subjects = data.subjects
            resources = data.resources
            labReports = data.labReports
            syllabus = data.syllabus
            bloodDonors = data.bloodDonors
        }

        loadError = null
        if (!forceRefresh) {
            val cached = withContext(Dispatchers.IO) {
                PublicDataCache.read(context)
            }
            if (cached != null) {
                applyBundle(cached)
                loadingPublic = false
                return
            }
            val assetCatalog = withContext(Dispatchers.IO) {
                PublicDataCache.readAssetCatalog(context)
            }
            if (assetCatalog != null) {
                applyBundle(assetCatalog)
                withContext(Dispatchers.IO) { PublicDataCache.write(context, assetCatalog) }
                loadingPublic = false
                return
            }
        }
        loadingPublic = true
        try {
            val data = repo.loadPublicData()
            applyBundle(data)
            withContext(Dispatchers.IO) { PublicDataCache.write(context, data) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val stale = withContext(Dispatchers.IO) {
                PublicDataCache.read(context, maxAgeMs = 0L) ?: PublicDataCache.readAssetCatalog(context)
            }
            if (stale != null) {
                applyBundle(stale)
            } else {
                loadError = e.message ?: "Unable to load resources. Check internet connection."
            }
        } finally {
            loadingPublic = false
        }
    }

    LaunchedEffect(Unit) { refreshPublicData(forceRefresh = false) }
    LaunchedEffect(Unit) {
        updateInfo = AppUpdater.checkForUpdate(context)
    }

    // Keep Compose user state synced with FirebaseAuth
    DisposableEffect(repo.auth) {
        val listener = com.google.firebase.auth.FirebaseAuth.AuthStateListener { auth ->
            user = auth.currentUser
        }
        repo.auth.addAuthStateListener(listener)
        onDispose { repo.auth.removeAuthStateListener(listener) }
    }

    // Native browser-free Google Sign-In via Google Play Services
    val webClientId = remember {
        val id = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
        if (id != 0) context.getString(id) else ""
    }
    val gso = remember(webClientId) {
        GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN).apply {
            if (webClientId.isNotBlank()) requestIdToken(webClientId)
            requestEmail()
        }.build()
    }
    val googleSignInClient = remember(gso) { GoogleSignIn.getClient(context, gso) }

    val signInLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode == Activity.RESULT_CANCELED && result.data == null) {
            pendingOpenAddAfterLogin = false
            scope.launch { snackbarHostState.showSnackbar("Google Sign-In cancelled.") }
            return@rememberLauncherForActivityResult
        }
        val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
        try {
            val account = task.getResult(ApiException::class.java)
            val idToken = account.idToken ?: throw IllegalStateException("Google Sign-In configuration missing ID token.")
            val cred = GoogleAuthProvider.getCredential(idToken, null)
            scope.launch {
                try {
                    val authRes = repo.auth.signInWithCredential(cred).await()
                    user = authRes.user
                    snackbarHostState.showSnackbar("Signed in as ${authRes.user?.displayName ?: "Google User"}")
                    if (pendingOpenAddAfterLogin) {
                        pendingOpenAddAfterLogin = false
                        addModalOpen = true
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    pendingOpenAddAfterLogin = false
                    snackbarHostState.showSnackbar("Sign-in failed: ${e.message ?: "Please try again."}")
                }
            }
        } catch (e: ApiException) {
            pendingOpenAddAfterLogin = false
            val msg = when (e.statusCode) {
                CommonStatusCodes.CANCELED, 12501 -> "Google Sign-In cancelled."
                CommonStatusCodes.NETWORK_ERROR -> "Network error during Google Sign-In. Check connection."
                else -> "Google Sign-In failed (code ${e.statusCode})."
            }
            scope.launch { snackbarHostState.showSnackbar(msg) }
        } catch (e: Exception) {
            pendingOpenAddAfterLogin = false
            scope.launch { snackbarHostState.showSnackbar(e.message ?: "Google Sign-In unavailable.") }
        }
    }

    fun startGoogleSignIn() {
        if (webClientId.isBlank()) {
            pendingOpenAddAfterLogin = false
            scope.launch { snackbarHostState.showSnackbar("Google Sign-In is not configured in this build.") }
            return
        }
        googleSignInClient.signOut().addOnCompleteListener {
            try {
                signInLauncher.launch(googleSignInClient.signInIntent)
            } catch (_: Exception) {
                pendingOpenAddAfterLogin = false
                scope.launch { snackbarHostState.showSnackbar("Google Sign-In unavailable on this device.") }
            }
        }
    }

    // Track auth state + admin role + realtime pending queues safely with auto-cancellation
    LaunchedEffect(user?.uid) {
        val currentUser = user
        isAdmin = false
        pendingResources = emptyList()
        pendingLabs = emptyList()
        pdfReports = emptyList()
        trashItems = emptyList()
        if (currentUser == null) {
            if (activeTab == AppTab.ADMIN) activeTab = AppTab.HOME
            return@LaunchedEffect
        }
        val allowed = try {
            repo.checkIsAdmin(currentUser)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            false
        }
        if (repo.auth.currentUser?.uid != currentUser.uid) return@LaunchedEffect
        isAdmin = allowed
        if (!allowed) {
            if (activeTab == AppTab.ADMIN) activeTab = AppTab.HOME
            return@LaunchedEffect
        }
        val resReg = repo.listenPendingResources(
            onData = { pendingResources = it },
            onError = { },
        )
        val labReg = repo.listenPendingLabs(
            onData = { pendingLabs = it },
            onError = { },
        )
        val reportReg = repo.listenPdfReports(
            onData = { pdfReports = it },
            onError = { },
        )
        val trashReg = repo.listenTrash(
            onData = { trashItems = it },
            onError = { },
        )
        try {
            kotlinx.coroutines.awaitCancellation()
        } finally {
            resReg.remove()
            labReg.remove()
            reportReg.remove()
            trashReg.remove()
        }
    }

    val activeOpened = openedSubject

    val (title, placeholder) = when (activeTab) {
        AppTab.HOME -> "BTEC NOTEBOOK" to "Search notes, syllabus, pinned..."
        AppTab.NOTES -> "Notes" to "Search any subject or code..."
        AppTab.SAVED -> "Pinned" to "Search pinned PDFs..."
        AppTab.QUESTIONBANK -> "Questionbank" to "Search past exams or subject..."
        AppTab.BLOOD -> "Blood Donors" to "Search blood group or location..."
        AppTab.SYLLABUS -> "Syllabus" to ""
        AppTab.ADMIN -> "Admin Panel" to "Search resources, syllabus, subjects..."
    }

    fun requestAddFile(subject: Subject?, category: String) {
        addModalSubject = subject
        addModalCategory = category
        if (repo.auth.currentUser == null) {
            pendingOpenAddAfterLogin = true
            startGoogleSignIn()
        } else {
            addModalOpen = true
        }
    }

    val activePdf = pdfTarget
    fun openSmart(url: String) {
        val matchedRes = resources.firstOrNull { it.url == url }
        val matchedSyl = syllabus.firstOrNull { it.url == url }
        val label = matchedRes?.title ?: matchedSyl?.title ?: "PDF Document"
        val code = matchedRes?.subjectCode ?: matchedSyl?.subjectCode ?: "DOC"
        val platform = matchedRes?.platform ?: matchedSyl?.platform ?: detectPlatform(url)
        val cat = matchedRes?.category ?: if (matchedSyl != null) "Syllabus" else ""

        recordViewed(
            RecentlyViewedItem(
                title = label,
                subjectCode = code,
                platform = platform,
                url = url,
                category = cat,
                viewedAt = nowIsoUtc(),
            )
        )

        val isDriveFile = extractDriveFileId(url) != null
        val isPdfUrl = PDF_URL_REGEX.containsMatchIn(url)
        if (isDriveFile || isPdfUrl) {
            pdfTarget = PdfViewerTarget(
                title = label,
                originalUrl = url,
                subjectCode = code,
                platform = platform,
                category = cat,
            )
        } else {
            openExternal(url)
        }
    }

    fun openSyllabusPdf(item: SyllabusItem) {
        val direct = "https://btec-notebook-844426524507.asia-east1.run.app/download/syllabus/BTEC-Syllabus-${item.department}-L${item.level}-T${item.term}.pdf"
        recordViewed(
            RecentlyViewedItem(
                title = item.title,
                subjectCode = item.subjectCode,
                platform = "Drive",
                url = item.url,
                category = "Syllabus",
                viewedAt = nowIsoUtc(),
                directPdfUrl = direct,
            )
        )
        pdfTarget = PdfViewerTarget(
            title = item.title,
            originalUrl = item.url,
            directPdfUrl = direct,
            subjectCode = item.subjectCode,
            platform = "Drive",
            category = "Syllabus",
        )
    }

    fun openRecentItem(item: RecentlyViewedItem) {
        recordViewed(item.copy(viewedAt = nowIsoUtc()))
        val isDriveFile = extractDriveFileId(item.url) != null
        val isPdfUrl = PDF_URL_REGEX.containsMatchIn(item.url)
        if (!item.directPdfUrl.isNullOrBlank() || isDriveFile || isPdfUrl) {
            pdfTarget = PdfViewerTarget(
                title = item.title,
                originalUrl = item.url,
                directPdfUrl = item.directPdfUrl,
                subjectCode = item.subjectCode,
                platform = item.platform,
                category = item.category,
            )
        } else {
            openExternal(item.url)
        }
    }

    fun openReportForResource(r: ResourceItem) {
        reportTarget = ReportPdfTarget(
            resourceId = r.id,
            title = r.title,
            url = r.url,
            department = r.department,
            level = r.level,
            term = r.term,
            subjectCode = r.subjectCode,
            category = r.category,
        )
    }

    fun openReportForRecent(item: RecentlyViewedItem) {
        val matched = resources.firstOrNull { it.url == item.url }
        if (matched != null) {
            openReportForResource(matched)
        } else {
            reportTarget = ReportPdfTarget(
                title = item.title,
                url = item.url,
                subjectCode = item.subjectCode.ifBlank { "UNKNOWN" },
                category = if (item.category in RESOURCE_CATEGORIES) item.category else "Class Notes",
            )
        }
    }

    val tabStateHolder = rememberSaveableStateHolder()

    BtecNotebookTheme(darkTheme = darkMode) {
        Box(modifier = Modifier.fillMaxSize()) {
            // Layer 1: Always-mounted Scaffold so scroll position & filters are preserved
            // across Subject views, PDF Viewer overlays, and tab switches.
            Scaffold(
                modifier = Modifier
                    .fillMaxSize()
                    .then(
                        if (activeOpened != null || activePdf != null) Modifier.clearAndSetSemantics {}
                        else Modifier
                    ),
                containerColor = MaterialTheme.colorScheme.surface,
                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                snackbarHost = { SnackbarHost(snackbarHostState) },
                topBar = {
                    BtecTopHeader(
                        title = title,
                        searchPlaceholder = placeholder,
                        searchQuery = searchMap[activeTab].orEmpty(),
                        onSearchChange = { searchMap[activeTab] = it },
                        user = user,
                        isAdmin = isAdmin,
                        pendingCount = pendingResources.size + pendingLabs.size + pdfReports.size,
                        darkMode = darkMode,
                        onToggleDarkMode = {
                            darkMode = !darkMode
                            prefs.edit().putBoolean("dark_mode", darkMode).apply()
                        },
                        onSignIn = { startGoogleSignIn() },
                        onSignOut = {
                            repo.auth.signOut()
                            googleSignInClient.signOut()
                            user = null
                            isAdmin = false
                            openedSubject = null
                            tabBackStack.clear()
                            tabStateHolder.removeState(AppTab.ADMIN.name)
                            activeTab = AppTab.HOME
                            scope.launch { snackbarHostState.showSnackbar("Signed out.") }
                        },
                        onOpenAdmin = {
                            if (isAdmin) {
                                navigateToTab(AppTab.ADMIN)
                            }
                        },
                        onLogoClick = {
                            navigateToTab(AppTab.HOME)
                        },
                        showSearchBar = activeTab != AppTab.SYLLABUS,
                    )
                },
                bottomBar = {
                    BtecBottomNav(
                        activeTab = if (activeTab == AppTab.ADMIN) AppTab.HOME else activeTab,
                        onSelect = { navigateToTab(it) },
                    )
                },
            ) { innerPadding ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal)),
                ) {
                    AnimatedContent(
                        targetState = activeTab,
                        transitionSpec = { BtecMotion.screenEnter togetherWith BtecMotion.screenExit },
                        label = "tabSwitch",
                    ) { currentTab ->
                        tabStateHolder.SaveableStateProvider(key = currentTab.name) {
                            when {
                                loadError != null && departments.isEmpty() && currentTab != AppTab.HOME && currentTab != AppTab.SAVED -> {
                                    Column(
                                        modifier = Modifier.fillMaxSize().padding(24.dp),
                                        verticalArrangement = Arrangement.Center,
                                    ) {
                                        Text(
                                            loadError!!,
                                            color = MaterialTheme.colorScheme.error,
                                            modifier = Modifier.padding(bottom = 12.dp),
                                        )
                                        Button(onClick = { scope.launch { refreshPublicData() } }) {
                                            Text("Retry")
                                        }
                                    }
                                }

                                currentTab == AppTab.HOME -> HomeScreen(
                        departments = departments,
                        subjects = subjects,
                        resources = resources,
                        recentlyViewed = recentlyViewed,
                        searchQuery = searchMap[AppTab.HOME].orEmpty(),
                        loading = loadingPublic,
                        darkMode = darkMode,
                        onOpenUrl = ::openSmart,
                        onOpenRecent = ::openRecentItem,
                        onClearRecent = ::clearViewed,
                        onReportResource = ::openReportForResource,
                        onReportRecent = ::openReportForRecent,
                        onNavigateDept = { dept ->
                            updateDept(dept)
                            navigateToTab(AppTab.NOTES)
                        },
                        onOpenSubject = { subj -> openedSubject = subj },
                        onNavigateTab = { tab ->
                            navigateToTab(tab)
                        },
                        onQuickAdd = { requestAddFile(null, "Class Notes") },
                    )

                    currentTab == AppTab.NOTES -> NotesScreen(
                        subjects = subjects,
                        resources = resources,
                        searchQuery = searchMap[AppTab.NOTES].orEmpty(),
                        loading = loadingPublic,
                        darkMode = darkMode,
                        selectedDept = savedDept,
                        selectedLevel = savedLevel,
                        selectedTerm = savedTerm,
                        onSelectDept = ::updateDept,
                        onSelectLevel = ::updateLevel,
                        onSelectTerm = ::updateTerm,
                        onOpenSubject = { subj -> openedSubject = subj },
                    )

                    currentTab == AppTab.SAVED -> SavedPdfsScreen(
                        pinnedPdfs = pinnedPdfs,
                        searchQuery = searchMap[AppTab.SAVED].orEmpty(),
                        darkMode = darkMode,
                        onOpenPinned = ::openRecentItem,
                        onUnpin = ::unpinPdf,
                        onReportPinned = ::openReportForRecent,
                        onBrowseNotes = { navigateToTab(AppTab.NOTES) },
                    )

                    currentTab == AppTab.QUESTIONBANK -> QuestionbankScreen(
                        resources = resources,
                        searchQuery = searchMap[AppTab.QUESTIONBANK].orEmpty(),
                        darkMode = darkMode,
                        onOpenUrl = ::openSmart,
                        onSubmitPdf = { requestAddFile(null, "Previous Questions") },
                        onReportResource = ::openReportForResource,
                    )

                    currentTab == AppTab.BLOOD -> BloodScreen(
                        bloodDonors = bloodDonors,
                        searchQuery = searchMap[AppTab.BLOOD].orEmpty(),
                        loading = loadingPublic,
                        darkMode = darkMode,
                        onCallDonor = ::callNumber,
                    )

                    currentTab == AppTab.SYLLABUS -> SyllabusScreen(
                        syllabus = syllabus,
                        selectedDept = savedDept,
                        onSelectDept = ::updateDept,
                        loading = loadingPublic,
                        darkMode = darkMode,
                        onOpenSyllabusPdf = ::openSyllabusPdf,
                    )

                    currentTab == AppTab.ADMIN && isAdmin -> AdminPanelScreen(
                        departmentsCount = departments.size,
                        subjects = subjects,
                        resources = resources,
                        pendingResources = pendingResources,
                        pendingLabs = pendingLabs,
                        pdfReports = pdfReports,
                        trashItems = trashItems,
                        syllabus = syllabus,
                        bloodDonors = bloodDonors,
                        searchQuery = searchMap[AppTab.ADMIN].orEmpty(),
                        darkMode = darkMode,
                        onOpenUrl = ::openExternal,
                        onApproveReport = { report ->
                            scope.launch {
                                try {
                                    val targetRes = (if (report.resourceId.isNotBlank()) resources.firstOrNull { it.id == report.resourceId } else null)
                                        ?: resources.firstOrNull { it.url == report.resourceUrl }
                                    repo.approvePdfReport(report, targetRes)
                                    val msg = when (report.action) {
                                        "remove" -> "PDF moved to Trash (30 days)."
                                        "rename" -> "PDF name updated from report."
                                        else -> "PDF moved to new location."
                                    }
                                    snackbarHostState.showSnackbar(msg)
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Report error: ${e.message}")
                                }
                            }
                        },
                        onRejectReport = { id ->
                            scope.launch {
                                try {
                                    repo.rejectPdfReport(id)
                                    snackbarHostState.showSnackbar("Report dismissed.")
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onRestoreTrash = { item ->
                            scope.launch {
                                try {
                                    repo.restoreTrash(item)
                                    snackbarHostState.showSnackbar("Restored \"${item.title}\".")
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Restore failed: ${e.message}")
                                }
                            }
                        },
                        onDeleteTrashForever = { id ->
                            scope.launch {
                                try {
                                    repo.deleteTrashForever(id)
                                    snackbarHostState.showSnackbar("Permanently deleted.")
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onCleanExpiredTrash = {
                            scope.launch {
                                try {
                                    val count = repo.cleanExpiredTrash(trashItems)
                                    snackbarHostState.showSnackbar("Cleaned $count expired item(s).")
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Clean failed: ${e.message}")
                                }
                            }
                        },
                        onApproveResource = { id ->
                            scope.launch {
                                try {
                                    repo.approveResource(id)
                                    snackbarHostState.showSnackbar("Approved and published.")
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onRejectResource = { id ->
                            scope.launch {
                                try {
                                    repo.deleteResource(id)
                                    snackbarHostState.showSnackbar("Rejected and deleted.")
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onApproveLab = { id ->
                            scope.launch {
                                try {
                                    repo.approveLab(id)
                                    snackbarHostState.showSnackbar("Lab report approved.")
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onRejectLab = { id ->
                            scope.launch {
                                try {
                                    repo.deleteLab(id)
                                    snackbarHostState.showSnackbar("Lab report deleted.")
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onCreateResource = { subj, t, u, c, d ->
                            val current = repo.auth.currentUser ?: throw IllegalStateException("Admin sign-in required.")
                            repo.createResourceAdmin(current, subj, t, u, c, d)
                            snackbarHostState.showSnackbar("Resource published.")
                            refreshPublicData()
                        },
                        onUpdateResource = { item, t, u, c, d, dept, lvl, term, code ->
                            repo.updateResourceAdmin(item.id, t, u, c, d, dept, lvl, term, code, item.status)
                            snackbarHostState.showSnackbar("Resource updated.")
                            refreshPublicData()
                        },
                        onDeleteResource = { id ->
                            scope.launch {
                                try {
                                    repo.deleteResource(id)
                                    snackbarHostState.showSnackbar("Resource deleted.")
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onCreateSyllabus = { dept, lvl, term, code, subjName, t, u ->
                            repo.createSyllabusAdmin(dept, lvl, term, code, subjName, t, u)
                            snackbarHostState.showSnackbar("Syllabus PDF added.")
                            refreshPublicData()
                        },
                        onUpdateSyllabus = { id, dept, lvl, term, code, subjName, t, u ->
                            repo.updateSyllabusAdmin(id, dept, lvl, term, code, subjName, t, u)
                            snackbarHostState.showSnackbar("Syllabus PDF updated.")
                            refreshPublicData()
                        },
                        onDeleteSyllabus = { id ->
                            scope.launch {
                                try {
                                    repo.deleteSyllabusAdmin(id)
                                    snackbarHostState.showSnackbar("Syllabus PDF deleted.")
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onCreateSubject = { code, name, dept, lvl, term, practical ->
                            repo.createSubjectAdmin(code, name, dept, lvl, term, practical)
                            snackbarHostState.showSnackbar("Subject added.")
                            refreshPublicData()
                        },
                        onUpdateSubject = { id, code, name, dept, lvl, term, practical ->
                            repo.updateSubjectAdmin(id, code, name, dept, lvl, term, practical)
                            snackbarHostState.showSnackbar("Subject updated.")
                            refreshPublicData()
                        },
                        onDeleteSubject = { id ->
                            scope.launch {
                                try {
                                    repo.deleteSubjectAdmin(id)
                                    snackbarHostState.showSnackbar("Subject deleted.")
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                        onCreateDonor = { name, bg, phone, loc, dept, batch, avail ->
                            repo.createDonorAdmin(name, bg, phone, loc, dept, batch, avail)
                            snackbarHostState.showSnackbar("Blood donor added.")
                            refreshPublicData()
                        },
                        onUpdateDonor = { id, name, bg, phone, loc, dept, batch, avail ->
                            repo.updateDonorAdmin(id, name, bg, phone, loc, dept, batch, avail)
                            snackbarHostState.showSnackbar("Blood donor updated.")
                            refreshPublicData()
                        },
                        onDeleteDonor = { id ->
                            scope.launch {
                                try {
                                    repo.deleteDonorAdmin(id)
                                    snackbarHostState.showSnackbar("Blood donor deleted.")
                                    refreshPublicData()
                                } catch (e: Exception) {
                                    snackbarHostState.showSnackbar("Failed: ${e.message}")
                                }
                            }
                        },
                    )
                            }
                        }
                    }
                }
            }

            // Layer 2: SubjectDetail overlay stays mounted beneath PdfViewer so Back restores exact scroll
            var lastOpenedSubject by remember { mutableStateOf<Subject?>(null) }
            if (activeOpened != null) lastOpenedSubject = activeOpened
            AnimatedVisibility(
                visible = activeOpened != null,
                enter = BtecMotion.screenEnter,
                exit = BtecMotion.screenExit,
                label = "subjectDetailOverlay",
            ) {
                val subj = activeOpened ?: lastOpenedSubject ?: return@AnimatedVisibility
                Surface(
                    modifier = Modifier
                        .fillMaxSize()
                        .then(if (activePdf != null) Modifier.clearAndSetSemantics {} else Modifier),
                    color = MaterialTheme.colorScheme.surface,
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        Box(
                            modifier = Modifier
                                .matchParentSize()
                                .clickable(
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ) {},
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .windowInsetsPadding(WindowInsets.systemBars.union(WindowInsets.displayCutout)),
                        ) {
                            SubjectDetailScreen(
                                subject = subj,
                                resources = resources,
                                darkMode = darkMode,
                                onBack = { openedSubject = null },
                                onOpenUrl = ::openSmart,
                                onAddFile = { cat -> requestAddFile(subj, cat) },
                                onReportResource = ::openReportForResource,
                            )
                        }
                    }
                }
            }

            // Layer 3: Full-screen PDF viewer overlay preserves exact scroll on SubjectDetail & all tabs
            var lastPdfTarget by remember { mutableStateOf<PdfViewerTarget?>(null) }
            if (activePdf != null) lastPdfTarget = activePdf
            AnimatedVisibility(
                visible = activePdf != null,
                enter = BtecMotion.popEnter,
                exit = BtecMotion.popExit,
                label = "pdfViewerOverlay",
            ) {
                val pdf = activePdf ?: lastPdfTarget ?: return@AnimatedVisibility
                val isCurrentlyPinned = pinnedPdfs.any { it.url == pdf.originalUrl }
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.surface,
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        Box(
                            modifier = Modifier
                                .matchParentSize()
                                .clickable(
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ) {},
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .windowInsetsPadding(WindowInsets.systemBars.union(WindowInsets.displayCutout)),
                        ) {
                            PdfViewerScreen(
                                target = pdf,
                                isPinned = isCurrentlyPinned,
                                onTogglePin = {
                                    togglePin(
                                        RecentlyViewedItem(
                                            title = pdf.title,
                                            subjectCode = pdf.subjectCode,
                                            platform = pdf.platform,
                                            url = pdf.originalUrl,
                                            category = pdf.category,
                                            viewedAt = nowIsoUtc(),
                                            directPdfUrl = pdf.directPdfUrl,
                                        )
                                    )
                                },
                                onReport = {
                                    val matched = resources.firstOrNull { it.url == pdf.originalUrl }
                                    if (matched != null) {
                                        openReportForResource(matched)
                                    } else {
                                        reportTarget = ReportPdfTarget(
                                            title = pdf.title,
                                            url = pdf.originalUrl,
                                            subjectCode = pdf.subjectCode.ifBlank { "UNKNOWN" },
                                            category = if (pdf.category in RESOURCE_CATEGORIES) pdf.category else "Class Notes",
                                        )
                                    }
                                },
                                onBack = { pdfTarget = null },
                                onOpenExternal = ::openExternal,
                            )
                        }
                    }
                }
            }
        }

        if (addModalOpen) {
            AddResourceSheet(
                subjects = subjects,
                initialSubject = addModalSubject,
                defaultCategory = addModalCategory,
                onDismiss = { addModalOpen = false },
                onSubmit = { subj, t, u, c, d ->
                    val current = repo.auth.currentUser ?: throw IllegalStateException("Please sign in first.")
                    repo.submitPendingResource(current, subj, t, u, c, d)
                    snackbarHostState.showSnackbar("Submitted! Will appear after Admin approval.")
                },
            )
        }

        val activeReport = reportTarget
        if (activeReport != null) {
            ReportPdfDialog(
                target = activeReport,
                resources = resources,
                subjects = subjects,
                onDismiss = { reportTarget = null },
                onSubmit = { resId, resTitle, resUrl, cDept, cLvl, cTerm, cCode, cCat, action, reason, sTitle, sDept, sLvl, sTerm, sCode, sCat ->
                    repo.submitPdfReport(
                        resourceId = resId,
                        resourceTitle = resTitle,
                        resourceUrl = resUrl,
                        currentDepartment = cDept,
                        currentLevel = cLvl,
                        currentTerm = cTerm,
                        currentSubjectCode = cCode,
                        currentCategory = cCat,
                        action = action,
                        reason = reason,
                        suggestedTitle = sTitle,
                        suggestedDepartment = sDept,
                        suggestedLevel = sLvl,
                        suggestedTerm = sTerm,
                        suggestedSubjectCode = sCode,
                        suggestedCategory = sCat,
                    )
                    snackbarHostState.showSnackbar("Report submitted! An Admin will review it shortly.")
                },
            )
        }

        val pendingUpdate = updateInfo
        if (pendingUpdate != null && (!updateDismissed || pendingUpdate.mandatory)) {
            val currentVer = remember { AppUpdater.getCurrentVersionName(context) }
            var resumeTick by remember { mutableIntStateOf(0) }
            val lifecycleOwner = androidx.compose.ui.platform.LocalLifecycleOwner.current
            DisposableEffect(lifecycleOwner) {
                val obs = androidx.lifecycle.LifecycleEventObserver { _, event ->
                    if (event == androidx.lifecycle.Lifecycle.Event.ON_RESUME) {
                        resumeTick++
                    }
                }
                lifecycleOwner.lifecycle.addObserver(obs)
                onDispose { lifecycleOwner.lifecycle.removeObserver(obs) }
            }
            val canInstallNow = remember(resumeTick, downloadedApkFile) {
                AppUpdater.canInstallPackages(context)
            }
            AlertDialog(
                onDismissRequest = {
                    if (!pendingUpdate.mandatory && !isDownloadingUpdate) {
                        updateDismissed = true
                    }
                },
                shape = RoundedCornerShape(16.dp),
                title = {
                    Text(
                        text = "Update Available (v${pendingUpdate.versionName})",
                        fontWeight = FontWeight.Bold,
                    )
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Current: v$currentVer → New: v${pendingUpdate.versionName}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            text = pendingUpdate.changelog,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        AnimatedVisibility(
                            visible = isDownloadingUpdate,
                            enter = BtecMotion.bannerEnter,
                            exit = BtecMotion.bannerExit,
                            label = "updateDownloadProgress",
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Spacer(Modifier.height(4.dp))
                                LinearProgressIndicator(
                                    progress = { updateProgress },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Text(
                                    text = "Downloading update... ${(updateProgress * 100).toInt()}%",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                            }
                        }
                        AnimatedVisibility(
                            visible = needsInstallPermission && downloadedApkFile != null,
                            enter = BtecMotion.bannerEnter,
                            exit = BtecMotion.bannerExit,
                            label = "updatePermissionHint",
                        ) {
                            Text(
                                text = "Allow \"Install unknown apps\" for BTEC NOTEBOOK once, then return and tap Install Update.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                        AnimatedVisibility(
                            visible = updateError != null,
                            enter = BtecMotion.bannerEnter,
                            exit = BtecMotion.bannerExit,
                            label = "updateErrorBanner",
                        ) {
                            Text(
                                text = updateError.orEmpty(),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.error,
                            )
                        }
                    }
                },
                confirmButton = {
                    val apkReady = downloadedApkFile
                    Button(
                        enabled = !isDownloadingUpdate,
                        onClick = {
                            updateError = null
                            if (apkReady != null && apkReady.exists()) {
                                if (AppUpdater.canInstallPackages(context)) {
                                    needsInstallPermission = false
                                    try {
                                        AppUpdater.installApk(context, apkReady)
                                    } catch (e: Exception) {
                                        updateError = e.message ?: "Could not open installer."
                                    }
                                } else {
                                    needsInstallPermission = true
                                    try {
                                        AppUpdater.openInstallPermissionSettings(context)
                                    } catch (e: Exception) {
                                        updateError = e.message ?: "Could not open permission settings."
                                    }
                                }
                            } else {
                                isDownloadingUpdate = true
                                updateProgress = 0f
                                scope.launch {
                                    try {
                                        val file = AppUpdater.downloadApk(
                                            context = context,
                                            apkUrl = pendingUpdate.apkUrl,
                                            onProgress = { p -> updateProgress = p },
                                        )
                                        downloadedApkFile = file
                                        if (AppUpdater.canInstallPackages(context)) {
                                            needsInstallPermission = false
                                            AppUpdater.installApk(context, file)
                                        } else {
                                            needsInstallPermission = true
                                        }
                                    } catch (e: Exception) {
                                        updateError = e.message ?: "Download failed. Please try again."
                                    } finally {
                                        isDownloadingUpdate = false
                                    }
                                }
                            }
                        },
                    ) {
                        val label = when {
                            isDownloadingUpdate -> "Downloading..."
                            apkReady != null && apkReady.exists() && needsInstallPermission && !canInstallNow -> "Allow & Install"
                            apkReady != null && apkReady.exists() -> "Install Update"
                            else -> "Update Now"
                        }
                        Text(label)
                    }
                },
                dismissButton = {
                    if (!pendingUpdate.mandatory && !isDownloadingUpdate) {
                        TextButton(onClick = { updateDismissed = true }) {
                            Text("Later")
                        }
                    }
                },
            )
        }
    }
}

private fun loadRecentlyViewed(prefs: android.content.SharedPreferences): List<RecentlyViewedItem> {
    return try {
        val raw = prefs.getString("recently_viewed_json", null) ?: return emptyList()
        val arr = JSONArray(raw)
        buildList {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val url = obj.optString("url", "")
                if (url.isBlank()) continue
                add(
                    RecentlyViewedItem(
                        title = obj.optString("title", "Document"),
                        subjectCode = obj.optString("subjectCode", "DOC"),
                        platform = obj.optString("platform", "Drive"),
                        url = url,
                        category = obj.optString("category", ""),
                        viewedAt = obj.optString("viewedAt", ""),
                        directPdfUrl = obj.optString("directPdfUrl", "").ifBlank { null },
                    )
                )
            }
        }.take(10)
    } catch (_: Exception) {
        emptyList()
    }
}

private fun saveRecentlyViewed(prefs: android.content.SharedPreferences, items: List<RecentlyViewedItem>) {
    try {
        val arr = JSONArray()
        items.take(10).forEach { item ->
            arr.put(
                JSONObject().apply {
                    put("title", item.title)
                    put("subjectCode", item.subjectCode)
                    put("platform", item.platform)
                    put("url", item.url)
                    put("category", item.category)
                    put("viewedAt", item.viewedAt)
                    if (!item.directPdfUrl.isNullOrBlank()) put("directPdfUrl", item.directPdfUrl)
                }
            )
        }
        prefs.edit().putString("recently_viewed_json", arr.toString()).apply()
    } catch (_: Exception) {
    }
}

private fun loadPinnedPdfs(prefs: android.content.SharedPreferences): List<RecentlyViewedItem> {
    return try {
        val raw = prefs.getString("pinned_pdfs_json", null) ?: return emptyList()
        val arr = JSONArray(raw)
        buildList {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val url = obj.optString("url", "")
                if (url.isBlank()) continue
                add(
                    RecentlyViewedItem(
                        title = obj.optString("title", "Document"),
                        subjectCode = obj.optString("subjectCode", "PDF"),
                        platform = obj.optString("platform", "Drive"),
                        url = url,
                        category = obj.optString("category", ""),
                        viewedAt = obj.optString("viewedAt", ""),
                        directPdfUrl = obj.optString("directPdfUrl", "").ifBlank { null },
                    )
                )
            }
        }
    } catch (_: Exception) {
        emptyList()
    }
}

private fun savePinnedPdfs(prefs: android.content.SharedPreferences, items: List<RecentlyViewedItem>) {
    try {
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(
                JSONObject().apply {
                    put("title", item.title)
                    put("subjectCode", item.subjectCode)
                    put("platform", item.platform)
                    put("url", item.url)
                    put("category", item.category)
                    put("viewedAt", item.viewedAt)
                    if (!item.directPdfUrl.isNullOrBlank()) put("directPdfUrl", item.directPdfUrl)
                }
            )
        }
        prefs.edit().putString("pinned_pdfs_json", arr.toString()).apply()
    } catch (_: Exception) {
    }
}

