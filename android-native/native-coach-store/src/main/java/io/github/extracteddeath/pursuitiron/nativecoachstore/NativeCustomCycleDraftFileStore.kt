package io.github.extracteddeath.pursuitiron.nativecoachstore

import io.github.extracteddeath.pursuitiron.rebuild.CustomTrainingCycle
import io.github.extracteddeath.pursuitiron.rebuild.AthleteTrainingGoal
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.nio.file.StandardOpenOption
import java.security.MessageDigest

/**
 * A separate, incomplete, athlete-authored program is NOT an approval.
 * Never permit this draft store to issue workouts or mutate approved targets.
 */
enum class NativeCustomDraftRefusal {
    NOT_AUTHORIZED, INVALID_DRAFT, STALE_REVISION, CORRUPT_RECORD,
    STORAGE_UNAVAILABLE
}
/** Exact predecessor of one approved optimization, stored in the same
 * atomic envelope as the new draft. Never a consent or issuance grant. */
data class NativeOptimizationUndoRecord(
    val policyVersion:String,
    val prior:CustomTrainingCycle,
    val sourceRevision:Long,
    val historyRevision:Long,
    val consentRevision:Long
)

sealed interface NativeCustomDraftReadResult {
    data class Found(val draft: CustomTrainingCycle,
        val namedReceipts:List<NativeNamedPercentageDraftReceipt> = emptyList(),
        val tieredInitialReceipts:List<NativeTieredInitialDraftReceipt> = emptyList(),
        val optimizationUndo:NativeOptimizationUndoRecord?=null) : NativeCustomDraftReadResult {
        constructor(draft:CustomTrainingCycle,namedReceipts:List<NativeNamedPercentageDraftReceipt>,
            tieredInitialReceipt:NativeTieredInitialDraftReceipt?):this(draft,namedReceipts,listOfNotNull(tieredInitialReceipt))
        val tieredInitialReceipt:NativeTieredInitialDraftReceipt? get()=tieredInitialReceipts.singleOrNull()
        val namedReceipt:NativeNamedPercentageDraftReceipt? get()=namedReceipts.singleOrNull()
    }
    data object Missing : NativeCustomDraftReadResult
    data class Deleted(val revision: Long) : NativeCustomDraftReadResult
    data class Rejected(val reason: NativeCustomDraftRefusal) : NativeCustomDraftReadResult
}
sealed interface NativeCustomDraftWriteResult {
    data class Committed(val revision: Long) : NativeCustomDraftWriteResult
    data class Rejected(val reason: NativeCustomDraftRefusal) : NativeCustomDraftWriteResult
}
data class NativeCustomDraftSummary(
    val cycleId:String,
    val title:String,
    val blocks:Int,
    val revision:Long,
    /** Derived from the verified draft; these fields do not change its format. */
    val goal:AthleteTrainingGoal?=null,
    val weeks:Int?=null,
    val minimumDays:Int?=null,
    val maximumDays:Int?=null
)
sealed interface NativeCustomDraftListResult {
    data class Ready(val drafts:List<NativeCustomDraftSummary>):
        NativeCustomDraftListResult
    data class Rejected(val reason:NativeCustomDraftRefusal):
        NativeCustomDraftListResult
}
private data class CustomDraftRecord(
    val ownerKey: String,
    val athleteId: String,
    val cycleId: String,
    val revision: Long,
    val draft: CustomTrainingCycle?,
    val namedReceipts:List<NativeNamedPercentageDraftReceipt> = emptyList(),
    val tieredInitialReceipts:List<NativeTieredInitialDraftReceipt> = emptyList(),
    val optimizationUndo:NativeOptimizationUndoRecord?=null
)

/**
 * Native-owned, checksum-checked, revision-CAS draft persistence.
 *
 * This experimental repository shares the SAME OS lock as accepted-program
 * revisions and Kotlin issuance, but it is not wired into Compose yet.
 * A valid saved draft is NEVER accepted as a coaching-approved program.
 *
 * Atomic file replacement preserves the old record until the new one is
 * fully written; a tombstone retains the revision so a stale autosave cannot
 * resurrect a deleted program. Explicit authorization for the actual device
 * owner is supplied by NativeKotlinCurrentIdentity.
 */
class NativeCustomCycleDraftFileStore(
    private val privateDirectory: Path,
    private val fence: NativeKotlinApprovalRevisionFence,
    private val identity: NativeKotlinCurrentIdentity
) {
    private val id = Regex("^[A-Za-z0-9][A-Za-z0-9_:-]{0,79}$")
    private val magic = 0x50494346 // PICF
    private val version = 1
    private val oldMaxFileBytes = NativeCustomCycleDraftCodec.MAX_BYTES + 4_096
    private val maxFileBytes = NativeCustomCycleDraftCodec.MAX_BYTES + 3_000_000

    private fun active(ownerKey: String): NativeKotlinOwnerIdentity? {
        if (!id.matches(ownerKey)) return null
        val current = runCatching { identity.signedInIdentity() }.getOrNull()
            ?: return null
        return current.takeIf {
            it.ownerKey == ownerKey && id.matches(it.athleteId)
        }
    }

    private fun path(ownerKey: String, cycleId: String): Path {
        val source = (ownerKey + "\u0000" + cycleId).toByteArray(Charsets.UTF_8)
        val hash = MessageDigest.getInstance("SHA-256").digest(source)
            .joinToString("") { "%02x".format(it.toInt() and 255) }
        return privateDirectory.resolve("draft-$hash.bin")
    }

    private fun encode(record: CustomDraftRecord): ByteArray {
        val payload = ByteArrayOutputStream()
        DataOutputStream(payload).use { output ->
            output.writeInt(magic)
            require(record.tieredInitialReceipts.isEmpty() || record.namedReceipts.isEmpty())
            require(record.optimizationUndo==null || (record.draft!=null &&
                record.namedReceipts.isEmpty() && record.tieredInitialReceipts.isEmpty()))
            output.writeInt(if(record.optimizationUndo!=null)6 else when(record.tieredInitialReceipts.size) {
                0->when(record.namedReceipts.size){0->version;1->2;else->3}
                1->4
                else->5
            })
            output.writeUTF(record.ownerKey)
            output.writeUTF(record.athleteId)
            output.writeUTF(record.cycleId)
            output.writeLong(record.revision)
            output.writeBoolean(record.draft != null)
            record.draft?.let { draft ->
                val bytes = NativeCustomCycleDraftCodec.encode(draft)
                output.writeInt(bytes.size)
                output.write(bytes)
            }
            if(record.namedReceipts.isNotEmpty()) {
                require(NativeNamedPercentageDraftReceiptCodec.validBatch(record.namedReceipts,
                    record.ownerKey,checkNotNull(record.draft)))
                if(record.namedReceipts.size>1)output.writeInt(record.namedReceipts.size)
                record.namedReceipts.forEach{NativeNamedPercentageDraftReceiptCodec.write(output,it)}
            }
            if(record.tieredInitialReceipts.isNotEmpty()) {
                require(NativeTieredInitialDraftReceiptCodec.validBatch(record.tieredInitialReceipts,
                    record.ownerKey,checkNotNull(record.draft)))
                if(record.tieredInitialReceipts.size>1)output.writeInt(record.tieredInitialReceipts.size)
                record.tieredInitialReceipts.forEach{NativeTieredInitialDraftReceiptCodec.write(output,it)}
            }
            record.optimizationUndo?.let{undo->
                require(validOptimizationUndo(undo,checkNotNull(record.draft)))
                output.writeUTF(undo.policyVersion)
                output.writeLong(undo.sourceRevision)
                output.writeLong(undo.historyRevision)
                output.writeLong(undo.consentRevision)
                val prior=NativeCustomCycleDraftCodec.encode(undo.prior)
                output.writeInt(prior.size);output.write(prior)
            }
        }
        val bytes = payload.toByteArray()
        require(bytes.size + 36 <= if(record.optimizationUndo!=null || record.namedReceipts.size>1 || record.tieredInitialReceipts.size>1)maxFileBytes else oldMaxFileBytes)
        val sha = MessageDigest.getInstance("SHA-256").digest(bytes)
        return ByteArrayOutputStream().also { buffer ->
            DataOutputStream(buffer).use { out ->
                out.writeInt(bytes.size)
                out.write(bytes)
                out.write(sha)
            }
        }.toByteArray()
    }

    private fun decode(file: Path): CustomDraftRecord? {
        if (!Files.exists(file)) return null
        if (Files.isSymbolicLink(file)) throw IOException("Linked draft path")
        val length = Files.size(file)
        if (length !in 44L..maxFileBytes.toLong())
            throw IOException("Invalid draft file size")
        val bytes = Files.readAllBytes(file)
        val stream = DataInputStream(ByteArrayInputStream(bytes))
        val payloadLength = stream.readInt()
        if (payloadLength !in 8..(maxFileBytes - 36) ||
            payloadLength + 36 != bytes.size)
            throw IOException("Invalid draft envelope")
        val payload = ByteArray(payloadLength)
        stream.readFully(payload)
        val checksum = ByteArray(32)
        stream.readFully(checksum)
        val actual = MessageDigest.getInstance("SHA-256").digest(payload)
        if (!MessageDigest.isEqual(checksum, actual))
            throw IOException("Custom draft checksum mismatch")
        return try {
            DataInputStream(ByteArrayInputStream(payload)).use { input ->
                if(input.readInt()!=magic)throw IOException("Unknown custom draft file format")
                val storedVersion=input.readInt()
                if(storedVersion !in 1..6 || (storedVersion !in listOf(3,5,6) && bytes.size>oldMaxFileBytes))
                    throw IOException("Unknown or oversized custom draft file version")
                val owner = input.readUTF()
                val athlete = input.readUTF()
                val cycleId = input.readUTF()
                val revision = input.readLong()
                if (!id.matches(owner) || !id.matches(athlete) ||
                    !id.matches(cycleId) ||
                    revision !in 1..9_007_199_254_740_991L)
                    throw IOException("Invalid draft owner or revision")
                val draft = if (input.readBoolean()) {
                    val size = input.readInt()
                    if (size !in 16..NativeCustomCycleDraftCodec.MAX_BYTES ||
                        size > input.available())
                        throw IOException("Invalid custom draft payload length")
                    val data = ByteArray(size)
                    input.readFully(data)
                    NativeCustomCycleDraftCodec.decode(data)
                } else null
                val receipts=when(storedVersion) {
                    1,4,5,6->emptyList()
                    2->listOf(NativeNamedPercentageDraftReceiptCodec.read(input))
                    else->{
                        val count=input.readInt()
                        if(count !in 2..NativeNamedPercentageDraftReceiptCodec.MAX_RECEIPTS)
                            throw IOException("Invalid named draft confirmation count")
                        java.util.Collections.unmodifiableList(List(count){
                            NativeNamedPercentageDraftReceiptCodec.read(input)})
                    }
                }
                val tiered=when(storedVersion) {
                    4->listOf(NativeTieredInitialDraftReceiptCodec.read(input))
                    5->{
                        val count=input.readInt()
                        if(count !in 2..NativeTieredInitialDraftReceiptCodec.MAX_RECEIPTS)
                            throw IOException("Invalid tier reference confirmation count")
                        java.util.Collections.unmodifiableList(List(count){
                            NativeTieredInitialDraftReceiptCodec.read(input)})
                    }
                    else->emptyList()
                }
                if(tiered.isNotEmpty() && (draft==null || !NativeTieredInitialDraftReceiptCodec.validBatch(tiered,owner,draft)))
                    throw IOException("Invalid initial tier confirmation evidence")
                if(receipts.isNotEmpty() && (draft==null ||
                    !NativeNamedPercentageDraftReceiptCodec.validBatch(receipts,owner,draft)))
                    throw IOException("Invalid named draft confirmation evidence")
                val undo=if(storedVersion==6) {
                    val policy=input.readUTF()
                    val source=input.readLong();val history=input.readLong();val consent=input.readLong()
                    val count=input.readInt()
                    if(count !in 16..NativeCustomCycleDraftCodec.MAX_BYTES || count>input.available())
                        throw IOException("Invalid optimization predecessor length")
                    val prior=ByteArray(count);input.readFully(prior)
                    NativeOptimizationUndoRecord(policy,NativeCustomCycleDraftCodec.decode(prior),
                        source,history,consent).also{
                        if(draft==null || !validOptimizationUndo(it,draft))
                            throw IOException("Invalid optimization predecessor")
                    }
                } else null
                if (input.available() != 0 || (draft != null &&
                    (draft.athleteId != athlete || draft.cycleId != cycleId ||
                        draft.revision != revision)))
                    throw IOException("Conflicting custom draft metadata")
                CustomDraftRecord(owner, athlete, cycleId, revision, draft,receipts,tiered,undo)
            }
        } catch (error: Exception) {
            throw IOException("Invalid persisted custom draft", error)
        }
    }

    private fun atomicWrite(file: Path, bytes: ByteArray) {
        Files.createDirectories(privateDirectory)
        if (Files.isSymbolicLink(privateDirectory))
            throw IOException("Linked private directory")
        val pending = Files.createTempFile(privateDirectory, "draft-", ".pending")
        try {
            FileChannel.open(pending, StandardOpenOption.WRITE,
                StandardOpenOption.TRUNCATE_EXISTING).use { channel ->
                val data = ByteBuffer.wrap(bytes)
                while (data.hasRemaining()) channel.write(data)
                channel.force(true)
            }
            try {
                Files.move(pending, file, StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING)
            } catch (error: AtomicMoveNotSupportedException) {
                throw IOException("Draft storage requires atomic rename", error)
            }
        } finally {
            Files.deleteIfExists(pending)
        }
    }

    fun read(ownerKey: String, cycleId: String): NativeCustomDraftReadResult {
        if (!id.matches(cycleId) || active(ownerKey) == null)
            return NativeCustomDraftReadResult.Rejected(
                NativeCustomDraftRefusal.NOT_AUTHORIZED)
        return try {
            fence.withOwnerTransaction(ownerKey) {
                val owner = active(ownerKey)
                    ?: return@withOwnerTransaction NativeCustomDraftReadResult.Rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                val record = try { decode(path(ownerKey, cycleId)) }
                    catch (_: Exception) {
                        return@withOwnerTransaction NativeCustomDraftReadResult.Rejected(
                            NativeCustomDraftRefusal.CORRUPT_RECORD)
                    }
                if (active(ownerKey) != owner)
                    NativeCustomDraftReadResult.Rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                else if (record == null)
                    NativeCustomDraftReadResult.Missing
                else if (record.ownerKey != ownerKey ||
                    record.athleteId != owner.athleteId ||
                    record.cycleId != cycleId)
                    NativeCustomDraftReadResult.Rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                else if (record.draft == null)
                    NativeCustomDraftReadResult.Deleted(record.revision)
                else NativeCustomDraftReadResult.Found(record.draft,record.namedReceipts,record.tieredInitialReceipts,record.optimizationUndo)
            }
        } catch (_: Exception) {
            NativeCustomDraftReadResult.Rejected(
                NativeCustomDraftRefusal.STORAGE_UNAVAILABLE)
        }
    }

    /**
     * Owner-scoped saved-program picker. The file names are hashes, not
     * discoverable IDs. Walk only the bounded native draft namespace under
     * the same revision lock; validate the envelope, source owner and
     * canonical file path before showing a single title.
     *
     * A corrupt record refuses the complete listing rather than producing
     * a misleading "no programs" result. Tombstones are never shown.
     * This is navigation only, not approval or training authorization.
     */
    fun listOwned(ownerKey:String):NativeCustomDraftListResult {
        fun rejected(reason:NativeCustomDraftRefusal)=
            NativeCustomDraftListResult.Rejected(reason)
        if(active(ownerKey)==null)return rejected(
            NativeCustomDraftRefusal.NOT_AUTHORIZED)
        return try {
            fence.withOwnerTransaction(ownerKey) {
                val owner=active(ownerKey)
                    ?:return@withOwnerTransaction rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                if(!Files.exists(privateDirectory))
                    return@withOwnerTransaction NativeCustomDraftListResult.Ready(
                        emptyList())
                if(Files.isSymbolicLink(privateDirectory) ||
                    !Files.isDirectory(privateDirectory))
                    return@withOwnerTransaction rejected(
                        NativeCustomDraftRefusal.STORAGE_UNAVAILABLE)
                val names=Regex("^draft-[0-9a-f]{64}\\.bin$")
                val files=Files.list(privateDirectory).use { stream ->
                    stream.filter { names.matches(it.fileName.toString()) }
                        .limit(513).toArray().map {it as Path}
                }
                if(files.size>512)
                    return@withOwnerTransaction rejected(
                        NativeCustomDraftRefusal.STORAGE_UNAVAILABLE)
                val drafts=ArrayList<NativeCustomDraftSummary>()
                for(file in files) {
                    val saved=try {decode(file)}catch(_:Exception) {
                        return@withOwnerTransaction rejected(
                            NativeCustomDraftRefusal.CORRUPT_RECORD)
                    } ?:return@withOwnerTransaction rejected(
                        NativeCustomDraftRefusal.CORRUPT_RECORD)
                    if(path(saved.ownerKey,saved.cycleId)!=file)
                        return@withOwnerTransaction rejected(
                            NativeCustomDraftRefusal.CORRUPT_RECORD)
                    if(saved.ownerKey!=ownerKey)continue
                    if(saved.athleteId!=owner.athleteId)
                        return@withOwnerTransaction rejected(
                            NativeCustomDraftRefusal.NOT_AUTHORIZED)
                    saved.draft?.let {draft->
                        drafts+=NativeCustomDraftSummary(
                            draft.cycleId,draft.title,draft.blocks.size,
                            draft.revision,draft.goal,draft.blocks.sumOf{it.weeks},
                            draft.blocks.minOfOrNull{it.days.size} ?: 0,
                            draft.blocks.maxOfOrNull{it.days.size} ?: 0)
                    }
                }
                if(active(ownerKey)!=owner)
                    rejected(NativeCustomDraftRefusal.NOT_AUTHORIZED)
                else NativeCustomDraftListResult.Ready(
                    java.util.Collections.unmodifiableList(
                        drafts.sortedWith(compareBy<NativeCustomDraftSummary>{
                            it.title.lowercase(java.util.Locale.ROOT)
                        }.thenBy {it.cycleId})))
            }
        }catch(_:Exception) {
            rejected(NativeCustomDraftRefusal.STORAGE_UNAVAILABLE)
        }
    }

    /** Store exactly the next author's draft version, never a workout grant. */
    fun save(
        ownerKey: String, cycleId: String, expectedRevision: Long,
        draft: CustomTrainingCycle
    ): NativeCustomDraftWriteResult =
        commit(ownerKey, cycleId, expectedRevision, draft, deleting = false)

    /** Only the owner-fenced named reviewer may call this internal write.
     * Ordinary save/delete deliberately discard any older confirmation. */
    internal fun saveReviewedNamed(ownerKey:String,cycleId:String,expectedRevision:Long,
        draft:CustomTrainingCycle,receipt:NativeNamedPercentageDraftReceipt):NativeCustomDraftWriteResult =
        saveReviewedNamedBatch(ownerKey,cycleId,expectedRevision,draft,listOf(receipt))

    internal fun saveReviewedNamedBatch(ownerKey:String,cycleId:String,expectedRevision:Long,
        draft:CustomTrainingCycle,receipts:List<NativeNamedPercentageDraftReceipt>):NativeCustomDraftWriteResult =
        commit(ownerKey,cycleId,expectedRevision,draft,deleting=false,
            namedReceipts=java.util.Collections.unmodifiableList(receipts.toList()))

    internal fun saveReviewedTieredInitial(ownerKey:String,cycleId:String,expectedRevision:Long,
        draft:CustomTrainingCycle,receipt:NativeTieredInitialDraftReceipt):NativeCustomDraftWriteResult =
        saveReviewedTieredInitialBatch(ownerKey,cycleId,expectedRevision,draft,listOf(receipt))

    internal fun saveReviewedTieredInitialBatch(ownerKey:String,cycleId:String,expectedRevision:Long,
        draft:CustomTrainingCycle,receipts:List<NativeTieredInitialDraftReceipt>):NativeCustomDraftWriteResult =
        commit(ownerKey,cycleId,expectedRevision,draft,deleting=false,
            tieredInitialReceipts=java.util.Collections.unmodifiableList(receipts.toList()))

    private fun validOptimizationUndo(undo:NativeOptimizationUndoRecord,draft:CustomTrainingCycle):Boolean =
        undo.policyVersion=="native-whole-cycle-volume-v1" &&
            undo.sourceRevision in 1..9_007_199_254_740_991L &&
            undo.historyRevision in 0..9_007_199_254_740_991L &&
            undo.consentRevision in 1..9_007_199_254_740_991L &&
            undo.prior.cycleId==draft.cycleId && undo.prior.athleteId==draft.athleteId &&
            undo.prior.revision==draft.revision-1 &&
            undo.prior.copy(revision=draft.revision)!=draft

    internal fun saveOptimized(ownerKey:String,cycleId:String,expectedRevision:Long,
        draft:CustomTrainingCycle,undo:NativeOptimizationUndoRecord):NativeCustomDraftWriteResult =
        commit(ownerKey,cycleId,expectedRevision,draft,deleting=false,optimizationUndo=undo)

    /** Versioned tombstone prevents queued offline autosaves restoring a delete. */
    fun delete(
        ownerKey: String, cycleId: String, expectedRevision: Long
    ): NativeCustomDraftWriteResult =
        commit(ownerKey, cycleId, expectedRevision, null, deleting = true)

    private fun commit(
        ownerKey: String, cycleId: String, expectedRevision: Long,
        draft: CustomTrainingCycle?, deleting: Boolean,
        namedReceipts:List<NativeNamedPercentageDraftReceipt> = emptyList(),
        tieredInitialReceipts:List<NativeTieredInitialDraftReceipt> = emptyList(),
        optimizationUndo:NativeOptimizationUndoRecord?=null
    ): NativeCustomDraftWriteResult {
        if (!id.matches(cycleId) || expectedRevision !in 0..9_007_199_254_740_990L ||
            (!deleting && (draft == null || draft.cycleId != cycleId ||
                draft.revision != expectedRevision + 1)))
            return NativeCustomDraftWriteResult.Rejected(
                NativeCustomDraftRefusal.INVALID_DRAFT)
        if (active(ownerKey) == null)
            return NativeCustomDraftWriteResult.Rejected(
                NativeCustomDraftRefusal.NOT_AUTHORIZED)
        return try {
            fence.withOwnerTransaction(ownerKey) {
                val owner = active(ownerKey)
                    ?: return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                if (draft != null && draft.athleteId != owner.athleteId)
                    return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                val file = path(ownerKey, cycleId)
                val previous = try { decode(file) } catch (_: Exception) {
                    return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.CORRUPT_RECORD)
                }
                if (previous != null &&
                    (previous.ownerKey != ownerKey ||
                        previous.athleteId != owner.athleteId ||
                        previous.cycleId != cycleId))
                    return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                if ((previous?.revision ?: 0L) != expectedRevision ||
                    (deleting && previous == null))
                    return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.STALE_REVISION)
                if(optimizationUndo!=null &&
                    (previous==null || previous.draft!=optimizationUndo.prior ||
                        previous.namedReceipts.isNotEmpty() || previous.tieredInitialReceipts.isNotEmpty()))
                    return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.STALE_REVISION)
                val next = CustomDraftRecord(ownerKey, owner.athleteId,
                    cycleId, expectedRevision + 1, draft,namedReceipts,tieredInitialReceipts,optimizationUndo)
                val bytes = try { encode(next) } catch (_: Exception) {
                    return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.INVALID_DRAFT)
                }
                if (active(ownerKey) != owner)
                    return@withOwnerTransaction NativeCustomDraftWriteResult.Rejected(
                        NativeCustomDraftRefusal.NOT_AUTHORIZED)
                atomicWrite(file, bytes)
                NativeCustomDraftWriteResult.Committed(next.revision)
            }
        } catch (_: Exception) {
            NativeCustomDraftWriteResult.Rejected(
                NativeCustomDraftRefusal.STORAGE_UNAVAILABLE)
        }
    }
}
