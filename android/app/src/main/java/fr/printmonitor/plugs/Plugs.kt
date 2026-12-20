package fr.printmonitor.plugs

import fr.printmonitor.data.AppConfig
import fr.printmonitor.data.PlugType
import fr.printmonitor.data.PrinterId
import fr.printmonitor.tapo.TapoKlapClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.DataInputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URLEncoder

/** Relevé d'une prise : marche/arrêt, puissance instantanée (W) et énergie du jour (Wh) si la prise les mesure. */
data class PlugReading(val on: Boolean?, val powerW: Double? = null, val todayWh: Double? = null)

/** Prise connectée, quel que soit le fabricant. */
interface PlugClient {
    suspend fun read(): PlugReading
    suspend fun setOn(on: Boolean)
    /** Réseau revenu : oublier la session en cours. */
    fun resetSession() {}
}

class PlugException(message: String) : Exception(message)

object Plugs {
    /** Client de la prise de cette imprimante, ou null si elle n'est pas (complètement) renseignée. */
    fun create(cfg: AppConfig, id: PrinterId, http: OkHttpClient): PlugClient? {
        if (!cfg.plugReady(id)) return null
        val pc = cfg.printer(id)
        return when (pc.plugType) {
            PlugType.TAPO -> TapoPlug(TapoKlapClient(pc.plugIp, cfg.tapoEmail, cfg.tapoPassword, http))
            PlugType.KASA -> KasaPlug(pc.plugIp)
            PlugType.SHELLY -> ShellyPlug(pc.plugIp, http)
            PlugType.TASMOTA -> TasmotaPlug(pc.plugIp, http)
            PlugType.HOME_ASSISTANT -> HomeAssistantPlug(cfg.haUrl, cfg.haToken, pc.plugEntity, http)
        }
    }
}

private suspend fun OkHttpClient.getJson(url: String, headers: Map<String, String> = emptyMap()): JSONObject = withContext(Dispatchers.IO) {
    val rb = Request.Builder().url(url)
    headers.forEach { (k, v) -> rb.header(k, v) }
    newCall(rb.build()).execute().use { r ->
        if (r.code == 401) throw PlugException("Accès refusé (HTTP 401) : vérifiez les identifiants")
        if (!r.isSuccessful) throw PlugException("HTTP ${r.code}")
        val t = r.body?.string().orEmpty().trim()
        if (t.startsWith("[")) JSONObject().put("list", org.json.JSONArray(t)) else JSONObject(t.ifEmpty { "{}" })
    }
}

/** Tapo (KLAP) : client existant. */
class TapoPlug(private val c: TapoKlapClient) : PlugClient {
    override suspend fun read(): PlugReading {
        val info = c.getDeviceInfo()
        val energy = try { c.getEnergyUsage() } catch (_: Exception) { null } // P100/P105 : pas de mesure
        return PlugReading(
            on = info.optBoolean("device_on"),
            powerW = energy?.optDouble("current_power")?.takeIf { !it.isNaN() }?.div(1000.0),
            todayWh = energy?.optDouble("today_energy")?.takeIf { !it.isNaN() },
        )
    }
    override suspend fun setOn(on: Boolean) = c.setOn(on)
    override fun resetSession() = c.resetSession()
}

/**
 * Shelly : Gen2/Gen3/Plus (API RPC, /rpc/Switch.*) ou Gen1 (/relay/0). La génération est détectée au premier appel.
 * L'authentification de la prise doit être désactivée (réglage d'usine).
 */
class ShellyPlug(private val ip: String, private val http: OkHttpClient) : PlugClient {
    @Volatile private var gen2: Boolean? = null
    private suspend fun isGen2(): Boolean = gen2 ?: try {
        val o = http.getJson("http://$ip/shelly")
        (o.optInt("gen", 1) >= 2).also { gen2 = it }
    } catch (e: Exception) { throw PlugException("Shelly injoignable (${e.message})") }

    override suspend fun read(): PlugReading = if (isGen2()) {
        val o = http.getJson("http://$ip/rpc/Switch.GetStatus?id=0")
        PlugReading(o.optBoolean("output"), o.optDouble("apower").takeIf { !it.isNaN() })
    } else {
        val o = http.getJson("http://$ip/status")
        PlugReading(
            o.optJSONArray("relays")?.optJSONObject(0)?.optBoolean("ison"),
            o.optJSONArray("meters")?.optJSONObject(0)?.optDouble("power")?.takeIf { !it.isNaN() },
        )
    }

    override suspend fun setOn(on: Boolean) {
        if (isGen2()) http.getJson("http://$ip/rpc/Switch.Set?id=0&on=$on")
        else http.getJson("http://$ip/relay/0?turn=${if (on) "on" else "off"}")
    }
}

/** Tasmota (Sonoff, Athom, Nous…) : commandes HTTP /cm. */
class TasmotaPlug(private val ip: String, private val http: OkHttpClient) : PlugClient {
    private suspend fun cmd(c: String) = http.getJson("http://$ip/cm?cmnd=${URLEncoder.encode(c, "UTF-8").replace("+", "%20")}")
    override suspend fun read(): PlugReading {
        val p = cmd("Power")
        val on = (p.optString("POWER").ifBlank { p.optString("POWER1") }).equals("ON", true)
        val e = try { cmd("Status 8").optJSONObject("StatusSNS")?.optJSONObject("ENERGY") } catch (_: Exception) { null }
        return PlugReading(on, e?.optDouble("Power")?.takeIf { !it.isNaN() }, e?.optDouble("Today")?.takeIf { !it.isNaN() }?.times(1000))
    }
    override suspend fun setOn(on: Boolean) { cmd(if (on) "Power On" else "Power Off") }
}

/** Home Assistant : n'importe quelle prise (switch.*) via l'API REST et un jeton longue durée. */
class HomeAssistantPlug(base: String, private val token: String, private val entity: String, private val http: OkHttpClient) : PlugClient {
    private val url = base.trim().trimEnd('/').let { if (it.startsWith("http")) it else "http://$it:8123" }
    private val auth = mapOf("Authorization" to "Bearer $token")
    override suspend fun read(): PlugReading {
        val o = http.getJson("$url/api/states/$entity", auth)
        val st = o.optString("state")
        if (st == "unavailable") throw PlugException("Prise indisponible dans Home Assistant")
        val a = o.optJSONObject("attributes")
        return PlugReading(st == "on", a?.optDouble("current_power_w")?.takeIf { !it.isNaN() })
    }
    override suspend fun setOn(on: Boolean) = withContext(Dispatchers.IO) {
        val domain = entity.substringBefore('.').ifBlank { "switch" }
        val req = Request.Builder().url("$url/api/services/$domain/${if (on) "turn_on" else "turn_off"}")
            .header("Authorization", "Bearer $token")
            .post(JSONObject().put("entity_id", entity).toString().toRequestBody("application/json".toMediaType())).build()
        http.newCall(req).execute().use { r -> if (!r.isSuccessful) throw PlugException("Home Assistant : HTTP ${r.code}") }
        Unit
    }
}

/**
 * TP-Link Kasa (HS100/HS103/HS110/KP115, firmware « historique ») : JSON chiffré XOR sur TCP 9999.
 * Les Kasa récentes (KLAP) se règlent comme une Tapo.
 */
class KasaPlug(private val ip: String) : PlugClient {
    private val mutex = Mutex()
    private suspend fun call(json: String): JSONObject = mutex.withLock {
        withContext(Dispatchers.IO) {
            Socket().use { s ->
                s.connect(InetSocketAddress(ip, 9999), 4000)
                s.soTimeout = 5000
                s.getOutputStream().write(encrypt(json))
                val inp = DataInputStream(s.getInputStream())
                val len = inp.readInt()
                if (len <= 0 || len > 1 shl 20) throw PlugException("Kasa : réponse invalide")
                val buf = ByteArray(len); inp.readFully(buf)
                JSONObject(decrypt(buf))
            }
        }
    }
    override suspend fun read(): PlugReading {
        val info = call("""{"system":{"get_sysinfo":{}}}""").optJSONObject("system")?.optJSONObject("get_sysinfo")
            ?: throw PlugException("Kasa : réponse inattendue")
        val emeter = try {
            call("""{"emeter":{"get_realtime":{}}}""").optJSONObject("emeter")?.optJSONObject("get_realtime")
        } catch (_: Exception) { null }
        val p = emeter?.let { e -> e.optDouble("power").takeIf { !it.isNaN() } ?: e.optDouble("power_mw").takeIf { !it.isNaN() }?.div(1000) }
        return PlugReading(info.optInt("relay_state") == 1, p)
    }
    override suspend fun setOn(on: Boolean) {
        val r = call("""{"system":{"set_relay_state":{"state":${if (on) 1 else 0}}}}""")
        if ((r.optJSONObject("system")?.optJSONObject("set_relay_state")?.optInt("err_code", 0) ?: 0) != 0) throw PlugException("Kasa : commande refusée")
    }

    companion object {
        fun encrypt(s: String): ByteArray {
            val b = s.toByteArray(Charsets.UTF_8)
            val out = ByteArray(4 + b.size)
            out[0] = (b.size ushr 24).toByte(); out[1] = (b.size ushr 16).toByte(); out[2] = (b.size ushr 8).toByte(); out[3] = b.size.toByte()
            var k = 171
            for (i in b.indices) { val c = (b[i].toInt() and 0xFF) xor k; k = c; out[4 + i] = c.toByte() }
            return out
        }
        fun decrypt(b: ByteArray): String {
            var k = 171
            val out = ByteArray(b.size)
            for (i in b.indices) { val c = b[i].toInt() and 0xFF; out[i] = (c xor k).toByte(); k = c }
            return String(out, Charsets.UTF_8)
        }
    }
}
