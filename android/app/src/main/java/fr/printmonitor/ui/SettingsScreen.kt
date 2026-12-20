package fr.printmonitor.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import fr.printmonitor.MonitorHub
import fr.printmonitor.MonitorService
import fr.printmonitor.data.ConfigStore
import fr.printmonitor.data.PrinterConfig
import fr.printmonitor.data.PrinterId
import fr.printmonitor.data.Catalog
import fr.printmonitor.data.PlugType
import fr.printmonitor.data.PrinterKind

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(onDone: () -> Unit) {
    val ctx = LocalContext.current
    var c by remember { mutableStateOf(MonitorHub.config.value) }

    Scaffold(topBar = {
        TopAppBar(
            title = { Text("Réglages") },
            actions = { TextButton(onClick = onDone) { Text("Fermer") } },
        )
    }) { pad ->
        Column(
            Modifier.fillMaxSize().padding(pad).padding(16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                "Jusqu'à 6 imprimantes, toutes marques prises en charge. Laisser l'adresse IP vide pour masquer un emplacement.",
                style = MaterialTheme.typography.bodySmall,
            )
            // Emplacements renseignés + un seul vide pour ajouter une imprimante (la liste reste courte)
            val firstBlank = PrinterId.entries.firstOrNull { c.printer(it).ip.isBlank() }
            PrinterId.entries.filter { c.printer(it).ip.isNotBlank() || it == firstBlank }.forEach { id ->
                val pc = c.printer(id)
                fun set(n: PrinterConfig) { c = c.with(id, n) }
                val m = pc.model(id)
                val camDefault = when (m.kind) {
                    PrinterKind.SDCP -> "http://IP:3031/video"
                    PrinterKind.CREALITY -> "8080, sinon page http://IP:8000/"
                    PrinterKind.MOONRAKER, PrinterKind.ULTIMAKER -> "http://IP:8080/?action=stream"
                    PrinterKind.BAMBU -> if (m.camera == "bambu-jpeg") "caméra intégrée (port 6000)" else "aucune ; voir l'écran Caméras"
                    PrinterKind.PRUSALINK -> "aucune"
                }

                Section("${id.defaultName} — ${c.displayName(id)}")
                Choice("Modèle", m.label, Catalog.models.map { it.id to "${it.brand} ${it.name}" }) { set(pc.copy(model = it)) }
                OutlinedTextField(
                    pc.name, { set(pc.copy(name = it)) },
                    label = { Text("Nom affiché") }, placeholder = { Text(m.name) },
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                Ip("Adresse IP de l'imprimante", pc.ip) { set(pc.copy(ip = it)) }
                when (m.kind) {
                    PrinterKind.BAMBU -> {
                        Hint("Activez le mode LAN et le mode développeur sur l'imprimante (Réglages › Réseau). Le code d'accès et le n° de série y sont affichés.")
                        Field("N° de série", pc.serial) { set(pc.copy(serial = it.trim())) }
                        Field("Code d'accès", pc.accessCode, secret = true) { set(pc.copy(accessCode = it.trim())) }
                    }
                    PrinterKind.PRUSALINK -> {
                        Hint("PrusaLink : identifiants affichés sur l'imprimante (Réglages › Réseau › PrusaLink), ou une clé API.")
                        Field("Utilisateur", pc.user, placeholder = "maker") { set(pc.copy(user = it.trim())) }
                        Field("Mot de passe", pc.password, secret = true) { set(pc.copy(password = it)) }
                        Field("Clé API (facultatif)", pc.apiKey, secret = true) { set(pc.copy(apiKey = it.trim())) }
                    }
                    PrinterKind.ULTIMAKER -> Hint(if (pc.umId.isBlank()) "Surveillance sans appairage ; pour la pause, l'arrêt et la lumière, appairez l'imprimante depuis l'application (envoi d'une impression)." else "Imprimante appairée.")
                    else -> Unit
                }
                OutlinedTextField(
                    pc.cameraUrl, { set(pc.copy(cameraUrl = it)) },
                    label = { Text("URL caméra (vide = $camDefault)") },
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                )
                Choice("Prise connectée", pc.plugType.label, PlugType.entries.map { it.name to it.label }) { set(pc.copy(plugType = PlugType.valueOf(it))) }
                if (pc.plugType == PlugType.HOME_ASSISTANT) {
                    Field("Entité de la prise (ex. switch.prise_imprimante)", pc.plugEntity) { set(pc.copy(plugEntity = it.trim())) }
                } else {
                    Ip("Adresse IP de la prise", pc.plugIp) { set(pc.copy(plugIp = it)) }
                }
                Toggle("Couper la prise après chaque impression (buse < 80 °C). La surveillance continue alors en arrière-plan jusqu'à la coupure.", pc.autoOff) { set(pc.copy(autoOff = it)) }
            }

            Section("Compte Tapo (prises Tapo)")
            Text(
                "Identifiants de l'appli Tapo. Activez aussi « Compatibilité tierce » dans l'appli Tapo (Moi › Services tiers).",
                style = MaterialTheme.typography.bodySmall,
            )
            OutlinedTextField(
                c.tapoEmail, { c = c.copy(tapoEmail = it) }, label = { Text("E-mail") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            )
            OutlinedTextField(
                c.tapoPassword, { c = c.copy(tapoPassword = it) }, label = { Text("Mot de passe") },
                singleLine = true, modifier = Modifier.fillMaxWidth(),
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            )

            Section("Home Assistant (prises Home Assistant)")
            Hint("Adresse de Home Assistant et jeton d'accès longue durée (Profil › Sécurité › Jetons d'accès longue durée).")
            Field("Adresse (ex. http://192.168.1.10:8123)", c.haUrl) { c = c.copy(haUrl = it.trim()) }
            Field("Jeton d'accès", c.haToken, secret = true) { c = c.copy(haToken = it.trim()) }

            Section("Notifications")
            Toggle("Pendant une impression, continuer la surveillance en arrière-plan (alertes). Arrêt automatique à la fin. Toujours actif quand une extinction de prise est prévue.", c.backgroundMonitoring) {
                c = c.copy(backgroundMonitoring = it)
            }

            Button(
                onClick = {
                    ConfigStore.save(ctx, c)
                    MonitorHub.apply(ConfigStore.load(ctx))
                    onDone()
                },
                modifier = Modifier.fillMaxWidth(),
            ) { Text("Enregistrer") }
        }
    }
}

@Composable private fun Hint(t: String) = Text(t, style = MaterialTheme.typography.bodySmall)

@Composable private fun Field(label: String, value: String, placeholder: String? = null, secret: Boolean = false, onChange: (String) -> Unit) =
    OutlinedTextField(
        value, onChange, label = { Text(label) }, placeholder = placeholder?.let { { Text(it) } },
        singleLine = true, modifier = Modifier.fillMaxWidth(),
        visualTransformation = if (secret) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
    )

/** Liste de choix simple (bouton + menu déroulant). */
@Composable private fun Choice(label: String, current: String, options: List<Pair<String, String>>, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth()) {
        Text(label, style = MaterialTheme.typography.labelMedium)
        androidx.compose.foundation.layout.Box {
            androidx.compose.material3.OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) { Text(current) }
            androidx.compose.material3.DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                options.forEach { (k, v) ->
                    androidx.compose.material3.DropdownMenuItem(text = { Text(v) }, onClick = { open = false; onPick(k) })
                }
            }
        }
    }
}

@Composable private fun Section(title: String) =
    Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 8.dp))

/** Adresse seule (IP ou nom d'hôte) : ni « http:// », ni port, ni espace — sinon la connexion échouait. */
@Composable private fun Ip(label: String, value: String, onChange: (String) -> Unit) =
    OutlinedTextField(
        value, { v -> onChange(v.filter { it.isLetterOrDigit() && it.code < 128 || it == '.' || it == '-' }) },
        label = { Text(label) }, placeholder = { Text("192.168.1.50") },
        supportingText = { Text("Adresse seule, sans http:// ni numéro de port") },
        singleLine = true, modifier = Modifier.fillMaxWidth(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
    )

@Composable private fun Toggle(label: String, value: Boolean, onChange: (Boolean) -> Unit) =
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Text(label, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        Switch(checked = value, onCheckedChange = onChange)
    }
