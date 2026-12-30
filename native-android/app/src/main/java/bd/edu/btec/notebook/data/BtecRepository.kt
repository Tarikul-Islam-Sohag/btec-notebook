package bd.edu.btec.notebook.data

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.tasks.await

data class PublicDataBundle(
    val departments: List<Department>,
    val subjects: List<Subject>,
    val resources: List<ResourceItem>,
    val labReports: List<LabReportItem>,
    val syllabus: List<SyllabusItem>,
    val bloodDonors: List<BloodDonor>,
)

class BtecRepository {
    val auth: FirebaseAuth = FirebaseAuth.getInstance()
    val db: FirebaseFirestore = FirebaseFirestore.getInstance()

    private fun DocumentSnapshot.safeString(field: String, default: String = ""): String =
        when (val v = get(field)) {
            is String -> v
            is Number, is Boolean -> v.toString()
            else -> default
        }

    private fun DocumentSnapshot.safeStringOrNull(field: String): String? =
        when (val v = get(field)) {
            is String -> v
            is Number, is Boolean -> v.toString()
            else -> null
        }

    private fun DocumentSnapshot.safeInt(field: String, default: Int): Int =
        when (val v = get(field)) {
            is Number -> v.toInt()
            is String -> v.trim().toIntOrNull() ?: default
            else -> default
        }

    private fun DocumentSnapshot.safeIntOrNull(field: String): Int? =
        when (val v = get(field)) {
            is Number -> v.toInt()
            is String -> v.trim().toIntOrNull()
            else -> null
        }

    private fun DocumentSnapshot.safeBool(field: String, default: Boolean = false): Boolean =
        when (val v = get(field)) {
            is Boolean -> v
            is String -> v.equals("true", ignoreCase = true)
            else -> default
        }

    suspend fun loadPublicData(): PublicDataBundle = coroutineScope {
        val deptD = async { db.collection("departments").get().await() }
        val subjD = async { db.collection("subjects").get().await() }
        val resD = async {
            db.collection("resources").whereEqualTo("status", "approved").get().await()
        }
        val labD = async {
            db.collection("labReports").whereEqualTo("status", "approved").get().await()
        }
        val sylD = async { db.collection("syllabus").get().await() }
        val donorD = async { db.collection("bloodDonors").get().await() }

        val departments = deptD.await().documents.map { d ->
            Department(
                id = d.id,
                code = d.safeString("code"),
                name = d.safeString("name"),
                description = d.safeString("description"),
                icon = d.safeString("icon", "school").ifBlank { "school" },
                order = d.safeInt("order", 0),
            )
        }.sortedBy { it.order }

        val subjects = subjD.await().documents.map { d ->
            Subject(
                id = d.id,
                code = d.safeString("code"),
                name = d.safeString("name"),
                department = d.safeString("department", "AE").ifBlank { "AE" },
                level = d.safeInt("level", 1),
                term = d.safeInt("term", 1),
                isPractical = d.safeBool("isPractical", false),
            )
        }

        val resources = resD.await().documents.map { d ->
            ResourceItem(
                id = d.id,
                title = d.safeString("title"),
                description = d.safeString("description"),
                platform = d.safeString("platform", "Drive").ifBlank { "Drive" },
                url = d.safeString("url"),
                category = d.safeString("category", "Class Notes").ifBlank { "Class Notes" },
                department = d.safeString("department", "AE").ifBlank { "AE" },
                level = d.safeInt("level", 1),
                term = d.safeInt("term", 1),
                subjectCode = d.safeString("subjectCode"),
                status = d.safeString("status", "approved").ifBlank { "approved" },
                submittedBy = d.safeString("submittedBy"),
                ownerId = d.safeString("ownerId"),
                uploadDate = d.safeString("uploadDate"),
            )
        }

        val labReports = labD.await().documents.map { d ->
            LabReportItem(
                id = d.id,
                title = d.safeString("title"),
                description = d.safeString("description"),
                platform = d.safeString("platform", "Drive").ifBlank { "Drive" },
                url = d.safeString("url"),
                department = d.safeString("department", "AE").ifBlank { "AE" },
                level = d.safeInt("level", 1),
                term = d.safeInt("term", 1),
                subjectCode = d.safeString("subjectCode"),
                uploadDate = d.safeString("uploadDate"),
                status = d.safeString("status", "approved").ifBlank { "approved" },
            )
        }

        val syllabus = sylD.await().documents.map { d ->
            SyllabusItem(
                id = d.id,
                department = d.safeString("department", "AE").ifBlank { "AE" },
                level = d.safeInt("level", 1),
                term = d.safeInt("term", 1),
                subjectCode = d.safeString("subjectCode"),
                subjectName = d.safeString("subjectName"),
                title = d.safeString("title"),
                platform = d.safeString("platform", "Drive").ifBlank { "Drive" },
                url = d.safeString("url"),
                updatedDate = d.safeString("updatedDate"),
            )
        }

        val donors = donorD.await().documents.map { d ->
            BloodDonor(
                id = d.id,
                name = d.safeString("name"),
                bloodGroup = d.safeString("bloodGroup", "O+").ifBlank { "O+" },
                contactNumber = d.safeString("contactNumber"),
                location = d.safeString("location"),
                department = d.safeString("department", "AE").ifBlank { "AE" },
                batch = d.safeInt("batch", 14),
                available = d.safeBool("available", false),
            )
        }.sortedByDescending { it.available }

        PublicDataBundle(departments, subjects, resources, labReports, syllabus, donors)
    }

    suspend fun checkIsAdmin(user: FirebaseUser): Boolean {
        try {
            val snap = db.collection("admins").document(user.uid).get().await()
            if (snap.exists()) {
                val isAdminFlag = snap.safeBool("isAdmin", false)
                val roleAdmin = snap.safeString("role") == "admin"
                if (isAdminFlag || roleAdmin) return true
            }
        } catch (ce: CancellationException) {
            throw ce
        } catch (_: Exception) {
        }
        return user.isEmailVerified && user.email in listOf("t4rikul@gmail.com", "darktarikul@gmail.com", "assistancegfx@gmail.com")
    }

    fun listenPendingResources(
        onData: (List<ResourceItem>) -> Unit,
        onError: (Exception) -> Unit,
    ): ListenerRegistration {
        return db.collection("resources")
            .whereEqualTo("status", "pending")
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    onError(err)
                    return@addSnapshotListener
                }
                val list = snap?.documents.orEmpty().map { d ->
                    ResourceItem(
                        id = d.id,
                        title = d.safeString("title"),
                        description = d.safeString("description"),
                        platform = d.safeString("platform", "Drive").ifBlank { "Drive" },
                        url = d.safeString("url"),
                        category = d.safeString("category", "Class Notes").ifBlank { "Class Notes" },
                        department = d.safeString("department", "AE").ifBlank { "AE" },
                        level = d.safeInt("level", 1),
                        term = d.safeInt("term", 1),
                        subjectCode = d.safeString("subjectCode"),
                        status = d.safeString("status", "pending").ifBlank { "pending" },
                        submittedBy = d.safeString("submittedBy"),
                        ownerId = d.safeString("ownerId"),
                        uploadDate = d.safeString("uploadDate"),
                    )
                }
                onData(list)
            }
    }

    fun listenPendingLabs(
        onData: (List<LabReportItem>) -> Unit,
        onError: (Exception) -> Unit,
    ): ListenerRegistration {
        return db.collection("labReports")
            .whereEqualTo("status", "pending")
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    onError(err)
                    return@addSnapshotListener
                }
                val list = snap?.documents.orEmpty().map { d ->
                    LabReportItem(
                        id = d.id,
                        title = d.safeString("title"),
                        description = d.safeString("description"),
                        platform = d.safeString("platform", "Drive").ifBlank { "Drive" },
                        url = d.safeString("url"),
                        department = d.safeString("department", "AE").ifBlank { "AE" },
                        level = d.safeInt("level", 1),
                        term = d.safeInt("term", 1),
                        subjectCode = d.safeString("subjectCode"),
                        uploadDate = d.safeString("uploadDate"),
                        status = d.safeString("status", "pending").ifBlank { "pending" },
                    )
                }
                onData(list)
            }
    }

    suspend fun submitPendingResource(
        user: FirebaseUser,
        subject: Subject,
        title: String,
        url: String,
        category: String,
        description: String,
    ) {
        val displayName = user.displayName?.takeIf { it.isNotBlank() }?.take(120) ?: "BTEC Student"
        val cleanUrl = url.trim().take(1000)
        val safeDept = if (subject.department in DEPT_ORDER) subject.department else "AE"
        val safeCat = if (category in RESOURCE_CATEGORIES) category else "Class Notes"
        val docData = hashMapOf<String, Any>(
            "title" to title.trim().take(200),
            "description" to description.trim().take(600),
            "platform" to detectPlatform(cleanUrl),
            "url" to cleanUrl,
            "category" to safeCat,
            "department" to safeDept,
            "level" to subject.level.coerceIn(1, 4),
            "term" to if (subject.term == 2) 2 else 1,
            "subjectCode" to subject.code.trim().take(20),
            "status" to "pending",
            "submittedBy" to displayName,
            "ownerId" to user.uid,
            "uploadDate" to nowIsoUtc(),
        )
        db.collection("resources").add(docData).await()
    }

    suspend fun approveResource(id: String) {
        db.collection("resources").document(id).update("status", "approved").await()
    }

    suspend fun deleteResource(id: String) {
        moveToTrash("resources", id)
    }

    suspend fun approveLab(id: String) {
        db.collection("labReports").document(id).update("status", "approved").await()
    }

    suspend fun deleteLab(id: String) {
        moveToTrash("labReports", id)
    }

    private fun computeExpiryIsoUtc(days: Long = 30L): String {
        val fmt = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).apply {
            timeZone = java.util.TimeZone.getTimeZone("UTC")
        }
        return fmt.format(java.util.Date(System.currentTimeMillis() + days * 24L * 60L * 60L * 1000L))
    }

    suspend fun moveToTrash(collectionName: String, id: String, deletedBy: String? = null) {
        val docRef = db.collection(collectionName).document(id)
        val snap = docRef.get().await()
        if (!snap.exists()) return
        val data = snap.data.orEmpty()
        val label = (data["title"] as? String)
            ?: (data["name"] as? String)
            ?: (data["subjectName"] as? String)
            ?: id
        val who = deletedBy?.takeIf { it.isNotBlank() }
            ?: auth.currentUser?.displayName?.takeIf { it.isNotBlank() }
            ?: auth.currentUser?.email
            ?: "Admin"
        val trashDoc = hashMapOf<String, Any>(
            "originalCollection" to collectionName,
            "originalId" to id,
            "title" to label.take(200),
            "deletedAt" to nowIsoUtc(),
            "expiresAt" to computeExpiryIsoUtc(30L),
            "deletedBy" to who.take(120),
            "data" to data,
        )
        db.collection("trash").add(trashDoc).await()
        docRef.delete().await()
    }

    fun listenTrash(
        onData: (List<TrashItem>) -> Unit,
        onError: (Exception) -> Unit,
    ): ListenerRegistration {
        return db.collection("trash")
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    onError(err)
                    return@addSnapshotListener
                }
                val list = snap?.documents.orEmpty().map { d ->
                    @Suppress("UNCHECKED_CAST")
                    TrashItem(
                        id = d.id,
                        originalCollection = d.safeString("originalCollection"),
                        originalId = d.safeString("originalId"),
                        title = d.safeString("title"),
                        deletedAt = d.safeString("deletedAt"),
                        expiresAt = d.safeString("expiresAt"),
                        deletedBy = d.safeString("deletedBy"),
                        data = (d.get("data") as? Map<String, Any?>).orEmpty(),
                    )
                }.sortedByDescending { it.deletedAt }
                onData(list)
            }
    }

    suspend fun restoreTrash(item: TrashItem) {
        if (item.originalCollection.isBlank() || item.originalId.isBlank()) {
            throw IllegalStateException("Invalid trash item metadata.")
        }
        db.collection(item.originalCollection).document(item.originalId).set(item.data).await()
        db.collection("trash").document(item.id).delete().await()
    }

    suspend fun deleteTrashForever(id: String) {
        db.collection("trash").document(id).delete().await()
    }

    suspend fun cleanExpiredTrash(items: List<TrashItem>): Int {
        val nowMs = System.currentTimeMillis()
        val expired = items.filter { item ->
            val exp = parseIsoMillis(item.expiresAt)
            exp != null && exp <= nowMs
        }
        for (item in expired) {
            db.collection("trash").document(item.id).delete().await()
        }
        return expired.size
    }

    suspend fun submitPdfReport(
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
        suggestedTitle: String? = null,
        suggestedDepartment: String? = null,
        suggestedLevel: Int? = null,
        suggestedTerm: Int? = null,
        suggestedSubjectCode: String? = null,
        suggestedCategory: String? = null,
    ) {
        val activeUser = auth.currentUser
        val reporter = (activeUser?.displayName?.takeIf { it.isNotBlank() }
            ?: activeUser?.email?.takeIf { it.isNotBlank() }
            ?: "BTEC Student").take(120)
        val safeDept = if (currentDepartment in DEPT_ORDER) currentDepartment else "AE"
        val safeCat = if (currentCategory in RESOURCE_CATEGORIES) currentCategory else "Class Notes"
        val safeAction = if (action in listOf("remove", "move", "rename")) action else "move"
        val docData = hashMapOf<String, Any>(
            "resourceId" to resourceId.take(128),
            "resourceTitle" to resourceTitle.trim().take(200).ifBlank { "PDF Document" },
            "resourceUrl" to resourceUrl.trim().take(1000),
            "currentDepartment" to safeDept,
            "currentLevel" to currentLevel.coerceIn(1, 4),
            "currentTerm" to if (currentTerm == 2) 2 else 1,
            "currentSubjectCode" to currentSubjectCode.trim().take(20).ifBlank { "UNKNOWN" },
            "currentCategory" to safeCat,
            "action" to safeAction,
            "status" to "pending",
            "reportedBy" to reporter,
            "createdAt" to nowIsoUtc(),
        )
        val cleanReason = reason.trim().take(500)
        if (cleanReason.isNotEmpty()) docData["reason"] = cleanReason
        if (safeAction == "rename" && !suggestedTitle.isNullOrBlank()) {
            docData["suggestedTitle"] = suggestedTitle.trim().take(200)
        }
        if (safeAction == "move") {
            if (!suggestedDepartment.isNullOrBlank() && suggestedDepartment in DEPT_ORDER) {
                docData["suggestedDepartment"] = suggestedDepartment
            }
            if (suggestedLevel != null) docData["suggestedLevel"] = suggestedLevel.coerceIn(1, 4)
            if (suggestedTerm != null) docData["suggestedTerm"] = if (suggestedTerm == 2) 2 else 1
            if (!suggestedSubjectCode.isNullOrBlank()) {
                docData["suggestedSubjectCode"] = suggestedSubjectCode.trim().take(20)
            }
            if (!suggestedCategory.isNullOrBlank() && suggestedCategory in RESOURCE_CATEGORIES) {
                docData["suggestedCategory"] = suggestedCategory
            }
        }
        db.collection("pdfReports").add(docData).await()
    }

    fun listenPdfReports(
        onData: (List<PdfReportItem>) -> Unit,
        onError: (Exception) -> Unit,
    ): ListenerRegistration {
        return db.collection("pdfReports")
            .whereEqualTo("status", "pending")
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    onError(err)
                    return@addSnapshotListener
                }
                val list = snap?.documents.orEmpty().map { d ->
                    PdfReportItem(
                        id = d.id,
                        resourceId = d.safeString("resourceId"),
                        resourceTitle = d.safeString("resourceTitle"),
                        resourceUrl = d.safeString("resourceUrl"),
                        currentDepartment = d.safeString("currentDepartment", "AE").ifBlank { "AE" },
                        currentLevel = d.safeInt("currentLevel", 1),
                        currentTerm = d.safeInt("currentTerm", 1),
                        currentSubjectCode = d.safeString("currentSubjectCode"),
                        currentCategory = d.safeString("currentCategory", "Class Notes").ifBlank { "Class Notes" },
                        action = d.safeString("action", "move").ifBlank { "move" },
                        reason = d.safeString("reason"),
                        suggestedTitle = d.safeString("suggestedTitle"),
                        suggestedDepartment = d.safeStringOrNull("suggestedDepartment"),
                        suggestedLevel = d.safeIntOrNull("suggestedLevel"),
                        suggestedTerm = d.safeIntOrNull("suggestedTerm"),
                        suggestedSubjectCode = d.safeStringOrNull("suggestedSubjectCode"),
                        suggestedCategory = d.safeStringOrNull("suggestedCategory"),
                        status = d.safeString("status", "pending").ifBlank { "pending" },
                        reportedBy = d.safeString("reportedBy"),
                        createdAt = d.safeString("createdAt"),
                    )
                }.sortedByDescending { it.createdAt }
                onData(list)
            }
    }

    suspend fun approvePdfReport(report: PdfReportItem, targetResource: ResourceItem?) {
        if (targetResource == null) {
            db.collection("pdfReports").document(report.id).delete().await()
            throw IllegalStateException("Target PDF no longer exists; report cleared.")
        }
        when (report.action) {
            "remove" -> moveToTrash("resources", targetResource.id)
            "rename" -> {
                if (report.suggestedTitle.isBlank()) {
                    throw IllegalStateException("Report has an empty suggested name.")
                }
                db.collection("resources").document(targetResource.id)
                    .update("title", report.suggestedTitle.trim().take(200))
                    .await()
            }
            "move" -> {
                val updates = hashMapOf<String, Any>(
                    "department" to (report.suggestedDepartment ?: targetResource.department),
                    "level" to (report.suggestedLevel ?: targetResource.level),
                    "term" to (report.suggestedTerm ?: targetResource.term),
                    "subjectCode" to (report.suggestedSubjectCode ?: targetResource.subjectCode),
                    "category" to (report.suggestedCategory ?: targetResource.category),
                )
                db.collection("resources").document(targetResource.id).update(updates).await()
            }
        }
        db.collection("pdfReports").document(report.id).delete().await()
    }

    suspend fun rejectPdfReport(id: String) {
        db.collection("pdfReports").document(id).delete().await()
    }

    /**
     * Admin direct publish: two-step create (pending) -> approve to comply with firestore.rules.
     */
    suspend fun createResourceAdmin(
        user: FirebaseUser,
        subject: Subject,
        title: String,
        url: String,
        category: String,
        description: String,
    ) {
        val displayName = user.displayName?.takeIf { it.isNotBlank() }?.take(120) ?: "BTEC Student"
        val cleanUrl = url.trim().take(1000)
        val safeDept = if (subject.department in DEPT_ORDER) subject.department else "AE"
        val safeCat = if (category in RESOURCE_CATEGORIES) category else "Class Notes"
        val docData = hashMapOf<String, Any>(
            "title" to title.trim().take(200),
            "description" to description.trim().take(600),
            "platform" to detectPlatform(cleanUrl),
            "url" to cleanUrl,
            "category" to safeCat,
            "department" to safeDept,
            "level" to subject.level.coerceIn(1, 4),
            "term" to if (subject.term == 2) 2 else 1,
            "subjectCode" to subject.code.trim().take(20),
            "status" to "pending",
            "submittedBy" to displayName,
            "ownerId" to user.uid,
            "uploadDate" to nowIsoUtc(),
        )
        val ref = db.collection("resources").add(docData).await()
        ref.update("status", "approved").await()
    }

    suspend fun updateResourceAdmin(
        id: String,
        title: String,
        url: String,
        category: String,
        description: String,
        department: String,
        level: Int,
        term: Int,
        subjectCode: String,
        status: String,
    ) {
        val cleanUrl = url.trim().take(1000)
        val safeDept = if (department in DEPT_ORDER) department else "AE"
        val safeCat = if (category in RESOURCE_CATEGORIES) category else "Class Notes"
        val safeStatus = if (status == "pending") "pending" else "approved"
        val updates = hashMapOf<String, Any>(
            "title" to title.trim().take(200),
            "description" to description.trim().take(600),
            "platform" to detectPlatform(cleanUrl),
            "url" to cleanUrl,
            "category" to safeCat,
            "department" to safeDept,
            "level" to level.coerceIn(1, 4),
            "term" to if (term == 2) 2 else 1,
            "subjectCode" to subjectCode.trim().take(20),
            "status" to safeStatus,
        )
        db.collection("resources").document(id).update(updates).await()
    }

    suspend fun createSyllabusAdmin(
        department: String,
        level: Int,
        term: Int,
        subjectCode: String,
        subjectName: String,
        title: String,
        url: String,
    ) {
        val cleanUrl = url.trim().take(1000)
        val safeDept = if (department in DEPT_ORDER) department else "AE"
        val docData = hashMapOf<String, Any>(
            "department" to safeDept,
            "level" to level.coerceIn(1, 4),
            "term" to if (term == 2) 2 else 1,
            "subjectCode" to subjectCode.trim().take(20),
            "subjectName" to subjectName.trim().take(200),
            "title" to title.trim().take(200),
            "platform" to detectPlatform(cleanUrl),
            "url" to cleanUrl,
            "updatedDate" to nowIsoUtc(),
        )
        db.collection("syllabus").add(docData).await()
    }

    suspend fun updateSyllabusAdmin(
        id: String,
        department: String,
        level: Int,
        term: Int,
        subjectCode: String,
        subjectName: String,
        title: String,
        url: String,
    ) {
        val cleanUrl = url.trim().take(1000)
        val safeDept = if (department in DEPT_ORDER) department else "AE"
        val updates = hashMapOf<String, Any>(
            "department" to safeDept,
            "level" to level.coerceIn(1, 4),
            "term" to if (term == 2) 2 else 1,
            "subjectCode" to subjectCode.trim().take(20),
            "subjectName" to subjectName.trim().take(200),
            "title" to title.trim().take(200),
            "platform" to detectPlatform(cleanUrl),
            "url" to cleanUrl,
            "updatedDate" to nowIsoUtc(),
        )
        db.collection("syllabus").document(id).update(updates).await()
    }

    suspend fun deleteSyllabusAdmin(id: String) {
        moveToTrash("syllabus", id)
    }

    suspend fun createSubjectAdmin(
        code: String,
        name: String,
        department: String,
        level: Int,
        term: Int,
        isPractical: Boolean,
    ) {
        val safeDept = if (department in DEPT_ORDER) department else "AE"
        val docData = hashMapOf<String, Any>(
            "code" to code.trim().take(20),
            "name" to name.trim().take(200),
            "department" to safeDept,
            "level" to level.coerceIn(1, 4),
            "term" to if (term == 2) 2 else 1,
            "isPractical" to isPractical,
        )
        db.collection("subjects").add(docData).await()
    }

    suspend fun updateSubjectAdmin(
        id: String,
        code: String,
        name: String,
        department: String,
        level: Int,
        term: Int,
        isPractical: Boolean,
    ) {
        val safeDept = if (department in DEPT_ORDER) department else "AE"
        val updates = hashMapOf<String, Any>(
            "code" to code.trim().take(20),
            "name" to name.trim().take(200),
            "department" to safeDept,
            "level" to level.coerceIn(1, 4),
            "term" to if (term == 2) 2 else 1,
            "isPractical" to isPractical,
        )
        db.collection("subjects").document(id).update(updates).await()
    }

    suspend fun deleteSubjectAdmin(id: String) {
        moveToTrash("subjects", id)
    }

    suspend fun createDonorAdmin(
        name: String,
        bloodGroup: String,
        contactNumber: String,
        location: String,
        department: String,
        batch: Int,
        available: Boolean,
    ) {
        val safeDept = if (department in DEPT_ORDER) department else "AE"
        val safeBg = if (bloodGroup in BLOOD_GROUPS) bloodGroup else "O+"
        val docData = hashMapOf<String, Any>(
            "name" to name.trim().take(120),
            "bloodGroup" to safeBg,
            "contactNumber" to contactNumber.trim().take(30),
            "location" to location.trim().take(120),
            "department" to safeDept,
            "batch" to batch.coerceIn(12, 17),
            "available" to available,
        )
        db.collection("bloodDonors").add(docData).await()
    }

    suspend fun updateDonorAdmin(
        id: String,
        name: String,
        bloodGroup: String,
        contactNumber: String,
        location: String,
        department: String,
        batch: Int,
        available: Boolean,
    ) {
        val safeDept = if (department in DEPT_ORDER) department else "AE"
        val safeBg = if (bloodGroup in BLOOD_GROUPS) bloodGroup else "O+"
        val updates = hashMapOf<String, Any>(
            "name" to name.trim().take(120),
            "bloodGroup" to safeBg,
            "contactNumber" to contactNumber.trim().take(30),
            "location" to location.trim().take(120),
            "department" to safeDept,
            "batch" to batch.coerceIn(12, 17),
            "available" to available,
        )
        db.collection("bloodDonors").document(id).update(updates).await()
    }

    suspend fun deleteDonorAdmin(id: String) {
        moveToTrash("bloodDonors", id)
    }
}
