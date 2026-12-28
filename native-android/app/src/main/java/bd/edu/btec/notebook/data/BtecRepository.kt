package bd.edu.btec.notebook.data

import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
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
    val db: FirebaseFirestore = FirebaseFirestore.getInstance(
        FirebaseApp.getInstance(),
        "btec-notebook-db",
    )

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
                code = d.getString("code").orEmpty(),
                name = d.getString("name").orEmpty(),
                description = d.getString("description").orEmpty(),
                icon = d.getString("icon") ?: "school",
                order = (d.getLong("order") ?: 0L).toInt(),
            )
        }.sortedBy { it.order }

        val subjects = subjD.await().documents.map { d ->
            Subject(
                id = d.id,
                code = d.getString("code").orEmpty(),
                name = d.getString("name").orEmpty(),
                department = d.getString("department") ?: "AE",
                level = (d.getLong("level") ?: 1L).toInt(),
                term = (d.getLong("term") ?: 1L).toInt(),
                isPractical = d.getBoolean("isPractical") ?: false,
            )
        }

        val resources = resD.await().documents.map { d ->
            ResourceItem(
                id = d.id,
                title = d.getString("title").orEmpty(),
                description = d.getString("description").orEmpty(),
                platform = d.getString("platform") ?: "Drive",
                url = d.getString("url").orEmpty(),
                category = d.getString("category") ?: "Class Notes",
                department = d.getString("department") ?: "AE",
                level = (d.getLong("level") ?: 1L).toInt(),
                term = (d.getLong("term") ?: 1L).toInt(),
                subjectCode = d.getString("subjectCode").orEmpty(),
                status = d.getString("status") ?: "approved",
                submittedBy = d.getString("submittedBy").orEmpty(),
                ownerId = d.getString("ownerId").orEmpty(),
                uploadDate = d.getString("uploadDate").orEmpty(),
            )
        }

        val labReports = labD.await().documents.map { d ->
            LabReportItem(
                id = d.id,
                title = d.getString("title").orEmpty(),
                description = d.getString("description").orEmpty(),
                platform = d.getString("platform") ?: "Drive",
                url = d.getString("url").orEmpty(),
                department = d.getString("department") ?: "AE",
                level = (d.getLong("level") ?: 1L).toInt(),
                term = (d.getLong("term") ?: 1L).toInt(),
                subjectCode = d.getString("subjectCode").orEmpty(),
                uploadDate = d.getString("uploadDate").orEmpty(),
                status = d.getString("status") ?: "approved",
            )
        }

        val syllabus = sylD.await().documents.map { d ->
            SyllabusItem(
                id = d.id,
                department = d.getString("department") ?: "AE",
                level = (d.getLong("level") ?: 1L).toInt(),
                term = (d.getLong("term") ?: 1L).toInt(),
                subjectCode = d.getString("subjectCode").orEmpty(),
                subjectName = d.getString("subjectName").orEmpty(),
                title = d.getString("title").orEmpty(),
                platform = d.getString("platform") ?: "Drive",
                url = d.getString("url").orEmpty(),
                updatedDate = d.getString("updatedDate").orEmpty(),
            )
        }

        val donors = donorD.await().documents.map { d ->
            BloodDonor(
                id = d.id,
                name = d.getString("name").orEmpty(),
                bloodGroup = d.getString("bloodGroup") ?: "O+",
                contactNumber = d.getString("contactNumber").orEmpty(),
                location = d.getString("location").orEmpty(),
                department = d.getString("department") ?: "AE",
                batch = (d.getLong("batch") ?: 14L).toInt(),
                available = d.getBoolean("available") ?: false,
            )
        }.sortedByDescending { it.available }

        PublicDataBundle(departments, subjects, resources, labReports, syllabus, donors)
    }

    suspend fun checkIsAdmin(user: FirebaseUser): Boolean {
        try {
            val snap = db.collection("admins").document(user.uid).get().await()
            if (snap.exists()) {
                val isAdminFlag = snap.getBoolean("isAdmin") == true
                val roleAdmin = snap.getString("role") == "admin"
                if (isAdminFlag || roleAdmin) return true
            }
        } catch (_: Exception) {
        }
        return user.isEmailVerified && user.email in listOf("assistancegfx@gmail.com", "darktarikul@gmail.com")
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
                        title = d.getString("title").orEmpty(),
                        description = d.getString("description").orEmpty(),
                        platform = d.getString("platform") ?: "Drive",
                        url = d.getString("url").orEmpty(),
                        category = d.getString("category") ?: "Class Notes",
                        department = d.getString("department") ?: "AE",
                        level = (d.getLong("level") ?: 1L).toInt(),
                        term = (d.getLong("term") ?: 1L).toInt(),
                        subjectCode = d.getString("subjectCode").orEmpty(),
                        status = d.getString("status") ?: "pending",
                        submittedBy = d.getString("submittedBy").orEmpty(),
                        ownerId = d.getString("ownerId").orEmpty(),
                        uploadDate = d.getString("uploadDate").orEmpty(),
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
                        title = d.getString("title").orEmpty(),
                        description = d.getString("description").orEmpty(),
                        platform = d.getString("platform") ?: "Drive",
                        url = d.getString("url").orEmpty(),
                        department = d.getString("department") ?: "AE",
                        level = (d.getLong("level") ?: 1L).toInt(),
                        term = (d.getLong("term") ?: 1L).toInt(),
                        subjectCode = d.getString("subjectCode").orEmpty(),
                        uploadDate = d.getString("uploadDate").orEmpty(),
                        status = d.getString("status") ?: "pending",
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
        val docData = hashMapOf<String, Any>(
            "title" to title.trim().take(200),
            "description" to description.trim().take(600),
            "platform" to detectPlatform(url),
            "url" to url.trim(),
            "category" to category,
            "department" to subject.department,
            "level" to subject.level,
            "term" to subject.term,
            "subjectCode" to subject.code,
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
        db.collection("resources").document(id).delete().await()
    }

    suspend fun approveLab(id: String) {
        db.collection("labReports").document(id).update("status", "approved").await()
    }

    suspend fun deleteLab(id: String) {
        db.collection("labReports").document(id).delete().await()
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
        val docData = hashMapOf<String, Any>(
            "title" to title.trim().take(200),
            "description" to description.trim().take(600),
            "platform" to detectPlatform(url),
            "url" to url.trim().take(1000),
            "category" to category,
            "department" to subject.department,
            "level" to subject.level,
            "term" to subject.term,
            "subjectCode" to subject.code,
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
        val updates = hashMapOf<String, Any>(
            "title" to title.trim().take(200),
            "description" to description.trim().take(600),
            "platform" to detectPlatform(url),
            "url" to url.trim().take(1000),
            "category" to category,
            "department" to department,
            "level" to level,
            "term" to term,
            "subjectCode" to subjectCode.trim().take(20),
            "status" to status,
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
        val docData = hashMapOf<String, Any>(
            "department" to department,
            "level" to level,
            "term" to term,
            "subjectCode" to subjectCode.trim().take(20),
            "subjectName" to subjectName.trim().take(200),
            "title" to title.trim().take(200),
            "platform" to detectPlatform(url),
            "url" to url.trim().take(1000),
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
        val updates = hashMapOf<String, Any>(
            "department" to department,
            "level" to level,
            "term" to term,
            "subjectCode" to subjectCode.trim().take(20),
            "subjectName" to subjectName.trim().take(200),
            "title" to title.trim().take(200),
            "platform" to detectPlatform(url),
            "url" to url.trim().take(1000),
            "updatedDate" to nowIsoUtc(),
        )
        db.collection("syllabus").document(id).update(updates).await()
    }

    suspend fun deleteSyllabusAdmin(id: String) {
        db.collection("syllabus").document(id).delete().await()
    }

    suspend fun createSubjectAdmin(
        code: String,
        name: String,
        department: String,
        level: Int,
        term: Int,
        isPractical: Boolean,
    ) {
        val docData = hashMapOf<String, Any>(
            "code" to code.trim().take(20),
            "name" to name.trim().take(200),
            "department" to department,
            "level" to level,
            "term" to term,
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
        val updates = hashMapOf<String, Any>(
            "code" to code.trim().take(20),
            "name" to name.trim().take(200),
            "department" to department,
            "level" to level,
            "term" to term,
            "isPractical" to isPractical,
        )
        db.collection("subjects").document(id).update(updates).await()
    }

    suspend fun deleteSubjectAdmin(id: String) {
        db.collection("subjects").document(id).delete().await()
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
        val docData = hashMapOf<String, Any>(
            "name" to name.trim().take(120),
            "bloodGroup" to bloodGroup,
            "contactNumber" to contactNumber.trim().take(30),
            "location" to location.trim().take(120),
            "department" to department,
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
        val updates = hashMapOf<String, Any>(
            "name" to name.trim().take(120),
            "bloodGroup" to bloodGroup,
            "contactNumber" to contactNumber.trim().take(30),
            "location" to location.trim().take(120),
            "department" to department,
            "batch" to batch.coerceIn(12, 17),
            "available" to available,
        )
        db.collection("bloodDonors").document(id).update(updates).await()
    }

    suspend fun deleteDonorAdmin(id: String) {
        db.collection("bloodDonors").document(id).delete().await()
    }
}
