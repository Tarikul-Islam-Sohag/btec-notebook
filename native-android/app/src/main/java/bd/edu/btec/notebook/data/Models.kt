package bd.edu.btec.notebook.data

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

enum class AppTab(val label: String) {
    HOME("Home"),
    NOTES("Notes"),
    SAVED("Pinned"),
    QUESTIONBANK("Questionbank"),
    BLOOD("Blood"),
    SYLLABUS("Syllabus"),
    ADMIN("Admin Panel"),
}

data class RecentlyViewedItem(
    val title: String,
    val subjectCode: String,
    val platform: String,
    val url: String,
    val category: String = "",
    val viewedAt: String = "",
    val directPdfUrl: String? = null,
)

val DEPT_ORDER = listOf("AE", "WPE", "YE", "FE")
val BLOOD_GROUPS = listOf("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")
val RESOURCE_CATEGORIES = listOf(
    "Class Notes",
    "Lecture Sheets",
    "Previous Questions",
    "Suggestions",
    "Important Materials",
    "Other Resources",
)

fun formatCategoryLabel(category: String): String =
    if (category == "Previous Questions") "Question & Solve" else category

data class Department(
    val id: String = "",
    val code: String = "",
    val name: String = "",
    val description: String = "",
    val icon: String = "school",
    val order: Int = 0,
)

data class Subject(
    val id: String = "",
    val code: String = "",
    val name: String = "",
    val department: String = "AE",
    val level: Int = 1,
    val term: Int = 1,
    val isPractical: Boolean = false,
)

data class ResourceItem(
    val id: String = "",
    val title: String = "",
    val description: String = "",
    val platform: String = "Drive",
    val url: String = "",
    val category: String = "Class Notes",
    val department: String = "AE",
    val level: Int = 1,
    val term: Int = 1,
    val subjectCode: String = "",
    val status: String = "approved",
    val submittedBy: String = "",
    val ownerId: String = "",
    val uploadDate: String = "",
)

data class LabReportItem(
    val id: String = "",
    val title: String = "",
    val description: String = "",
    val platform: String = "Drive",
    val url: String = "",
    val department: String = "AE",
    val level: Int = 1,
    val term: Int = 1,
    val subjectCode: String = "",
    val uploadDate: String = "",
    val status: String = "approved",
)

data class SyllabusItem(
    val id: String = "",
    val department: String = "AE",
    val level: Int = 1,
    val term: Int = 1,
    val subjectCode: String = "",
    val subjectName: String = "",
    val title: String = "",
    val platform: String = "Drive",
    val url: String = "",
    val updatedDate: String = "",
)

data class BloodDonor(
    val id: String = "",
    val name: String = "",
    val bloodGroup: String = "O+",
    val contactNumber: String = "",
    val location: String = "",
    val department: String = "AE",
    val batch: Int = 14,
    val available: Boolean = true,
)

data class ReportPdfTarget(
    val resourceId: String = "",
    val title: String,
    val url: String,
    val department: String = "AE",
    val level: Int = 1,
    val term: Int = 1,
    val subjectCode: String = "UNKNOWN",
    val category: String = "Class Notes",
)

data class PdfReportItem(
    val id: String = "",
    val resourceId: String = "",
    val resourceTitle: String = "",
    val resourceUrl: String = "",
    val currentDepartment: String = "AE",
    val currentLevel: Int = 1,
    val currentTerm: Int = 1,
    val currentSubjectCode: String = "",
    val currentCategory: String = "Class Notes",
    val action: String = "move", // "move" | "rename" | "remove"
    val reason: String = "",
    val suggestedTitle: String = "",
    val suggestedDepartment: String? = null,
    val suggestedLevel: Int? = null,
    val suggestedTerm: Int? = null,
    val suggestedSubjectCode: String? = null,
    val suggestedCategory: String? = null,
    val status: String = "pending",
    val reportedBy: String = "",
    val createdAt: String = "",
)

data class TrashItem(
    val id: String = "",
    val originalCollection: String = "",
    val originalId: String = "",
    val title: String = "",
    val deletedAt: String = "",
    val expiresAt: String = "",
    val deletedBy: String = "",
    val data: Map<String, Any?> = emptyMap(),
)

fun detectPlatform(url: String): String {
    val lower = url.trim().lowercase(Locale.US)
    return if (lower.startsWith("https://t.me/") || lower.startsWith("https://telegram.me/")) {
        "Telegram"
    } else {
        "Drive"
    }
}

private val DRIVE_URL_RE = Regex("^https://(drive|docs)\\.google\\.com/.+")

fun isValidResourceUrl(raw: String): Boolean {
    val t = raw.trim()
    return t.length in 12..1000 && DRIVE_URL_RE.matches(t)
}

fun nowIsoUtc(): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    fmt.timeZone = TimeZone.getTimeZone("UTC")
    return fmt.format(Date())
}

fun formatDisplayDate(iso: String): String {
    if (iso.isBlank()) return ""
    val patterns = listOf(
        "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
    )
    for (p in patterns) {
        try {
            val parser = SimpleDateFormat(p, Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val date = parser.parse(iso) ?: continue
            return SimpleDateFormat("dd MMM yyyy", Locale.US).format(date)
        } catch (_: Exception) {
        }
    }
    return iso.take(10)
}

fun parseIsoMillis(iso: String): Long? {
    val patterns = listOf("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "yyyy-MM-dd'T'HH:mm:ss'Z'")
    for (p in patterns) {
        try {
            val parser = SimpleDateFormat(p, Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            return parser.parse(iso)?.time
        } catch (_: Exception) {
        }
    }
    return null
}

fun compactUrl(url: String): String {
    val stripped = url.removePrefix("https://")
    return if (stripped.length > 38) stripped.take(38) + "..." else stripped
}
