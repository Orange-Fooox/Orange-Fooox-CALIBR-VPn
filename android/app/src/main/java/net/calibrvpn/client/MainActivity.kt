package net.calibrvpn.client

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import android.util.Base64
import androidx.core.content.FileProvider

class MainActivity : Activity() {
    private lateinit var web: WebView
    private val worker = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = true
        web.settings.allowContentAccess = false
        web.settings.allowFileAccessFromFileURLs = false
        web.settings.allowUniversalAccessFromFileURLs = false
        web.settings.javaScriptCanOpenWindowsAutomatically = false
        web.settings.setSupportMultipleWindows(false)
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: android.webkit.WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "file" && uri.host == null && uri.path?.startsWith("/android_asset/") == true) return false
                if (uri.scheme == "https") {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    return true
                }
                return true
            }
        }
        web.addJavascriptInterface(AndroidBridge(), "calibrAndroid")
        setContentView(web)
        web.loadUrl("file:///android_asset/index.html")
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun getServers(callbackId: String) {
            worker.execute {
                try {
                    val connection = (URL("https://www.vpngate.net/api/iphone/").openConnection() as HttpURLConnection)
                    connection.connectTimeout = 15000
                    connection.readTimeout = 20000
                    connection.instanceFollowRedirects = false
                    connection.setRequestProperty("User-Agent", "CALIBR-VPN/0.3.6 Android")
                    try {
                        val code = connection.responseCode
                        if (code != HttpURLConnection.HTTP_OK) throw IllegalStateException("VPN Gate вернул HTTP $code")
                        val body = connection.inputStream.use { input ->
                            val output = java.io.ByteArrayOutputStream()
                            val buffer = ByteArray(8192)
                            var total = 0
                            while (true) {
                                val count = input.read(buffer)
                                if (count < 0) break
                                total += count
                                if (total > 20 * 1024 * 1024) throw IllegalStateException("Ответ VPN Gate превышает 20 МБ")
                                output.write(buffer, 0, count)
                            }
                            output.toString(Charsets.UTF_8.name())
                        }
                        val rows = parseVpnGate(body)
                        val json = JSONArray()
                        rows.forEach { json.put(it) }
                        deliver(callbackId, json.toString(), null)
                    } finally {
                        connection.disconnect()
                    }
                } catch (e: Exception) {
                    deliver(callbackId, null, e.message ?: "Не удалось загрузить каталог VPN Gate")
                }
            }
        }

        @JavascriptInterface
        fun saveProfile(filename: String, base64: String) {
            try {
                if (!filename.matches(Regex("CALIBR-[A-Z]{2}-[0-9-]+\\.ovpn"))) throw IllegalArgumentException("Некорректное имя профиля")
                if (base64.length > 2_000_000) throw IllegalArgumentException("Профиль слишком большой")
                require(base64.matches(Regex("[A-Za-z0-9+/=\\r\\n]+"))) { "Некорректный Base64 профиля" }
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                require(bytes.isNotEmpty() && bytes.size <= 1_500_000) { "Недопустимый размер профиля" }
                val profileText = bytes.toString(Charsets.UTF_8)
                require(profileText.contains("<ca>") && profileText.contains("</ca>") && Regex("(?m)^remote\\s+[^\\s]+\\s+\\d+").containsMatchIn(profileText)) { "Профиль не прошёл базовую проверку" }
                val file = File(cacheDir, filename)
                file.writeBytes(bytes)
                runOnUiThread {
                    val profileUri = FileProvider.getUriForFile(this@MainActivity, "net.calibrvpn.client.fileprovider", file)
                    val open = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(profileUri, "application/x-openvpn-profile")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(open, "Импортировать профиль OpenVPN"))
                }
            } catch (e: Exception) {
                runOnUiThread { Toast.makeText(this@MainActivity, e.message ?: "Ошибка экспорта профиля", Toast.LENGTH_LONG).show() }
            }
        }
    }

    private fun deliver(callbackId: String, data: String?, error: String?) {
        val safeId = JSONObject.quote(callbackId)
        val payload = if (error == null) "{ok:true,data:$data}" else "{ok:false,error:${JSONObject.quote(error)}}"
        runOnUiThread { web.evaluateJavascript("window.__calibrAndroidResult && window.__calibrAndroidResult($safeId,$payload)", null) }
    }

    private fun parseVpnGate(csv: String): List<JSONObject> {
        val lines = csv.removePrefix("\uFEFF").lines()
        val headerIndex = lines.indexOfFirst { it.startsWith("#HostName,") || it.startsWith("HostName,") }
        require(headerIndex >= 0) { "VPN Gate вернул неизвестный формат" }
        val headers = parseCsvLine(lines[headerIndex].removePrefix("#"))
        return lines.drop(headerIndex + 1).filter { it.isNotBlank() && !it.startsWith("#") && !it.startsWith("*") }.mapNotNull { line ->
            val values = parseCsvLine(line)
            val row = headers.mapIndexed { i, key -> key to (values.getOrNull(i) ?: "") }.toMap()
            val ip = row["IP"].orEmpty()
            val country = row["CountryLong"].orEmpty()
            val config = row["OpenVPN_ConfigData_Base64"].orEmpty()
            val ping = row["Ping"]?.toLongOrNull() ?: 0L
            if (ip.isBlank() || country.isBlank() || config.isBlank() || ping <= 0) return@mapNotNull null
            JSONObject().apply {
                put("host", row["HostName"] ?: "")
                put("ip", ip)
                put("country", country)
                put("cc", row["CountryShort"] ?: "")
                put("ping", ping)
                put("speed", row["Speed"]?.toLongOrNull() ?: 0L)
                put("sessions", row["NumVpnSessions"]?.toIntOrNull() ?: 0)
                put("uptime", row["Uptime"]?.toLongOrNull() ?: 0L)
                put("config", config)
            }
        }
    }

    private fun parseCsvLine(line: String): List<String> {
        val out = mutableListOf<String>()
        val value = StringBuilder()
        var quoted = false
        var i = 0
        while (i < line.length) {
            val c = line[i]
            if (c == '"' && quoted && i + 1 < line.length && line[i + 1] == '"') { value.append('"'); i++ }
            else if (c == '"') quoted = !quoted
            else if (c == ',' && !quoted) { out.add(value.toString()); value.setLength(0) }
            else value.append(c)
            i++
        }
        out.add(value.toString())
        return out
    }

    override fun onDestroy() {
        worker.shutdownNow()
        web.removeJavascriptInterface("calibrAndroid")
        web.destroy()
        super.onDestroy()
    }
}
