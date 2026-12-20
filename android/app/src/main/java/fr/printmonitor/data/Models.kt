package fr.printmonitor.data

import android.content.Context

/** Protocole de surveillance (et de lancement) de l'imprimante. */
enum class PrinterKind { SDCP, CREALITY, MOONRAKER, PRUSALINK, ULTIMAKER, BAMBU }

/** Modèle d'imprimante (même catalogue que l'application web, src/core/catalog.js). */
data class Model(val id: String, val brand: String, val name: String, val kind: PrinterKind, val camera: String) {
    val label get() = "$brand $name"
}

object Catalog {
    val models = listOf(
        Model("cc", "Elegoo", "Centauri Carbon", PrinterKind.SDCP, "sdcp"),
        Model("k1", "Creality", "K1 / K1C", PrinterKind.CREALITY, "creality"),
        Model("n4", "Elegoo", "Neptune 4", PrinterKind.MOONRAKER, "moonraker"),
        Model("n4pro", "Elegoo", "Neptune 4 Pro", PrinterKind.MOONRAKER, "moonraker"),
        Model("n4plus", "Elegoo", "Neptune 4 Plus", PrinterKind.MOONRAKER, "moonraker"),
        Model("n4max", "Elegoo", "Neptune 4 Max", PrinterKind.MOONRAKER, "moonraker"),
        Model("giga", "Elegoo", "OrangeStorm Giga", PrinterKind.MOONRAKER, "moonraker"),
        Model("k1max", "Creality", "K1 Max", PrinterKind.CREALITY, "creality"),
        Model("k1se", "Creality", "K1 SE", PrinterKind.CREALITY, "creality"),
        Model("k2plus", "Creality", "K2 Plus", PrinterKind.CREALITY, "creality"),
        Model("hi", "Creality", "Hi", PrinterKind.CREALITY, "creality"),
        Model("e3v3", "Creality", "Ender-3 V3", PrinterKind.CREALITY, ""),
        Model("e3v3ke", "Creality", "Ender-3 V3 KE", PrinterKind.CREALITY, ""),
        Model("e3v3plus", "Creality", "Ender-3 V3 Plus", PrinterKind.CREALITY, ""),
        Model("cr10se", "Creality", "CR-10 SE", PrinterKind.CREALITY, ""),
        Model("x1c", "Bambu Lab", "X1 Carbon", PrinterKind.BAMBU, "bambu-rtsps"),
        Model("x1e", "Bambu Lab", "X1E", PrinterKind.BAMBU, "bambu-rtsps"),
        Model("p1s", "Bambu Lab", "P1S", PrinterKind.BAMBU, "bambu-jpeg"),
        Model("p1p", "Bambu Lab", "P1P", PrinterKind.BAMBU, "bambu-jpeg"),
        Model("a1", "Bambu Lab", "A1", PrinterKind.BAMBU, "bambu-jpeg"),
        Model("a1mini", "Bambu Lab", "A1 mini", PrinterKind.BAMBU, "bambu-jpeg"),
        Model("h2d", "Bambu Lab", "H2D (buse droite)", PrinterKind.BAMBU, "bambu-rtsps"),
        Model("mk4s", "Prusa", "MK4S", PrinterKind.PRUSALINK, ""),
        Model("mk4", "Prusa", "MK4", PrinterKind.PRUSALINK, ""),
        Model("mk39", "Prusa", "MK3.9 / MK3.9S", PrinterKind.PRUSALINK, ""),
        Model("coreone", "Prusa", "Core One", PrinterKind.PRUSALINK, ""),
        Model("xl", "Prusa", "XL (1 tête)", PrinterKind.PRUSALINK, ""),
        Model("mini", "Prusa", "MINI / MINI+", PrinterKind.PRUSALINK, ""),
        Model("ums7", "UltiMaker", "S7", PrinterKind.ULTIMAKER, "ultimaker"),
        Model("ums5", "UltiMaker", "S5", PrinterKind.ULTIMAKER, "ultimaker"),
        Model("ums3", "UltiMaker", "S3", PrinterKind.ULTIMAKER, "ultimaker"),
        Model("um3", "UltiMaker", "Ultimaker 3 / 3 Extended", PrinterKind.ULTIMAKER, "ultimaker"),
        Model("um2c", "UltiMaker", "Ultimaker 2+ Connect", PrinterKind.ULTIMAKER, ""),
    )
    fun of(id: String): Model = models.firstOrNull { it.id == id } ?: models.first()
    val brands get() = models.map { it.brand }.distinct()
}

/** Six emplacements d'imprimante ; chacun reçoit son modèle dans les réglages (les clés des trois premiers sont celles des anciennes versions). */
enum class PrinterId(val defaultName: String, val key: String, val defaultModel: String) {
    ELEGOO("Imprimante 1", "elegoo", "cc"),
    ELEGOO2("Imprimante 2", "elegoo2", "cc"),
    K1("Imprimante 3", "k1", "k1"),
    P4("Imprimante 4", "p4", "cc"),
    P5("Imprimante 5", "p5", "cc"),
    P6("Imprimante 6", "p6", "cc"),
}

/** Type de prise connectée. */
enum class PlugType(val label: String) {
    TAPO("TP-Link Tapo (P100, P110, P115…)"),
    KASA("TP-Link Kasa (HS100, HS110, KP115…)"),
    SHELLY("Shelly (Plug S, Plus Plug…)"),
    TASMOTA("Tasmota / Sonoff"),
    HOME_ASSISTANT("Home Assistant (toute prise)"),
}

enum class PrintStatus(val label: String) {
    OFFLINE("Hors ligne"),
    IDLE("Inactive"),
    PRINTING("Impression"),
    PAUSED("En pause"),
    FINISHED("Terminée"),
    STOPPED("Arrêtée"),
    ERROR("Erreur"),
}

data class PrinterState(
    val name: String,
    val status: PrintStatus = PrintStatus.OFFLINE,
    val nozzle: Double? = null,
    val nozzleTarget: Double? = null,
    val bed: Double? = null,
    val bedTarget: Double? = null,
    val chamber: Double? = null,
    val progress: Int? = null,
    val fileName: String? = null,
    val layer: Int? = null,
    val totalLayers: Int? = null,
    val elapsedSec: Long? = null,
    val remainingSec: Long? = null,
    val cameraUrl: String? = null,
    /** Page caméra de secours (WebRTC Creality, port 8000) si le MJPEG ne répond pas */
    val cameraFallbackUrl: String? = null,
    val message: String? = null,
    /** null = état inconnu */
    val lightOn: Boolean? = null,
    /** true = fin de filament détectée ; null = capteur non exposé par l'imprimante */
    val filamentRunout: Boolean? = null,
    /** Impression en pause avec un CANVAS : bobine en cause et bobines compatibles chargées */
    val canvasHint: String? = null,
)

data class PlugState(
    val configured: Boolean = false,
    val reachable: Boolean = false,
    val on: Boolean? = null,
    val powerW: Double? = null,
    val todayWh: Double? = null,
    val error: String? = null,
)

data class PrinterConfig(
    /** Nom affiché (vide = nom par défaut) */
    val name: String = "",
    val ip: String = "",
    /** Modèle du catalogue (cc, k1, p1s, mk4s, ums5…) */
    val model: String = "",
    /** Vide = URL caméra par défaut du modèle */
    val cameraUrl: String = "",
    val plugIp: String = "",
    val plugType: PlugType = PlugType.TAPO,
    /** Home Assistant : entité de la prise (ex. switch.prise_imprimante) */
    val plugEntity: String = "",
    val autoOff: Boolean = false,
    // Identifiants selon le protocole
    /** Bambu Lab : n° de série et code d'accès (mode LAN + développeur) */
    val serial: String = "",
    val accessCode: String = "",
    /** PrusaLink : utilisateur (maker), mot de passe ou clé API */
    val user: String = "",
    val password: String = "",
    val apiKey: String = "",
    /** UltiMaker : identifiant et clé obtenus par l'appairage */
    val umId: String = "",
    val umKey: String = "",
) {
    fun model(id: PrinterId) = Catalog.of(model.ifBlank { id.defaultModel })
}

data class AppConfig(
    val printers: Map<PrinterId, PrinterConfig> = emptyMap(),
    val tapoEmail: String = "",
    val tapoPassword: String = "",
    /** Home Assistant : adresse (http://192.168.1.10:8123) et jeton longue durée */
    val haUrl: String = "",
    val haToken: String = "",
    val backgroundMonitoring: Boolean = true,
) {
    fun printer(id: PrinterId) = printers[id] ?: PrinterConfig()
    fun model(id: PrinterId) = printer(id).model(id)
    fun displayName(id: PrinterId): String = printer(id).name.ifBlank {
        if (printer(id).ip.isBlank()) return@ifBlank id.defaultName
        val same = PrinterId.entries.filter { printer(it).ip.isNotBlank() && model(it).id == model(id).id }
        if (same.size > 1) "${model(id).name} ${same.indexOf(id) + 1}" else model(id).name
    }
    /** La prise de cette imprimante est-elle utilisable (adresse + identifiants éventuels) ? */
    fun plugReady(id: PrinterId): Boolean {
        val pc = printer(id)
        return when (pc.plugType) {
            PlugType.TAPO -> pc.plugIp.isNotBlank() && tapoEmail.isNotBlank() && tapoPassword.isNotBlank()
            PlugType.HOME_ASSISTANT -> pc.plugEntity.isNotBlank() && haUrl.isNotBlank() && haToken.isNotBlank()
            else -> pc.plugIp.isNotBlank()
        }
    }
    fun plugConfigured(id: PrinterId) = printer(id).let { it.plugIp.isNotBlank() || it.plugEntity.isNotBlank() }
    fun with(id: PrinterId, pc: PrinterConfig) = copy(printers = printers + (id to pc))
    val isEmpty get() = PrinterId.entries.all { printer(it).ip.isBlank() }
}

/**
 * Nettoie une adresse saisie : garde seulement ce qui peut former une IP ou un nom d'hôte
 * (lettres, chiffres, point, tiret). Retire « http:// », le port, le chemin, les espaces et
 * caractères invisibles. Une adresse invalide ne peut plus faire planter les connexions.
 */
fun sanitizeHost(raw: String): String {
    var s = raw.replace(Regex("[\\s\\p{Z}\\p{Cf}]"), "")
    s = s.substringAfter("://")          // http://, ws://…
    s = s.substringBefore('/').substringBefore('?').substringBefore('#')
    s = s.substringAfterLast('@')        // identifiants éventuels
    s = s.substringBefore(':')           // port
    return s.filter { it.isLetterOrDigit() && it.code < 128 || it == '.' || it == '-' }.trim('.', '-')
}

/**
 * Chiffrement des mots de passe avant enregistrement (AES-GCM, clé gardée dans l'Android Keystore,
 * jamais exportée ni sauvegardée). Une sauvegarde Google ou adb ne contient donc que du texte chiffré.
 * Restauré sur un autre téléphone, le mot de passe est illisible : il faut le ressaisir.
 */
object SecretBox {
    private const val ALIAS = "printmonitor.secrets"
    private const val PREFIX = "enc1:"

    private fun key(): javax.crypto.SecretKey {
        val ks = java.security.KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? javax.crypto.SecretKey)?.let { return it }
        val gen = javax.crypto.KeyGenerator.getInstance(android.security.keystore.KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            android.security.keystore.KeyGenParameterSpec.Builder(
                ALIAS,
                android.security.keystore.KeyProperties.PURPOSE_ENCRYPT or android.security.keystore.KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return gen.generateKey()
    }

    fun isEncrypted(v: String) = v.startsWith(PREFIX)

    fun encrypt(plain: String): String {
        if (plain.isEmpty()) return ""
        return try {
            val c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
            c.init(javax.crypto.Cipher.ENCRYPT_MODE, key())
            val out = c.iv + c.doFinal(plain.toByteArray(Charsets.UTF_8))
            PREFIX + android.util.Base64.encodeToString(out, android.util.Base64.NO_WRAP)
        } catch (_: Exception) { "" } // Keystore indisponible : on n'enregistre pas le mot de passe en clair
    }

    /** Texte chiffré → clair. Valeur ancienne (en clair) renvoyée telle quelle ; illisible → "". */
    fun decrypt(stored: String): String {
        if (!isEncrypted(stored)) return stored
        return try {
            val all = android.util.Base64.decode(stored.removePrefix(PREFIX), android.util.Base64.NO_WRAP)
            val c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
            c.init(javax.crypto.Cipher.DECRYPT_MODE, key(), javax.crypto.spec.GCMParameterSpec(128, all, 0, 12))
            String(c.doFinal(all, 12, all.size - 12), Charsets.UTF_8)
        } catch (_: Exception) { "" }
    }
}

object ConfigStore {
    private const val PREFS = "printmonitor"

    fun load(ctx: Context): AppConfig {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        fun str(k: String, legacy: String? = null) =
            p.getString(k, null) ?: legacy?.let { p.getString(it, null) } ?: ""
        val rawPassword = str("tapoPassword")
        val printers = PrinterId.entries.associateWith { id ->
            val k = id.key
            val legacySuffix = k.replaceFirstChar { it.uppercase() } // ex. plugElegooIp, autoOffK1 (v1.0)
            PrinterConfig(
                name = str("${k}Name"),
                // Nettoyées aussi au chargement : répare une adresse invalide enregistrée par une ancienne version
                ip = sanitizeHost(str("${k}Ip")),
                model = str("${k}Model").ifBlank { id.defaultModel },
                cameraUrl = str("${k}CameraUrl"),
                plugIp = sanitizeHost(str("${k}PlugIp", "plug${legacySuffix}Ip")),
                plugType = runCatching { PlugType.valueOf(str("${k}PlugType")) }.getOrDefault(PlugType.TAPO),
                plugEntity = str("${k}PlugEntity"),
                autoOff = p.getBoolean("${k}AutoOff", p.getBoolean("autoOff$legacySuffix", false)),
                serial = str("${k}Serial"),
                accessCode = SecretBox.decrypt(str("${k}AccessCode")),
                user = str("${k}User"),
                password = SecretBox.decrypt(str("${k}Password")),
                apiKey = SecretBox.decrypt(str("${k}ApiKey")),
                umId = str("${k}UmId"),
                umKey = SecretBox.decrypt(str("${k}UmKey")),
            )
        }
        val cfg = AppConfig(
            printers = printers,
            tapoEmail = str("tapoEmail"),
            tapoPassword = SecretBox.decrypt(rawPassword),
            haUrl = str("haUrl"),
            haToken = SecretBox.decrypt(str("haToken")),
            backgroundMonitoring = p.getBoolean("backgroundMonitoring", true),
        )
        // Ancienne version : mot de passe en clair → réenregistré chiffré
        if (rawPassword.isNotEmpty() && !SecretBox.isEncrypted(rawPassword)) save(ctx, cfg)
        return cfg
    }

    fun save(ctx: Context, c: AppConfig) {
        val e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        PrinterId.entries.forEach { id ->
            val pc = c.printer(id)
            val k = id.key
            e.putString("${k}Name", pc.name.trim())
                .putString("${k}Ip", sanitizeHost(pc.ip))
                .putString("${k}Model", pc.model.ifBlank { id.defaultModel })
                .putString("${k}CameraUrl", pc.cameraUrl.trim())
                .putString("${k}PlugIp", sanitizeHost(pc.plugIp))
                .putString("${k}PlugType", pc.plugType.name)
                .putString("${k}PlugEntity", pc.plugEntity.trim())
                .putBoolean("${k}AutoOff", pc.autoOff)
                .putString("${k}Serial", pc.serial.trim())
                .putString("${k}AccessCode", SecretBox.encrypt(pc.accessCode.trim()))
                .putString("${k}User", pc.user.trim())
                .putString("${k}Password", SecretBox.encrypt(pc.password))
                .putString("${k}ApiKey", SecretBox.encrypt(pc.apiKey.trim()))
                .putString("${k}UmId", pc.umId.trim())
                .putString("${k}UmKey", SecretBox.encrypt(pc.umKey))
        }
        e.putString("tapoEmail", c.tapoEmail.trim())
            .putString("tapoPassword", SecretBox.encrypt(c.tapoPassword))
            .putString("haUrl", c.haUrl.trim().trimEnd('/'))
            .putString("haToken", SecretBox.encrypt(c.haToken.trim()))
            .putBoolean("backgroundMonitoring", c.backgroundMonitoring)
            .apply()
    }
}
