package fr.printmonitor

import android.content.Context
import fr.printmonitor.data.ConfigStore
import fr.printmonitor.data.PrintStatus
import fr.printmonitor.data.PrinterId
import org.json.JSONArray
import org.json.JSONObject

/** Passerelle vers l'application web (onglets Relief SVG / Modèle 3D) : état des imprimantes surveillées. */
object MonitorBridge {
    private fun model(id: PrinterId) = MonitorHub.config.value.model(id).id

    /** État courant de chaque imprimante de Surveiller (pour choisir une imprimante libre). */
    @JvmStatic
    fun status(): JSONArray {
        val cfg = MonitorHub.config.value
        val arr = JSONArray()
        PrinterId.entries.filter { cfg.printer(it).ip.isNotBlank() }.forEach { id ->
            val s = MonitorHub.printer(id).value
            arr.put(JSONObject().apply {
                put("key", id.key)
                put("name", cfg.displayName(id))
                put("model", model(id))
                put("ip", cfg.printer(id).ip.trim())
                put("status", s.status.name.lowercase())
                put("label", s.status.label)
                put("busy", s.status == PrintStatus.PRINTING || s.status == PrintStatus.PAUSED)
                s.progress?.let { put("progress", it) }
                s.fileName?.let { put("file", it) }
                s.remainingSec?.let { put("remainingSec", it) }
            })
        }
        return arr
    }

    /**
     * Ajoute l'imprimante à Surveiller si son adresse n'y est pas encore (premier emplacement libre du même modèle).
     * Renvoie le nom affiché, ou null s'il n'y a plus d'emplacement libre.
     */
    @JvmStatic
    fun ensurePrinter(ctx: Context, ip: String, modelKey: String, name: String, creds: JSONObject? = null): String? {
        val clean = fr.printmonitor.data.sanitizeHost(ip)
        if (clean.isEmpty()) return null
        val cfg = ConfigStore.load(ctx)
        fun withCreds(pc: fr.printmonitor.data.PrinterConfig): fr.printmonitor.data.PrinterConfig {
            val c = creds ?: return pc
            fun v(k: String, old: String) = c.optString(k).ifBlank { old }
            return pc.copy(serial = v("serial", pc.serial), accessCode = v("accessCode", pc.accessCode), user = v("user", pc.user),
                password = v("password", pc.password), apiKey = v("apiKey", pc.apiKey), umId = v("umId", pc.umId), umKey = v("umKey", pc.umKey))
        }
        MonitorHub.findByIp(clean)?.let { id ->
            // Déjà surveillée : identifiants complétés (code d'accès Bambu, appairage UltiMaker…)
            val upd = withCreds(cfg.printer(id))
            if (upd != cfg.printer(id)) { val n = cfg.with(id, upd); ConfigStore.save(ctx, n); MonitorHub.apply(n) }
            return MonitorHub.config.value.displayName(id)
        }
        // Premier emplacement libre ; ceux prévus pour ce modèle d'abord
        val freeSlots = PrinterId.entries.filter { cfg.printer(it).ip.isBlank() }
        val free = freeSlots.firstOrNull { cfg.model(it).id == modelKey } ?: freeSlots.firstOrNull() ?: return null
        val next = cfg.with(free, withCreds(cfg.printer(free).copy(ip = clean, name = name.trim(), model = modelKey)))
        ConfigStore.save(ctx, next)
        MonitorHub.apply(next)
        return next.displayName(free)
    }
}
