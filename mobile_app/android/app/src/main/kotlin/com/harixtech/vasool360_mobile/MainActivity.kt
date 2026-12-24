package com.harixtech.vasool360_mobile

import android.app.Activity
import android.content.Intent
import android.net.Uri
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File

class MainActivity : FlutterActivity() {
    private var pendingLogoResult: MethodChannel.Result? = null
    private val logoRequestCode = 7312

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "com.harixtech/vasool360/logo_picker")
            .setMethodCallHandler { call, result ->
                if (call.method != "pickLogo") {
                    result.notImplemented()
                } else if (pendingLogoResult != null) {
                    result.error("picker_busy", "A logo selection is already open.", null)
                } else {
                    pendingLogoResult = result
                    val picker = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "image/*"
                    }
                    startActivityForResult(picker, logoRequestCode)
                }
            }
    }

    @Deprecated("The system document picker returns through this legacy activity result API.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != logoRequestCode) return

        val result = pendingLogoResult ?: return
        pendingLogoResult = null
        val uri: Uri? = if (resultCode == Activity.RESULT_OK) data?.data else null
        if (uri == null) {
            result.success(null)
            return
        }

        try {
            val extension = when (contentResolver.getType(uri)?.lowercase()) {
                "image/png" -> "png"
                "image/webp" -> "webp"
                else -> "jpg"
            }
            val destination = File(filesDir, "vasool_custom_logo.$extension")
            contentResolver.openInputStream(uri).use { input ->
                requireNotNull(input) { "Could not open selected image." }
                destination.outputStream().use { output -> input.copyTo(output) }
            }
            result.success(destination.absolutePath)
        } catch (error: Exception) {
            result.error("logo_copy_failed", error.message, null)
        }
    }
}
