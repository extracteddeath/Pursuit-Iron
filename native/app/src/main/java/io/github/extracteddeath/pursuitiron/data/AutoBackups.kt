// Pursuit Iron — data/AutoBackups.kt
//
// Automatic backups: a few dated copies of everything on this phone, each the
// same as a backup file (data/StateStore.kt encode) and put back the same way.
// Which copies stay, and when one is due, is the shared engine's plan
// (rewrite-engine/auto-backup-plan.mjs), as on the web. They stay on this
// phone: the system's own backup leaves this folder out.

package io.github.extracteddeath.pursuitiron.data

import iron.shared.BackupCopy
import kotlinx.serialization.builtins.ListSerializer
import java.io.File
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

class AutoBackups(private val dir: File) {
    private val index = File(dir, "copies.json")
    private val lastFileDay = File(dir, "last-file")
    private val list = ListSerializer(BackupCopy.serializer())
    private fun file(id: String) = File(dir, "$id.json.gz").also { require(Regex("[a-z]+-[0-9-]+").matches(id)) }

    /** The copies whose files are here. */
    fun copies(): List<BackupCopy> = runCatching { stateJson.decodeFromString(list, index.readText()) }.getOrDefault(emptyList()).filter { file(it.id).isFile }

    fun read(id: String): ByteArray? = file(id).takeIf { it.isFile }?.let { f -> GZIPInputStream(f.inputStream()).use { it.readBytes() } }

    /** Writes the copy beside the one it replaces and then takes its place, so a phone that dies halfway keeps the old one. */
    fun put(copy: BackupCopy, bytes: ByteArray) {
        dir.mkdirs()
        replace(file(copy.id)) { f -> GZIPOutputStream(f.outputStream()).use { it.write(bytes) } }
        write(copies().filterNot { it.id == copy.id } + copy)
    }

    fun keepOnly(ids: Collection<String>) {
        val (stay, go) = copies().partition { it.id in ids }
        if (go.isEmpty()) return
        write(stay)
        go.forEach { file(it.id).delete() }
    }

    /** The day a backup file was last saved, YYYY-MM-DD. */
    var lastFile: String?
        get() = runCatching { lastFileDay.readText().trim() }.getOrNull()?.takeIf { Regex("\\d{4}-\\d{2}-\\d{2}").matches(it) }
        set(value) { dir.mkdirs(); if (value != null) replace(lastFileDay) { it.writeText(value) } }

    private fun write(copies: List<BackupCopy>) = replace(index) { it.writeText(stateJson.encodeToString(list, copies)) }
    private fun replace(to: File, write: (File) -> Unit) {
        val next = File(dir, to.name + ".new")
        write(next)
        if (!next.renameTo(to)) throw java.io.IOException("BACKUP_COPY_NOT_SAVED")
    }
}
