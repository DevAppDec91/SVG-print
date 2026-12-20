package fr.printmonitor.camera

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject

/** Type de caméra. */
enum class CamType(val label: String) {
    TAPO("Tapo (C210, C200…)"),
    RTSP("Caméra RTSP / ONVIF (toutes marques)"),
    MJPEG("Flux MJPEG ou image (URL)"),
    BAMBU("Caméra d'une Bambu Lab"),
}

/**
 * Caméra vue en local.
 *  - Tapo : flux RTSP et orientation ONVIF (port 2020) ; compte = « compte de la caméra » créé dans l'appli Tapo.
 *  - RTSP/ONVIF : adresse rtsp:// complète ; orientation si un port ONVIF est indiqué (80, 8000, 8899…).
 *  - MJPEG : adresse http:// du flux (ou d'une image rafraîchie).
 *  - Bambu Lab : P1/A1 en JPEG (port 6000), X1/H2D en RTSPS (port 322) ; mot de passe = code d'accès.
 */
data class TapoCam(
    val type: CamType = CamType.TAPO,
    /** RTSP / MJPEG : adresse du flux */
    val url: String = "",
    /** RTSP/ONVIF : port ONVIF (0 = pas d'orientation) */
    val onvifPort: Int = 0,
    /** Bambu Lab : true = X1/H2D (RTSPS), false = P1/A1 (JPEG port 6000) */
    val bambuRtsps: Boolean = false,
    val name: String = "",
    val ip: String = "",
    val user: String = "",
    val password: String = "",
    /** true : flux 1 (haute définition) ; false : flux 2 (plus léger, conseillé hors de la maison) */
    val hd: Boolean = false,
    /** Positions mémorisées côté application (numéro de preset ONVIF → nom) */
    val presets: List<Preset> = emptyList(),
) {
    val configured get() = when (type) {
        CamType.TAPO -> ip.isNotBlank() && user.isNotBlank()
        CamType.RTSP, CamType.MJPEG -> url.isNotBlank()
        CamType.BAMBU -> ip.isNotBlank() && password.isNotBlank()
    }
    /** Orientation motorisée possible (ONVIF) */
    val hasPtz get() = type == CamType.TAPO || (type == CamType.RTSP && onvifPort > 0 && user.isNotBlank())
    /** Adresse de la caméra (Tapo, Bambu) ou hôte de l'URL RTSP */
    val host get() = if (type == CamType.RTSP) url.substringAfter("://").substringAfterLast('@').substringBefore('/').substringBefore(':') else ip.trim()
    fun displayName(i: Int) = name.ifBlank { "Caméra ${i + 1}" }
    private fun enc(s: String) = java.net.URLEncoder.encode(s, "UTF-8").replace("+", "%20")
    fun rtspUrl(): String = when (type) {
        CamType.RTSP -> if (user.isNotBlank() && !url.substringAfter("://").substringBefore('/').contains('@'))
            url.trim().replaceFirst("://", "://${enc(user)}:${enc(password)}@") else url.trim()
        // X1/H2D : RTSP chiffré (TLS) ; le lecteur ouvre la connexion TLS lui-même
        CamType.BAMBU -> "rtsp://bblp:${enc(password)}@${ip.trim()}:322/streaming/live/1"
        else -> "rtsp://${enc(user)}:${enc(password)}@${ip.trim()}:554/${if (hd) "stream1" else "stream2"}"
    }
    /** Flux MJPEG à afficher (MJPEG et Bambu P1/A1) */
    fun mjpegUrl(): String = if (type == CamType.BAMBU) "bambu://bblp:${enc(password)}@${ip.trim()}" else url.trim()
    val usesRtsp get() = type == CamType.TAPO || type == CamType.RTSP || (type == CamType.BAMBU && bambuRtsps)
}

data class Preset(val token: String, val name: String)

/** Quatre emplacements de caméra, enregistrés dans les préférences. */
object CameraStore {
    const val SLOTS = 4
    private const val PREFS = "printmonitor.cameras"
    private val _cams = MutableStateFlow(List(SLOTS) { TapoCam() })
    val cams: StateFlow<List<TapoCam>> = _cams

    fun load(ctx: Context): List<TapoCam> {
        val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("cams", null)
        val list = try {
            val a = JSONArray(raw ?: "[]")
            List(SLOTS) { i ->
                val o = a.optJSONObject(i) ?: JSONObject()
                val pa = o.optJSONArray("presets") ?: JSONArray()
                TapoCam(
                    type = runCatching { CamType.valueOf(o.optString("type", "TAPO")) }.getOrDefault(CamType.TAPO),
                    url = o.optString("url"), onvifPort = o.optInt("onvifPort", 0), bambuRtsps = o.optBoolean("bambuRtsps", false),
                    name = o.optString("name"), ip = o.optString("ip"), user = o.optString("user"),
                    password = fr.printmonitor.data.SecretBox.decrypt(o.optString("password")), hd = o.optBoolean("hd", false),
                    presets = List(pa.length()) { k -> pa.getJSONObject(k).let { Preset(it.optString("token"), it.optString("name")) } },
                )
            }
        } catch (_: Exception) { List(SLOTS) { TapoCam() } }
        _cams.value = list
        // Ancienne version : mots de passe en clair → réenregistrés chiffrés
        if (raw != null && Regex("\"password\":\"(?!enc1:)[^\"]+\"").containsMatchIn(raw)) save(ctx, list)
        return list
    }

    fun save(ctx: Context, list: List<TapoCam>) {
        val a = JSONArray()
        list.take(SLOTS).forEach { c ->
            a.put(JSONObject().apply {
                put("type", c.type.name); put("url", c.url.trim()); put("onvifPort", c.onvifPort); put("bambuRtsps", c.bambuRtsps)
                put("name", c.name.trim()); put("ip", fr.printmonitor.data.sanitizeHost(c.ip)); put("user", c.user.trim())
                put("password", fr.printmonitor.data.SecretBox.encrypt(c.password)); put("hd", c.hd)
                put("presets", JSONArray().apply { c.presets.forEach { p -> put(JSONObject().put("token", p.token).put("name", p.name)) } })
            })
        }
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("cams", a.toString()).apply()
        _cams.value = list
    }

    fun update(ctx: Context, i: Int, f: (TapoCam) -> TapoCam) {
        val l = _cams.value.toMutableList()
        l[i] = f(l[i])
        save(ctx, l)
    }
}
