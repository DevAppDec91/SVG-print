package fr.printmonitor.printers

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.security.SecureRandom
import java.security.cert.X509Certificate
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager

/**
 * Bambu Lab en réseau local (mode LAN + mode développeur activés sur l'imprimante) :
 *  - MQTT 3.1.1 sur TLS, port 8883, utilisateur « bblp », mot de passe = code d'accès ;
 *  - FTPS implicite, port 990, pour envoyer le fichier.
 * Les imprimantes ont un certificat auto-signé : il n'est pas vérifié (réseau local uniquement).
 */
object BambuLan {
    /** Un seul contexte TLS : la connexion de données FTPS reprend ainsi la session de contrôle. */
    val ssl: SSLContext by lazy {
        SSLContext.getInstance("TLS").apply {
            init(null, arrayOf<TrustManager>(object : X509TrustManager {
                override fun checkClientTrusted(c: Array<X509Certificate>?, a: String?) {}
                override fun checkServerTrusted(c: Array<X509Certificate>?, a: String?) {}
                override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
            }), SecureRandom())
        }
    }
    val factory: SSLSocketFactory get() = ssl.socketFactory

    /** sessionPort : port annoncé à TLS ; le cache des sessions est rangé par (hôte, port), donc annoncer 990
     *  pour la connexion de données FTPS permet de reprendre la session de la connexion de contrôle. */
    fun tlsSocket(host: String, port: Int, timeoutMs: Int = 6000, sessionPort: Int = port): SSLSocket {
        val raw = Socket()
        raw.connect(InetSocketAddress(host, port), timeoutMs)
        val s = factory.createSocket(raw, host, sessionPort, true) as SSLSocket
        s.soTimeout = timeoutMs
        s.startHandshake()
        return s
    }

    // ---------------------------------------------------------------- MQTT
    private fun str(s: String): ByteArray { val b = s.toByteArray(); return byteArrayOf((b.size shr 8).toByte(), b.size.toByte()) + b }
    private fun packet(type: Int, body: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(type)
        var n = body.size
        do { var b = n % 128; n /= 128; if (n > 0) b = b or 0x80; out.write(b) } while (n > 0)
        out.write(body)
        return out.toByteArray()
    }

    class Mqtt(private val sock: SSLSocket, private val serial: String) {
        private val out: OutputStream = sock.outputStream
        private val inp: InputStream = sock.inputStream
        @Synchronized fun publish(o: JSONObject) { out.write(packet(0x30, str("device/$serial/request") + o.toString().toByteArray())); out.flush() }
        @Synchronized fun ping() { out.write(byteArrayOf(0xC0.toByte(), 0)); out.flush() }
        fun pushAll() = publish(JSONObject().put("pushing", JSONObject().put("sequence_id", "0").put("command", "pushall")))
        fun close() { try { synchronized(this) { out.write(byteArrayOf(0xE0.toByte(), 0)) }; sock.close() } catch (_: Exception) {} }

        /** Lit le paquet suivant ; renvoie le contenu JSON d'un PUBLISH, ou null pour un autre paquet. */
        fun next(): JSONObject? {
            val h = inp.read()
            if (h < 0) throw IOException("connexion fermée")
            var mul = 1; var len = 0
            while (true) { val b = inp.read(); if (b < 0) throw IOException("connexion fermée"); len += (b and 127) * mul; mul *= 128; if (b and 128 == 0) break }
            val body = ByteArray(len)
            DataInputStream(inp).readFully(body)
            if (h shr 4 != 3) return null
            val tl = ((body[0].toInt() and 0xFF) shl 8) or (body[1].toInt() and 0xFF)
            val qos = (h shr 1) and 3
            val start = 2 + tl + if (qos > 0) 2 else 0
            return try { JSONObject(String(body, start, body.size - start, Charsets.UTF_8)) } catch (_: Exception) { null }
        }
    }

    /** Connexion MQTT authentifiée et abonnée aux rapports de l'imprimante. */
    fun mqtt(host: String, serial: String, accessCode: String, timeoutMs: Int = 8000): Mqtt {
        val s = try { tlsSocket(host, 8883, timeoutMs) } catch (e: Exception) {
            throw IOException("Bambu Lab : connexion impossible au port 8883 (mode LAN activé ?)")
        }
        val vh = str("MQTT") + byteArrayOf(4, 0xC2.toByte(), 0, 60)
        val pl = str("svg2print_${(Math.random() * 1e8).toLong().toString(16)}") + str("bblp") + str(accessCode)
        s.outputStream.write(packet(0x10, vh + pl)); s.outputStream.flush()
        val inp = s.inputStream
        val h = inp.read(); inp.read(); inp.read(); val rc = inp.read()
        if (h shr 4 != 2) { s.close(); throw IOException("Bambu Lab : réponse MQTT inattendue") }
        if (rc != 0) { s.close(); throw IOException(if (rc == 4 || rc == 5) "Bambu Lab : code d’accès refusé." else "Bambu Lab : connexion refusée (code $rc)") }
        s.outputStream.write(packet(0x82, byteArrayOf(0, 1) + str("device/$serial/report") + byteArrayOf(0))); s.outputStream.flush()
        return Mqtt(s, serial)
    }

    /** État complet (pushall) pour le test de connexion de l'application. */
    fun status(host: String, serial: String, accessCode: String): JSONObject {
        val m = mqtt(host, serial, accessCode)
        try {
            m.pushAll()
            val end = System.currentTimeMillis() + 8000
            while (System.currentTimeMillis() < end) {
                val p = m.next()?.optJSONObject("print") ?: continue
                if (p.has("gcode_state") || p.has("nozzle_temper")) return JSONObject()
                    .put("state", p.optString("gcode_state", "IDLE").lowercase())
                    .put("nozzle", p.optDouble("nozzle_temper")).put("bed", p.optDouble("bed_temper"))
            }
            throw IOException("Bambu Lab : pas de rapport d’état. Vérifiez le n° de série.")
        } finally { m.close() }
    }

    // ---------------------------------------------------------------- FTPS implicite
    fun ftpsUpload(host: String, accessCode: String, name: String, file: java.io.File, onProgress: ((Double) -> Unit)? = null) {
        val ctrl = tlsSocket(host, 990, 15000)
        try {
            val r = ctrl.inputStream.bufferedReader(Charsets.ISO_8859_1)
            val w = ctrl.outputStream
            fun reply(): String { while (true) { val l = r.readLine() ?: throw IOException("FTPS : connexion fermée"); if (Regex("^\\d{3} ").containsMatchIn(l)) return l } }
            fun cmd(c: String, ok: Regex): String {
                w.write("$c\r\n".toByteArray(Charsets.ISO_8859_1)); w.flush()
                val l = reply()
                if (!ok.containsMatchIn(l)) throw IOException(if (c.startsWith("PASS")) "Bambu Lab : code d’accès refusé" else "Bambu Lab : FTP « ${c.substringBefore(' ')} » refusé ($l)")
                return l
            }
            reply()
            cmd("USER bblp", Regex("^(331|230)"))
            cmd("PASS $accessCode", Regex("^230"))
            cmd("TYPE I", Regex("^200"))
            cmd("PBSZ 0", Regex("^200"))
            cmd("PROT P", Regex("^200"))
            val pasv = cmd("PASV", Regex("^227"))
            val m = Regex("\\((\\d+),(\\d+),(\\d+),(\\d+),(\\d+),(\\d+)\\)").find(pasv) ?: throw IOException("FTPS : réponse PASV illisible")
            val port = m.groupValues[5].toInt() * 256 + m.groupValues[6].toInt()
            w.write("STOR $name\r\n".toByteArray(Charsets.ISO_8859_1)); w.flush()
            // Même contexte TLS, même hôte : la session de contrôle est reprise (exigé par le serveur FTP des Bambu)
            val data = tlsSocket(host, port, 15000, sessionPort = 990)
            val st = reply()
            if (!st.startsWith("1")) { data.close(); throw IOException("Bambu Lab : envoi refusé ($st)") }
            data.outputStream.use { o ->
                file.inputStream().use { i ->
                    val buf = ByteArray(64 * 1024); var sent = 0L; var n: Int
                    while (i.read(buf).also { n = it } > 0) { o.write(buf, 0, n); sent += n; onProgress?.invoke(sent.toDouble() / file.length()) }
                }
            }
            data.close()
            ctrl.soTimeout = 60000
            val done = reply()
            if (!done.startsWith("226")) throw IOException("Bambu Lab : envoi incomplet ($done)")
            try { w.write("QUIT\r\n".toByteArray()); w.flush() } catch (_: Exception) {}
        } finally { try { ctrl.close() } catch (_: Exception) {} }
    }

    /** Lance un fichier G-code déjà présent sur la carte SD. */
    fun startPrint(host: String, serial: String, accessCode: String, name: String) {
        val m = mqtt(host, serial, accessCode)
        try {
            m.publish(JSONObject().put("print", JSONObject().put("sequence_id", "0").put("command", "gcode_file").put("param", "/sdcard/$name")))
            Thread.sleep(800)
        } finally { m.close() }
    }
}
