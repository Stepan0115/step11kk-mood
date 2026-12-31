package com.step11kk.mood

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(MoodNativePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
