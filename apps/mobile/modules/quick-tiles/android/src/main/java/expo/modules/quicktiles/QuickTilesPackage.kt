package expo.modules.quicktiles

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

object ActivityLaunch {
  var byIntent = false
}

private const val DEEP_LINK_SCHEME = "tablodge"

private fun launchedByIntent(intent: Intent?): Boolean {
  if (intent == null) {
    return false
  }

  return intent.action == Intent.ACTION_SEND ||
    intent.action == Intent.ACTION_SEND_MULTIPLE ||
    (intent.action == Intent.ACTION_VIEW && intent.data?.scheme == DEEP_LINK_SCHEME)
}

class QuickTilesPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> {
    return listOf(QuickTilesActivityListener())
  }
}

class QuickTilesActivityListener : ReactActivityLifecycleListener {
  override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
    ActivityLaunch.byIntent = launchedByIntent(activity.intent)
  }

  override fun onNewIntent(intent: Intent?): Boolean {
    ActivityLaunch.byIntent = false
    return false
  }
}
