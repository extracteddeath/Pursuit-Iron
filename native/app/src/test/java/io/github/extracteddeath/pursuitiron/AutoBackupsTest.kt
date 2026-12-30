package io.github.extracteddeath.pursuitiron

import io.github.extracteddeath.pursuitiron.data.AutoBackups
import iron.shared.BackupCopy
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** The files behind the automatic copies (data/AutoBackups.kt); which stay is the shared engine's plan. */
class AutoBackupsTest {
    @get:Rule val folder = TemporaryFolder()

    @Test
    fun copiesAreReplacedByDayDroppedAndReadBack() {
        val dir = folder.root.resolve("auto_backups")
        val backups = AutoBackups(dir)
        assertEquals(emptyList<BackupCopy>(), backups.copies())
        assertNull(backups.lastFile)
        val a = BackupCopy("day-2026-12-13", "day", "2026-12-13", 1, 4, 1)
        val b = BackupCopy("day-2026-12-14", "day", "2026-12-14", 2, 5, 1)
        backups.put(a, "one".toByteArray())
        backups.put(b, "two".toByteArray())
        backups.put(b.copy(at = 3, workouts = 6), "three".toByteArray())
        assertEquals(listOf(a, b.copy(at = 3, workouts = 6)), AutoBackups(dir).copies())
        assertArrayEquals("three".toByteArray(), backups.read(b.id))
        backups.keepOnly(listOf(b.id))
        assertNull(backups.read(a.id))
        assertEquals(listOf(b.id), backups.copies().map { it.id })
        backups.lastFile = "2026-12-14"
        assertEquals("2026-12-14", AutoBackups(dir).lastFile)
    }
}
