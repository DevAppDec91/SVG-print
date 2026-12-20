package fr.printmonitor.printers

import fr.printmonitor.data.PrintStatus
import fr.printmonitor.data.PrinterState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.Authenticator
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.Route
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest

// ====================================================================== Klipper / Moonraker
/**
 * Klipper + Moonraker (Elegoo Neptune 4, OrangeStorm Giga, K1 rooté…) : WebSocket JSON-RPC ws://IP:7125/websocket,
 * abonnement aux objets print_stats, extruder, heater_bed, display_status.
 */
class MoonrakerClient(
    private val ip: String,
    private val cameraOverride: String,
    target: MutableStateFlow<PrinterState>,
    http: OkHttpClient,
    scope: CoroutineScope,
) : WsPrinterClient(target, http, scope) {
    override val url get() = "ws://$ip:7125/websocket"
    private var rpcId = 10
    private var progress: Double? = null
    private var duration: Double? = null

    private fun rpc(method: String, params: JSONObject? = null) {
        val o = JSONObject().put("jsonrpc", "2.0").put("method", method).put("id", rpcId++)
        if (params != null) o.put("params", params)
        send(o.toString())
    }

    override fun onOpened() {
        target.update {
            it.copy(
                cameraUrl = cameraOverride.ifBlank { "http://$ip:8080/?action=stream" },
                cameraFallbackUrl = if (cameraOverride.isBlank()) "http://$ip/webcam/?action=stream" else null,
            )
        }
        val objs = JSONObject()
            .put("print_stats", JSONObject.NULL)
            .put("extruder", JSONArray(listOf("temperature", "target")))
            .put("heater_bed", JSONArray(listOf("temperature", "target")))
            .put("display_status", JSONArray(listOf("progress")))
            .put("virtual_sdcard", JSONArray(listOf("progress")))
        rpc("printer.objects.subscribe", JSONObject().put("objects", objs))
    }

    override fun keepAlive() = rpc("server.info")
    override fun pause() = rpc("printer.print.pause")
    override fun resume() = rpc("printer.print.resume")
    override fun cancel() = rpc("printer.print.cancel")
    override fun setLight(on: Boolean) = rpc("printer.gcode.script", JSONObject().put("script", if (on) "SET_LED LED=chamber_light WHITE=1" else "SET_LED LED=chamber_light WHITE=0"))

    override fun onText(text: String) {
        val o = JSONObject(text)
        val st = when {
            o.optString("method") == "notify_status_update" -> o.optJSONArray("params")?.optJSONObject(0)
            o.optJSONObject("result")?.has("status") == true -> o.getJSONObject("result").getJSONObject("status")
            o.optString("method") == "notify_klippy_disconnected" -> { target.update { it.copy(status = PrintStatus.ERROR, message = "Klipper arrêté") }; null }
            else -> null
        } ?: return
        val ps = st.optJSONObject("print_stats")
        val ex = st.optJSONObject("extruder")
        val bed = st.optJSONObject("heater_bed")
        st.optJSONObject("display_status")?.dbl("progress")?.let { progress = it }
        st.optJSONObject("virtual_sdcard")?.dbl("progress")?.let { if (progress == null || progress == 0.0) progress = it }
        ps?.dbl("print_duration")?.let { duration = it }
        target.update { s ->
            val status = when (ps?.optString("state")) {
                null, "" -> s.status
                "printing" -> PrintStatus.PRINTING
                "paused" -> PrintStatus.PAUSED
                "complete" -> PrintStatus.FINISHED
                "cancelled" -> PrintStatus.STOPPED
                "error" -> PrintStatus.ERROR
                else -> PrintStatus.IDLE
            }
            val p = progress
            val d = duration
            val info = ps?.optJSONObject("info")
            s.copy(
                status = status,
                nozzle = ex?.dbl("temperature") ?: s.nozzle, nozzleTarget = ex?.dbl("target") ?: s.nozzleTarget,
                bed = bed?.dbl("temperature") ?: s.bed, bedTarget = bed?.dbl("target") ?: s.bedTarget,
                progress = p?.let { (it * 100).toInt() } ?: s.progress,
                fileName = ps?.optString("filename")?.takeIf { it.isNotBlank() }?.substringAfterLast('/') ?: s.fileName,
                layer = info?.int("current_layer") ?: s.layer,
                totalLayers = info?.int("total_layer") ?: s.totalLayers,
                elapsedSec = d?.toLong() ?: s.elapsedSec,
                remainingSec = if (p != null && d != null && p > 0.01) (d * (1 - p) / p).toLong() else s.remainingSec,
                message = ps?.optString("message")?.takeIf { it.isNotBlank() } ?: s.message,
            )
        }
    }
}

// ====================================================================== Authentification HTTP Digest
/** Authentification Digest (RFC 2617) pour OkHttp : PrusaLink, UltiMaker. */
class DigestAuth(private val user: String, private val pass: String) : Authenticator {
    private var nc = 0
    override fun authenticate(route: Route?, response: Response): Request? {
        if (response.request.header("Authorization") != null && responseCount(response) >= 2) return null
        val h = response.headers("WWW-Authenticate").firstOrNull { it.startsWith("Digest", true) } ?: return null
        val f = Regex("(\\w+)=(?:\"([^\"]*)\"|([^,\\s]*))").findAll(h.substringAfter(' ')).associate { it.groupValues[1].lowercase() to it.groupValues[2].ifEmpty { it.groupValues[3] } }
        val realm = f["realm"] ?: ""; val nonce = f["nonce"] ?: return null
        val uri = response.request.url.encodedPath + (response.request.url.encodedQuery?.let { "?$it" } ?: "")
        val method = response.request.method
        val ha1 = md5("$user:$realm:$pass"); val ha2 = md5("$method:$uri")
        val qop = f["qop"]?.split(',')?.map { it.trim() }?.let { if ("auth" in it) "auth" else it.first() }
        val ncs = String.format("%08x", ++nc)
        val cnonce = java.lang.Long.toHexString(System.nanoTime())
        val resp = if (qop != null) md5("$ha1:$nonce:$ncs:$cnonce:$qop:$ha2") else md5("$ha1:$nonce:$ha2")
        val sb = StringBuilder("Digest username=\"$user\", realm=\"$realm\", nonce=\"$nonce\", uri=\"$uri\", response=\"$resp\"")
        f["opaque"]?.let { sb.append(", opaque=\"$it\"") }
        f["algorithm"]?.let { sb.append(", algorithm=$it") }
        if (qop != null) sb.append(", qop=$qop, nc=$ncs, cnonce=\"$cnonce\"")
        return response.request.newBuilder().header("Authorization", sb.toString()).build()
    }
    private fun responseCount(r: Response): Int { var n = 1; var p = r.priorResponse; while (p != null) { n++; p = p.priorResponse }; return n }
    companion object {
        fun md5(s: String) = MessageDigest.getInstance("MD5").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }
    }
}

// ====================================================================== Interrogation HTTP périodique
/** Imprimantes sans connexion permanente : état relu toutes les 3 s, tout de suite au retour du réseau. */
abstract class PollingClient(
    protected val target: MutableStateFlow<PrinterState>,
    private val scope: CoroutineScope,
) : PrinterClient {
    private var job: Job? = null
    private val wake = Channel<Unit>(Channel.CONFLATED)
    protected abstract fun poll()

    override fun start() {
        if (job?.isActive == true) return
        job = scope.launch(Dispatchers.IO) {
            var fails = 0
            while (isActive) {
                try { poll(); fails = 0; target.update { it.copy(message = null) } }
                catch (e: Exception) {
                    fails++
                    if (fails >= 2) target.update { it.copy(status = PrintStatus.OFFLINE, message = e.message ?: "Connexion impossible") }
                }
                withTimeoutOrNull(if (fails == 0) 3_000L else minOf(15_000L, 3_000L * fails)) { wake.receive() }
            }
        }
    }
    override fun stop() { job?.cancel(); job = null; target.update { it.copy(status = PrintStatus.OFFLINE) } }
    override fun kick() { wake.trySend(Unit) }
    protected fun async(block: () -> Unit) { scope.launch(Dispatchers.IO) { try { block() } catch (e: Exception) { target.update { it.copy(message = e.message) } } } }
}

private fun OkHttpClient.json(req: Request): Any? = newCall(req).execute().use { r ->
    if (r.code == 401) throw IllegalStateException("Accès refusé : vérifiez les identifiants dans Réglages")
    if (r.code == 404 || r.code == 204) return@use null
    if (!r.isSuccessful) throw IllegalStateException("HTTP ${r.code}")
    val t = r.body?.string().orEmpty().trim()
    when { t.startsWith("{") -> JSONObject(t); t.startsWith("[") -> JSONArray(t); t.startsWith("\"") -> t.trim('"'); else -> t }
}

// ====================================================================== PrusaLink
/** Prusa MK4/MK4S, MK3.9, Core One, XL, MINI : API PrusaLink v1 (Digest « maker » + mot de passe, ou clé API). */
class PrusaLinkClient(
    private val ip: String, user: String, password: String, private val apiKey: String,
    baseHttp: OkHttpClient, target: MutableStateFlow<PrinterState>, scope: CoroutineScope,
) : PollingClient(target, scope) {
    private val http = baseHttp.newBuilder().readTimeout(6, java.util.concurrent.TimeUnit.SECONDS)
        .apply { if (apiKey.isBlank()) authenticator(DigestAuth(user.ifBlank { "maker" }, password)) }.build()
    private var jobId: Int? = null
    private fun req(path: String) = Request.Builder().url("http://$ip$path").apply { if (apiKey.isNotBlank()) header("X-Api-Key", apiKey) }

    override fun poll() {
        val st = http.json(req("/api/v1/status").build()) as? JSONObject ?: throw IllegalStateException("Réponse PrusaLink inattendue")
        val p = st.optJSONObject("printer") ?: JSONObject()
        val j = st.optJSONObject("job")
        jobId = j?.int("id")
        var file: String? = null
        if (j != null) try { (http.json(req("/api/v1/job").build()) as? JSONObject)?.optJSONObject("file")?.let { file = it.optString("display_name").ifBlank { it.optString("name") } } } catch (_: Exception) {}
        target.update { s ->
            s.copy(
                status = when (p.optString("state").uppercase()) {
                    "PRINTING" -> PrintStatus.PRINTING
                    "PAUSED" -> PrintStatus.PAUSED
                    "FINISHED" -> PrintStatus.FINISHED
                    "STOPPED" -> PrintStatus.STOPPED
                    "ERROR", "ATTENTION" -> PrintStatus.ERROR
                    else -> PrintStatus.IDLE
                },
                nozzle = p.dbl("temp_nozzle"), nozzleTarget = p.dbl("target_nozzle"),
                bed = p.dbl("temp_bed"), bedTarget = p.dbl("target_bed"),
                progress = j?.int("progress") ?: if (j == null) null else s.progress,
                elapsedSec = j?.lng("time_printing"), remainingSec = j?.lng("time_remaining"),
                fileName = file ?: s.fileName,
                message = if (p.optString("state").uppercase() == "ATTENTION") "L'imprimante demande une intervention" else null,
            )
        }
    }
    private fun jobCmd(method: String, suffix: String) = async {
        val id = jobId ?: return@async
        http.newCall(req("/api/v1/job/$id$suffix").method(method, if (method == "PUT") ByteArray(0).toRequestBody() else null).build()).execute().close()
        kick()
    }
    override fun pause() = jobCmd("PUT", "/pause")
    override fun resume() = jobCmd("PUT", "/resume")
    override fun cancel() = jobCmd("DELETE", "")
    override fun setLight(on: Boolean) {}
}

// ====================================================================== UltiMaker
/** UltiMaker S3/S5/S7, UM3, 2+ Connect : API locale (lecture libre ; commandes avec l'appairage Digest). */
class UltimakerClient(
    private val ip: String, private val cameraOverride: String, umId: String, umKey: String,
    baseHttp: OkHttpClient, target: MutableStateFlow<PrinterState>, scope: CoroutineScope,
) : PollingClient(target, scope) {
    private val http = baseHttp.newBuilder().readTimeout(6, java.util.concurrent.TimeUnit.SECONDS)
        .apply { if (umId.isNotBlank()) authenticator(DigestAuth(umId, umKey)) }.build()
    private val paired = umId.isNotBlank()

    override fun poll() {
        val pr = http.json(Request.Builder().url("http://$ip/api/v1/printer").build()) as? JSONObject ?: throw IllegalStateException("Réponse inattendue")
        val job = http.json(Request.Builder().url("http://$ip/api/v1/print_job").build()) as? JSONObject
        val hot = pr.optJSONArray("heads")?.optJSONObject(0)?.optJSONArray("extruders")?.optJSONObject(0)?.optJSONObject("hotend")?.optJSONObject("temperature")
        val bed = pr.optJSONObject("bed")?.optJSONObject("temperature")
        target.update { s ->
            val js = job?.optString("state")
            s.copy(
                status = when {
                    pr.optString("status") == "error" -> PrintStatus.ERROR
                    js == null || js == "none" -> PrintStatus.IDLE
                    js in setOf("paused", "pausing") -> PrintStatus.PAUSED
                    js in setOf("post_print", "wait_cleanup") -> if (job?.optString("result") == "Aborted") PrintStatus.STOPPED else PrintStatus.FINISHED
                    js == "wait_user_action" -> PrintStatus.PAUSED
                    else -> PrintStatus.PRINTING
                },
                nozzle = hot?.dbl("current"), nozzleTarget = hot?.dbl("target"),
                bed = bed?.dbl("current"), bedTarget = bed?.dbl("target"),
                progress = job?.dbl("progress")?.let { (it * 100).toInt() },
                fileName = job?.optString("name")?.takeIf { it.isNotBlank() } ?: s.fileName,
                elapsedSec = job?.lng("time_elapsed"),
                remainingSec = job?.let { j -> val t = j.lng("time_total"); val e = j.lng("time_elapsed"); if (t != null && e != null) (t - e).coerceAtLeast(0) else null },
                cameraUrl = cameraOverride.ifBlank { "http://$ip:8080/?action=stream" },
                message = if (!paired) "Commandes à distance : appairez l'imprimante depuis l'application (onglet Modèle 3D ou Relief SVG)" else null,
            )
        }
    }
    private fun put(path: String, body: JSONObject) = async {
        http.newCall(Request.Builder().url("http://$ip$path").put(body.toString().toRequestBody("application/json".toMediaType())).build()).execute().close()
        kick()
    }
    override fun pause() = put("/api/v1/print_job/state", JSONObject().put("target", "pause"))
    override fun resume() = put("/api/v1/print_job/state", JSONObject().put("target", "print"))
    override fun cancel() = put("/api/v1/print_job/state", JSONObject().put("target", "abort"))
    override fun setLight(on: Boolean) = put("/api/v1/printer/led", JSONObject().put("brightness", if (on) 100 else 0))
}

// ====================================================================== Bambu Lab
/** Bambu Lab X1/P1/A1/H2D en mode LAN + développeur : rapports MQTT (TLS 8883), commandes pause/reprise/arrêt/lumière. */
class BambuClient(
    private val ip: String, private val serial: String, private val code: String, private val jpegCamera: Boolean,
    private val cameraOverride: String,
    private val target: MutableStateFlow<PrinterState>, private val scope: CoroutineScope,
) : PrinterClient {
    private var job: Job? = null
    @Volatile private var mqtt: BambuLan.Mqtt? = null
    private val wake = Channel<Unit>(Channel.CONFLATED)
    private val report = JSONObject() // les P1/A1 n'envoient que les champs modifiés : on cumule

    override fun start() {
        if (job?.isActive == true) return
        if (serial.isBlank() || code.isBlank()) {
            target.update { it.copy(status = PrintStatus.OFFLINE, message = "Bambu Lab : renseignez le n° de série et le code d'accès dans Réglages") }
            return
        }
        job = scope.launch(Dispatchers.IO) {
            var backoff = 2_000L
            while (isActive) {
                var m: BambuLan.Mqtt? = null
                try {
                    m = BambuLan.mqtt(ip, serial, code)
                    mqtt = m
                    backoff = 2_000L
                    target.update { it.copy(message = null, cameraUrl = cameraOverride.ifBlank { if (jpegCamera) "bambu://bblp:${java.net.URLEncoder.encode(code, "UTF-8")}@$ip" else "" }.ifBlank { null }) }
                    m.pushAll()
                    var lastPing = System.currentTimeMillis()
                    while (isActive) {
                        val msg = try { m.next() } catch (e: java.net.SocketTimeoutException) { null }
                        if (System.currentTimeMillis() - lastPing > 20_000) { m.ping(); lastPing = System.currentTimeMillis() }
                        val p = msg?.optJSONObject("print") ?: continue
                        p.keys().forEach { k -> report.put(k, p.get(k)) }
                        apply()
                    }
                } catch (e: Exception) {
                    if (!isActive) break
                    target.update { it.copy(status = PrintStatus.OFFLINE, message = e.message ?: "Connexion impossible") }
                } finally { m?.close(); mqtt = null }
                val woken = withTimeoutOrNull(backoff) { wake.receive() } != null
                backoff = if (woken) 2_000L else (backoff * 2).coerceAtMost(15_000L)
            }
        }
    }

    private fun apply() {
        val r = report
        target.update { s ->
            val light = r.optJSONArray("lights_report")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) }.firstOrNull { it.optString("node") == "chamber_light" }?.optString("mode") == "on" }
            val err = r.optInt("print_error", 0)
            s.copy(
                status = when (r.optString("gcode_state").uppercase()) {
                    "RUNNING", "PREPARE", "SLICING" -> PrintStatus.PRINTING
                    "PAUSE" -> PrintStatus.PAUSED
                    "FINISH" -> PrintStatus.FINISHED
                    "FAILED" -> if (err == 0 || err == 50348044) PrintStatus.STOPPED else PrintStatus.ERROR
                    "" -> s.status
                    else -> PrintStatus.IDLE
                },
                nozzle = r.dbl("nozzle_temper") ?: s.nozzle, nozzleTarget = r.dbl("nozzle_target_temper") ?: s.nozzleTarget,
                bed = r.dbl("bed_temper") ?: s.bed, bedTarget = r.dbl("bed_target_temper") ?: s.bedTarget,
                chamber = r.dbl("chamber_temper") ?: s.chamber,
                progress = r.int("mc_percent") ?: s.progress,
                remainingSec = r.lng("mc_remaining_time")?.times(60) ?: s.remainingSec,
                layer = r.int("layer_num") ?: s.layer, totalLayers = r.int("total_layer_num") ?: s.totalLayers,
                fileName = (r.optString("subtask_name").ifBlank { r.optString("gcode_file") }).takeIf { it.isNotBlank() }?.substringAfterLast('/') ?: s.fileName,
                lightOn = light ?: s.lightOn,
                message = if (err != 0 && err != 50348044) "Erreur imprimante (code ${Integer.toHexString(err)})" else null,
            )
        }
    }

    private fun cmd(o: JSONObject) { scope.launch(Dispatchers.IO) { try { mqtt?.publish(o) } catch (_: Exception) {} } }
    private fun printCmd(c: String) = cmd(JSONObject().put("print", JSONObject().put("sequence_id", "0").put("command", c)))
    override fun pause() = printCmd("pause")
    override fun resume() = printCmd("resume")
    override fun cancel() = printCmd("stop")
    override fun setLight(on: Boolean) {
        cmd(JSONObject().put("system", JSONObject().put("sequence_id", "0").put("command", "ledctrl").put("led_node", "chamber_light")
            .put("led_mode", if (on) "on" else "off").put("led_on_time", 500).put("led_off_time", 500).put("loop_times", 0).put("interval_time", 0)))
        target.update { it.copy(lightOn = on) }
    }
    override fun kick() { try { mqtt?.close() } catch (_: Exception) {}; wake.trySend(Unit) }
    override fun stop() { job?.cancel(); job = null; try { mqtt?.close() } catch (_: Exception) {}; target.update { it.copy(status = PrintStatus.OFFLINE) } }
}
