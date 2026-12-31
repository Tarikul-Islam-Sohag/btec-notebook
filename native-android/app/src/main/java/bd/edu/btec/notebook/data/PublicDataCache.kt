package bd.edu.btec.notebook.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Persistent JSON disk cache for Android public Firestore collections.
 * Eliminates ~5,000+ redundant Firestore reads on every single app open (24h TTL)
 * and keeps the app usable during offline periods or Spark free-tier 429 quota limits.
 */
object PublicDataCache {
    private const val FILE_NAME = "public_data_cache_v1.json"
    private const val ASSET_NAME = "btec-catalog.json"
    const val TTL_MS: Long = 24L * 60L * 60L * 1000L

    private fun cacheFile(context: Context): File =
        File(context.applicationContext.filesDir, FILE_NAME)

    fun read(context: Context, maxAgeMs: Long = TTL_MS): PublicDataBundle? {
        return try {
            val file = cacheFile(context)
            if (!file.exists() || file.length() <= 0L) return null
            val obj = JSONObject(file.readText(Charsets.UTF_8))
            val savedAt = obj.optLong("savedAt", 0L)
            if (maxAgeMs > 0L) {
                val now = System.currentTimeMillis()
                if (savedAt <= 0L || savedAt > now || now - savedAt > maxAgeMs) return null
            }
            parseBundle(obj)
        } catch (_: Throwable) {
            null
        }
    }

    /** Optional bundled zero-read static catalog from assets/btec-catalog.json */
    fun readAssetCatalog(context: Context): PublicDataBundle? {
        return try {
            val text = context.applicationContext.assets.open(ASSET_NAME).bufferedReader().use { it.readText() }
            if (text.isBlank()) return null
            parseBundle(JSONObject(text))
        } catch (_: Throwable) {
            null
        }
    }

    fun write(context: Context, bundle: PublicDataBundle) {
        try {
            val obj = JSONObject().apply {
                put("savedAt", System.currentTimeMillis())
                put("departments", JSONArray().apply {
                    bundle.departments.forEach { d ->
                        put(JSONObject().apply {
                            put("id", d.id)
                            put("code", d.code)
                            put("name", d.name)
                            put("description", d.description)
                            put("icon", d.icon)
                            put("order", d.order)
                        })
                    }
                })
                put("subjects", JSONArray().apply {
                    bundle.subjects.forEach { s ->
                        put(JSONObject().apply {
                            put("id", s.id)
                            put("code", s.code)
                            put("name", s.name)
                            put("department", s.department)
                            put("level", s.level)
                            put("term", s.term)
                            put("isPractical", s.isPractical)
                        })
                    }
                })
                put("resources", JSONArray().apply {
                    bundle.resources.forEach { r ->
                        put(JSONObject().apply {
                            put("id", r.id)
                            put("title", r.title)
                            put("description", r.description)
                            put("platform", r.platform)
                            put("url", r.url)
                            put("category", r.category)
                            put("department", r.department)
                            put("level", r.level)
                            put("term", r.term)
                            put("subjectCode", r.subjectCode)
                            put("status", r.status)
                            put("submittedBy", r.submittedBy)
                            put("ownerId", r.ownerId)
                            put("uploadDate", r.uploadDate)
                        })
                    }
                })
                put("labReports", JSONArray().apply {
                    bundle.labReports.forEach { l ->
                        put(JSONObject().apply {
                            put("id", l.id)
                            put("title", l.title)
                            put("description", l.description)
                            put("platform", l.platform)
                            put("url", l.url)
                            put("department", l.department)
                            put("level", l.level)
                            put("term", l.term)
                            put("subjectCode", l.subjectCode)
                            put("status", l.status)
                            put("uploadDate", l.uploadDate)
                        })
                    }
                })
                put("syllabus", JSONArray().apply {
                    bundle.syllabus.forEach { sy ->
                        put(JSONObject().apply {
                            put("id", sy.id)
                            put("title", sy.title)
                            put("department", sy.department)
                            put("level", sy.level)
                            put("term", sy.term)
                            put("subjectCode", sy.subjectCode)
                            put("subjectName", sy.subjectName)
                            put("platform", sy.platform)
                            put("url", sy.url)
                            put("updatedDate", sy.updatedDate)
                        })
                    }
                })
                put("bloodDonors", JSONArray().apply {
                    bundle.bloodDonors.forEach { b ->
                        put(JSONObject().apply {
                            put("id", b.id)
                            put("name", b.name)
                            put("bloodGroup", b.bloodGroup)
                            put("contactNumber", b.contactNumber)
                            put("location", b.location)
                            put("department", b.department)
                            put("batch", b.batch)
                            put("available", b.available)
                        })
                    }
                })
            }
            val target = cacheFile(context)
            val tmp = File(target.parentFile, "$FILE_NAME.tmp")
            tmp.writeText(obj.toString(), Charsets.UTF_8)
            if (!tmp.renameTo(target)) {
                tmp.copyTo(target, overwrite = true)
                tmp.delete()
            }
        } catch (_: Throwable) {
            // Gracefully ignore cache write errors
        }
    }

    fun clear(context: Context) {
        try {
            val file = cacheFile(context)
            if (file.exists()) file.delete()
        } catch (_: Throwable) {
            // ignore
        }
    }

    private fun parseBundle(obj: JSONObject): PublicDataBundle {
        val depts = obj.optJSONArray("departments")?.let { arr ->
            (0 until arr.length()).mapNotNull { i ->
                val d = arr.optJSONObject(i) ?: return@mapNotNull null
                Department(
                    id = d.optString("id"),
                    code = d.optString("code"),
                    name = d.optString("name"),
                    description = d.optString("description"),
                    icon = d.optString("icon", "school").ifBlank { "school" },
                    order = d.optInt("order", 0),
                )
            }.sortedBy { it.order }
        } ?: emptyList()

        val subjects = obj.optJSONArray("subjects")?.let { arr ->
            (0 until arr.length()).mapNotNull { i ->
                val s = arr.optJSONObject(i) ?: return@mapNotNull null
                Subject(
                    id = s.optString("id"),
                    code = s.optString("code"),
                    name = s.optString("name"),
                    department = s.optString("department", "AE").ifBlank { "AE" },
                    level = s.optInt("level", 1),
                    term = s.optInt("term", 1),
                    isPractical = s.optBoolean("isPractical", false),
                )
            }
        } ?: emptyList()

        val resources = obj.optJSONArray("resources")?.let { arr ->
            (0 until arr.length()).mapNotNull { i ->
                val r = arr.optJSONObject(i) ?: return@mapNotNull null
                ResourceItem(
                    id = r.optString("id"),
                    title = r.optString("title"),
                    description = r.optString("description"),
                    platform = r.optString("platform", "Drive").ifBlank { "Drive" },
                    url = r.optString("url"),
                    category = r.optString("category", "Class Notes").ifBlank { "Class Notes" },
                    department = r.optString("department", "AE").ifBlank { "AE" },
                    level = r.optInt("level", 1),
                    term = r.optInt("term", 1),
                    subjectCode = r.optString("subjectCode"),
                    status = r.optString("status", "approved").ifBlank { "approved" },
                    submittedBy = r.optString("submittedBy"),
                    ownerId = r.optString("ownerId"),
                    uploadDate = r.optString("uploadDate"),
                )
            }
        } ?: emptyList()

        val labs = obj.optJSONArray("labReports")?.let { arr ->
            (0 until arr.length()).mapNotNull { i ->
                val l = arr.optJSONObject(i) ?: return@mapNotNull null
                LabReportItem(
                    id = l.optString("id"),
                    title = l.optString("title"),
                    description = l.optString("description"),
                    platform = l.optString("platform", "Drive").ifBlank { "Drive" },
                    url = l.optString("url"),
                    department = l.optString("department", "AE").ifBlank { "AE" },
                    level = l.optInt("level", 1),
                    term = l.optInt("term", 1),
                    subjectCode = l.optString("subjectCode"),
                    status = l.optString("status", "approved").ifBlank { "approved" },
                    uploadDate = l.optString("uploadDate"),
                )
            }
        } ?: emptyList()

        val syllabus = obj.optJSONArray("syllabus")?.let { arr ->
            (0 until arr.length()).mapNotNull { i ->
                val sy = arr.optJSONObject(i) ?: return@mapNotNull null
                SyllabusItem(
                    id = sy.optString("id"),
                    title = sy.optString("title"),
                    department = sy.optString("department", "AE").ifBlank { "AE" },
                    level = sy.optInt("level", 1),
                    term = sy.optInt("term", 1),
                    subjectCode = sy.optString("subjectCode"),
                    subjectName = sy.optString("subjectName"),
                    platform = sy.optString("platform", "Drive").ifBlank { "Drive" },
                    url = sy.optString("url"),
                    updatedDate = sy.optString("updatedDate"),
                )
            }
        } ?: emptyList()

        val donors = obj.optJSONArray("bloodDonors")?.let { arr ->
            (0 until arr.length()).mapNotNull { i ->
                val b = arr.optJSONObject(i) ?: return@mapNotNull null
                BloodDonor(
                    id = b.optString("id"),
                    name = b.optString("name"),
                    bloodGroup = b.optString("bloodGroup"),
                    contactNumber = b.optString("contactNumber"),
                    location = b.optString("location"),
                    department = b.optString("department"),
                    batch = b.optInt("batch", 15),
                    available = b.optBoolean("available", false),
                )
            }.sortedByDescending { it.available }
        } ?: emptyList()

        return PublicDataBundle(
            departments = depts,
            subjects = subjects,
            resources = resources,
            labReports = labs,
            syllabus = syllabus,
            bloodDonors = donors,
        )
    }
}
