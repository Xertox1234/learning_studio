package com.learningstudio.mobile

import android.content.Context
import android.view.WindowManager
import android.view.accessibility.CaptioningManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger

        // Whether films start with captions (film_captions.dart).
        MethodChannel(messenger, "learning_studio/captions").setMethodCallHandler { call, result ->
            if (call.method == "enabled") {
                val captions = getSystemService(Context.CAPTIONING_SERVICE) as CaptioningManager
                result.success(captions.isEnabled)
            } else {
                result.notImplemented()
            }
        }

        // Keeps the screen on while a film plays (video_film.dart).
        MethodChannel(messenger, "learning_studio/screen").setMethodCallHandler { call, result ->
            if (call.method == "stayOn") {
                val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                if (call.arguments == true) window.addFlags(flag) else window.clearFlags(flag)
                result.success(null)
            } else {
                result.notImplemented()
            }
        }
    }
}
