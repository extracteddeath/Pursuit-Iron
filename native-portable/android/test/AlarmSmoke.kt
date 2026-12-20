package iron.portable.android.test
import android.app.*
import android.content.Context
import android.os.SystemClock
import android.provider.Settings
import iron.portable.*
import iron.portable.android.*
import java.util.concurrent.Executor
import org.junit.*
import org.junit.runner.RunWith
import org.robolectric.*
import org.robolectric.annotation.Config
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[33,35],manifest=Config.NONE)
class AlarmSmoke {
    private val app: Application get() = RuntimeEnvironment.getApplication()
    private lateinit var adapter: RestAlarmAdapter
    private var state: CommittedRest? = null
    private val host = object: RestAlarmHost {
        override val workoutExecutor = Executor { it.run() }
        override val restSmallIcon = android.R.drawable.ic_lock_idle_alarm
        override fun readCommittedRest() = state
        override fun onRestResult(result:RestResult) {}
    }
    private fun commit(due: Boolean) {
        val day=PlanDay("plan","r","week","day")
        val id=SlotIdentity("curl","slot","gym","db","none")
        val slot=ScheduledSlot(id,"lb",ScheduledWork.Straight(listOf(WorkingTarget(1000,8,2,1))))
        val a=ScheduledAuthority(ScheduledRequest(day,"workout",1000),listOf(slot),listOf(ExactStock(id,"lb",listOf(1000))),emptyList())
        val e=ReplayEventEnvelope("e","complete","workout",0,2000)
        val events=listOf(OrdinarySetEvent(e,"[\"slot\",1]",SetActual(1000,8,2,"lb")))
        val snapshot=ReplayEnvelope("workout",1000,1,2000,"active",listOf(e))
        val ready=replayScheduledWorkout(a,snapshot,events) as ScheduledResult.Ready
        val sample=adapter.sample()!!
        val anchor=ScheduledClock("workout",1,2000,ready.session.timer!!.identity(),sample)
        state=CommittedRest(a,snapshot,events,ready.issue,anchor)
        if(due) SystemClock.sleep(1100)
    }
    @Before fun before() {
        Settings.Global.putInt(app.contentResolver,Settings.Global.BOOT_COUNT,7)
        adapter=RestAlarmAdapter(app,host)
        check(adapter.sample()!!.bootId=="boot-7")
    }
    @Test fun staleCallback() {
        commit(true)
        Assert.assertEquals(RestResult.STALE,adapter.sync("old"))
    }
    @Test fun reboot() {
        commit(false)
        Settings.Global.putInt(app.contentResolver,Settings.Global.BOOT_COUNT,8)
        Assert.assertEquals(RestResult.CLOCK_REVIEW,adapter.sync())
    }
    @Test fun scheduleAndCancel() {
        commit(false)
        val manager=app.getSystemService(AlarmManager::class.java)!!
        org.robolectric.shadows.ShadowAlarmManager.setCanScheduleExactAlarms(false)
        Assert.assertEquals(RestResult.INEXACT,adapter.sync())
        Assert.assertEquals(1,shadowOf(manager).scheduledAlarms.size)
        org.robolectric.shadows.ShadowAlarmManager.setCanScheduleExactAlarms(true)
        Assert.assertEquals(RestResult.EXACT,adapter.sync())
        Assert.assertEquals(1,shadowOf(manager).scheduledAlarms.size)
        state=null
        Assert.assertEquals(RestResult.IDLE,adapter.sync())
        Assert.assertEquals(0,shadowOf(manager).scheduledAlarms.size)
    }
    @Test fun permissionAndRestart() {
        commit(true)
        shadowOf(app).denyPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
        Assert.assertEquals(RestResult.PERMISSION_REQUIRED,adapter.sync())
        shadowOf(app).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
        Assert.assertEquals(RestResult.POSTED,adapter.sync())
        Assert.assertEquals(RestResult.IDLE,RestAlarmAdapter(app,host).sync())
        Assert.assertEquals(1,app.getSystemService(NotificationManager::class.java)!!.activeNotifications.size)
    }
    @Test fun blockedChannel() {
        commit(true)
        shadowOf(app).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
        val n=app.getSystemService(NotificationManager::class.java)!!
        shadowOf(n).setNotificationsEnabled(false)
        Assert.assertEquals(RestResult.CHANNEL_BLOCKED,adapter.sync())
    }
}
