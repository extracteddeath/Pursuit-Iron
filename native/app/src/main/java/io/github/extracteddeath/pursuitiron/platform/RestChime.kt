// Pursuit Iron — the sound and buzz when rest runs out with the app open. The
// rest notification (RestTimer) alerts only while the app is in the
// background, so before Dec 27 an open app said nothing (Haiden: "There's no
// alert when a timer is up"). Plays on the notification stream, so the phone's
// own silent and vibrate modes still apply.
package io.github.extracteddeath.pursuitiron.platform

import android.content.Context
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

object RestChime {
    fun play(context: Context) {
        runCatching {
            val tone = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 90)
            tone.startTone(ToneGenerator.TONE_PROP_BEEP2, 600)
            Handler(Looper.getMainLooper()).postDelayed({ runCatching { tone.release() } }, 900)
        }
        runCatching {
            val vibrator = if (Build.VERSION.SDK_INT >= 31) (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            else @Suppress("DEPRECATION") (context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator)
            vibrator.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 180, 90, 180), -1))
        }
    }
}
