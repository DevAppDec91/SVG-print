// Aide de SVG2Print : source unique pour l'onglet Aide (style .chm) et le guide PDF.
// Chaque sujet : { id, title, parent, keywords: [...], html }.
// Les images sont dans src/help/img (copiées dans www/help/img).

const fig = (name, caption) => `<figure class="hfig"><img src="help/img/${name}.jpg" alt="${caption}" loading="lazy"><figcaption>${caption}</figcaption></figure>`;
const figN = (name, caption) => `<figure class="hfig narrow"><img src="help/img/${name}.jpg" alt="${caption}" loading="lazy"><figcaption>${caption}</figcaption></figure>`;
const tip = (t) => `<div class="hnote tip"><b>Conseil</b>${t}</div>`;
const warn = (t) => `<div class="hnote warn"><b>Attention</b>${t}</div>`;
const see = (...ids) => `<p class="hsee">Voir aussi : ${ids.map((i) => `<a href="#${i}" data-topic="${i}">${'@@' + i + '@@'}</a>`).join(' · ')}</p>`;

export const TOPICS = [
  // ===================================================================== 1
  {
    id: 'intro', title: 'Présentation', parent: null,
    keywords: ['présentation', 'SVG2Print', 'onglets', 'fonctions'],
    html: `
<p><b>SVG2Print</b> réunit dans une seule application, pour Android et Windows, tout le chemin d'une idée jusqu'à la pièce imprimée en 3D :</p>
<ol>
<li>transformer une photo, un scan ou un croquis en dessin vectoriel <b>SVG</b> ;</li>
<li>imprimer ce SVG en <b>relief</b> (motif en saillie) ou en <b>creux</b> sur une plaque ;</li>
<li>trancher et imprimer des <b>modèles 3D</b> (STL, 3MF, OBJ), en une ou plusieurs couleurs ;</li>
<li><b>surveiller</b> les imprimantes depuis le téléphone (Android).</li>
</ol>
<p>Tout le calcul se fait <b>sur l'appareil</b> : aucune image ni aucun modèle n'est envoyé sur Internet, et l'application fonctionne sans connexion (hors envoi à l'imprimante, qui passe par le réseau local).</p>
<div class="hflow">
  <span>Photo / croquis</span><i>→</i><span>Vectoriser</span><i>→</i><span>Relief SVG</span><i>→</i><span>Imprimante</span>
</div>
<div class="hflow">
  <span>Fichier STL / 3MF / OBJ</span><i>→</i><span>Modèle 3D</span><i>→</i><span>Imprimante</span><i>→</i><span>Surveiller</span>
</div>
${see('tabs', 'printers', 'install')}`,
  },
  {
    id: 'tabs', title: 'Les onglets de l’application', parent: 'intro',
    keywords: ['onglets', 'navigation', 'Vectoriser', 'Relief SVG', 'Modèle 3D', 'Surveiller', 'Aide'],
    html: `
<p>La barre du haut donne accès aux outils. L'application rouvre le dernier onglet utilisé.</p>
<table class="htab">
<tr><th>Onglet</th><th>Rôle</th><th>Plateformes</th></tr>
<tr><td><b>Vectoriser</b></td><td>Image (PNG, JPG…) → SVG, en ligne centrale ou en contour. Bouton <i>Imprimer en 3D</i> pour passer directement au relief.</td><td>Android, Windows</td></tr>
<tr><td><b>Relief SVG</b></td><td>SVG → plaque avec motif en relief (positif) ou en creux (négatif), tranchage intégré et envoi à l'imprimante.</td><td>Android, Windows</td></tr>
<tr><td><b>Modèle 3D</b></td><td>STL / 3MF / OBJ → orientation, supports, filaments, multicolore CANVAS, tranchage CuraEngine et envoi.</td><td>Android, Windows</td></tr>
<tr><td><b>Filaments</b></td><td>Vos filaments nommés : mode rapide (vitesse seule, débit calculé) ou mode expert (tous les réglages d’extrusion, comme Cura).</td><td>Android, Windows</td></tr>
<tr><td><b>Surveiller</b></td><td>État des imprimantes, caméras, pause / reprise / arrêt, lumière, prises connectées, alertes de fin d'impression, toutes marques.</td><td>Android</td></tr>
<tr><td><b>Aide</b></td><td>Cette aide : sommaire, index, recherche. Les boutons <b>?</b> des étapes ouvrent directement le bon sujet (touche <kbd>F1</kbd> sous Windows).</td><td>Android, Windows</td></tr>
</table>
<h4>Utiliser l'aide</h4>
<ul>
<li><b>Sommaire</b> : les chapitres (📕) s'ouvrent d'un clic sur ▸ ; les pages (📄) s'affichent à droite.</li>
<li><b>Index</b> : taper le début d'un mot-clé (« purge », « supports »…).</li>
<li><b>Rechercher</b> : tous les sujets contenant les mots saisis ; les mots sont surlignés dans la page.</li>
<li>Barre d'outils : Volet (masquer le sommaire), Retour, Accueil, Précédent / Suivant, Imprimer.</li>
</ul>
${fig('aide', 'L’onglet Aide : sommaire, index, recherche et page du sujet')}
${figN('telephone', 'Sur téléphone, les réglages passent sous la vue')}`,
  },
  {
    id: 'printers', title: 'Imprimantes et filaments pris en charge', parent: 'intro',
    keywords: ['imprimante', 'Centauri Carbon', 'Elegoo', 'Creality', 'K1', 'K1C', 'K2', 'Ender', 'Neptune', 'Bambu', 'P1S', 'X1C', 'A1', 'Prusa', 'MK4', 'Core One', 'UltiMaker', 'S5', 'S7', 'plateau', 'filament', 'matière', 'protocole', 'compatible'],
    html: `
<p>Seules les imprimantes que l'on peut <b>surveiller</b> et à qui l'on peut <b>envoyer puis lancer</b> une impression sur le réseau local sont proposées. Le modèle se choisit dans la liste <b>Modèle d'imprimante</b> (onglets Relief SVG et Modèle 3D), groupée par marque.</p>
<table class="htab">
<tr><th>Marque</th><th>Modèles</th><th>Connexion (envoi, lancement, surveillance)</th><th>À prévoir</th></tr>
<tr><td>Elegoo</td><td>Centauri Carbon (CANVAS 4 emplacements)</td><td>SDCP : envoi HTTP par blocs avec contrôle MD5, lancement par WebSocket (port 3030)</td><td>—</td></tr>
<tr><td>Elegoo</td><td>Neptune 4, 4 Pro, 4 Plus, 4 Max, OrangeStorm Giga</td><td>Klipper / Moonraker (port 7125)</td><td>—</td></tr>
<tr><td>Creality</td><td>K1, K1C, K1 SE, K1 Max, K2 Plus, Hi, Ender-3 V3, V3 KE, V3 Plus, CR-10 SE</td><td>Creality OS d'origine : envoi HTTP, lancement et surveillance par WebSocket (port 9999). Un port saisi (7125, 4408) utilise Moonraker (imprimante rootée).</td><td>—</td></tr>
<tr><td>Bambu Lab</td><td>X1 Carbon, X1E, P1S, P1P, A1, A1 mini, H2D (buse droite, expérimental)</td><td>MQTT chiffré (port 8883) et FTPS (port 990)</td><td><b>Mode LAN</b> et <b>mode développeur</b> activés sur l'imprimante ; n° de série et code d'accès</td></tr>
<tr><td>Prusa</td><td>MK4S, MK4, MK3.9/MK3.9S, Core One, XL (1 tête), MINI/MINI+</td><td>PrusaLink : envoi sur la clé USB avec lancement</td><td>Utilisateur « maker » et mot de passe PrusaLink, ou clé API</td></tr>
<tr><td>UltiMaker</td><td>S7, S5, S3, Ultimaker 3 / 3 Extended, 2+ Connect</td><td>API locale (G-code « Griffin », filament 2,85 mm)</td><td>Appairage une fois, à accepter sur l'écran de l'imprimante</td></tr>
</table>
<p><b>Non proposées</b> (pas de surveillance ou de lancement à distance en local) : Ender-3 S1/V2 et CR-10 classiques, Neptune 3 et plus anciennes (pas de réseau d'origine), Centauri Carbon 2 (protocole pas encore documenté), Prusa MK3S+ sans carte Raspberry Pi, Bambu Lab sans mode LAN.</p>
<p>Chaque modèle a son G-code de démarrage (chauffe, origine, palpage du plateau si la machine en a un, ligne de purge dans le plateau) et ses vitesses. Les réglages (adresse, filament, impression) sont gardés <b>par modèle</b>.</p>
<p>Filaments proposés (1,75 mm, ou 2,85 mm sur UltiMaker, buse 0,4) avec un réglage optimisé par imprimante :</p>
<table class="htab">
<tr><th>Matière</th><th>Buse (1re couche)</th><th>Plateau</th><th>Ventilateur</th><th>Débit max</th><th>Remarques</th></tr>
<tr><td>PLA HS (eSUN ePLA-HS)</td><td>220 °C (225)</td><td>60 °C</td><td>100 %</td><td>21 mm³/s (CC) · 20 (K1)</td><td>Ventilation de la chambre activée sur la Centauri</td></tr>
<tr><td>PETG HS (eSUN PETG+HS)</td><td>240 °C (245)</td><td>75 °C</td><td>40 %</td><td>16 mm³/s (CC) · 15 (K1)</td><td>Réglage par défaut du relief SVG</td></tr>
<tr><td>PLA standard (eSUN PLA+)</td><td>210 °C (215)</td><td>60 °C</td><td>100 %</td><td>12 mm³/s</td><td>Vitesse limitée à 50 mm/s</td></tr>
<tr><td>PETG standard (eSUN PETG)</td><td>235 °C (240)</td><td>75 °C</td><td>40 %</td><td>8 mm³/s</td><td>Vitesse limitée à 50 mm/s</td></tr>
<tr><td>TPU 95A (eSUN eTPU-95A)</td><td>225 °C (230)</td><td>45 °C</td><td>60 %</td><td>3,6 mm³/s</td><td>30 mm/s max, peu de rétraction, jamais via le CANVAS</td></tr>
<tr><td>Nylon PA (eSUN ePA)</td><td>255 °C (260)</td><td>85 °C (90)</td><td>10 %</td><td>8 mm³/s</td><td>Bobine séchée, capot fermé, colle sur le PEI, bordure automatique</td></tr>
</table>
${tip('<b>Haute vitesse ou standard</b> : choisissez « Standard (50 mm/s) » pour un filament classique (non HS). Imprimé aux vitesses HS, un filament standard ne fond pas assez vite : l’extrudeur patine et les couches deviennent creuses ou absentes. Tous ces réglages restent modifiables. Le bouton <i>Rétablir le réglage optimisé</i> (onglet Relief SVG) revient aux valeurs ci-dessus.')}`,
  },
  {
    id: 'finder', title: 'Rechercher un fichier', parent: 'intro',
    keywords: ['rechercher', 'recherche', 'trouver', 'ouvrir', 'fichier', 'dossier', 'téléchargements', 'carte SD', 'Gestion', 'accès à tous les fichiers', 'Drive'],
    html: `
<p>Les boutons <b>Ouvrir</b> des onglets Vectoriser, Relief SVG et Modèle 3D ouvrent une recherche, reprise de l'appli <i>Gestion</i>. Elle ne montre que les fichiers utilisables dans l'onglet : images, SVG, ou STL / 3MF / OBJ.</p>
<ul>
<li><b>Mots</b> : un ou plusieurs, dans n'importe quel ordre, dans le nom ou le dossier. Accents et majuscules sont ignorés : « support cam » trouve « Caméra_support.stl ».</li>
<li><b>Filtres</b> : format et date. <b>Tri</b> : plus récents, nom (« pièce 2 » avant « pièce 10 »), taille, dossier.</li>
<li><b>Modèle 3D</b> : toucher plusieurs fichiers puis <b>Ouvrir</b>.</li>
<li><b>Parcourir (sélecteur du système)</b> : pour un fichier rangé ailleurs, par exemple dans Google Drive ou OneDrive.</li>
</ul>
<h4>Android</h4>
<p>La recherche parcourt le téléphone et la carte SD. À la première utilisation, Android demande l'autorisation <b>Accès à tous les fichiers</b> : l'accorder, puis revenir dans l'appli. SVG2Print ne modifie et ne supprime aucun fichier trouvé. Sans cette autorisation, le sélecteur du système reste utilisable.</p>
<h4>Windows</h4>
<p>La recherche parcourt votre dossier utilisateur (Bureau, Documents, Téléchargements…). <b>Ajouter un dossier</b> inclut un autre emplacement, par exemple un second disque ; il est mémorisé.</p>`,
  },
  {
    id: 'install', title: 'Installation et mises à jour', parent: 'intro',
    keywords: ['installer', 'APK', 'Windows', 'exe', 'mise à jour', 'SmartScreen', 'GitHub', 'Releases', 'portable'],
    html: `
<p>Les versions sont compilées automatiquement sur GitHub et publiées dans la page <a href="https://github.com/DevAppDec91/SVG-print/releases/tag/latest" target="_blank" rel="noopener"><b>Releases</b></a> du dépôt <code>DevAppDec91/SVG-print</code> (version « latest ») : <a href="https://github.com/DevAppDec91/SVG-print/releases/tag/latest" target="_blank" rel="noopener">github.com/DevAppDec91/SVG-print/releases/tag/latest</a></p>
<h4>Android</h4>
<ol>
<li>Sur le téléphone, ouvrir la page <a href="https://github.com/DevAppDec91/SVG-print/releases/tag/latest" target="_blank" rel="noopener">Releases</a> et télécharger <b>SVG2Print-android.apk</b>.</li>
<li>Ouvrir le fichier ; Android demande d'autoriser l'installation depuis cette source (l'appli ne vient pas du Play Store).</li>
<li>Les versions suivantes s'installent <b>par-dessus</b> : la signature est fixe et le numéro de version augmente à chaque compilation, les réglages sont conservés.</li>
</ol>
<h4>Windows</h4>
<ul>
<li><b>SVG2Print-Setup</b> : installateur en français (raccourcis Bureau et menu Démarrer).</li>
<li><b>SVG2Print-Portable</b> : un seul fichier, sans installation.</li>
</ul>
<p>Au premier lancement, Windows SmartScreen peut afficher un avertissement (exécutable non signé) : <i>Informations complémentaires › Exécuter quand même</i>.</p>
${tip('Les réglages (adresses IP, filaments, préférences) sont enregistrés sur l’appareil et conservés d’une version à l’autre.')}`,
  },

  // ===================================================================== 2
  {
    id: 'start', title: 'Premiers pas', parent: null,
    keywords: ['démarrer', 'premiers pas', 'première impression'],
    html: `
<p>Pour une première impression :</p>
<ol>
<li>Donner une <b>adresse IP fixe</b> à chaque imprimante dans la box (voir <a href="#net-ip" data-topic="net-ip">@@net-ip@@</a>).</li>
<li>Dans l'onglet <b>Relief SVG</b> ou <b>Modèle 3D</b>, choisir l'imprimante, saisir son adresse IP et toucher <b>Tester la connexion</b>.</li>
<li>Ouvrir un fichier (SVG ou modèle 3D), régler, puis <b>Trancher</b>.</li>
<li>Vérifier l'aperçu des couches, puis <b>Envoyer à l'imprimante</b> (case <i>Lancer l'impression après l'envoi</i> cochée).</li>
</ol>
${see('first-connect', 'svg', 'm3')}`,
  },
  {
    id: 'first-connect', title: 'Connecter une imprimante', parent: 'start',
    keywords: ['connexion', 'adresse IP', 'tester', 'identifiant carte mère', 'MainboardID', 'rechercher', 'port', 'Moonraker', 'mes imprimantes', 'liste des imprimantes', 'gérer la liste'],
    html: `
<p>Le téléphone ou le PC doit être sur le <b>même réseau</b> que l'imprimante (ou relié par VPN, voir <a href="#net-remote" data-topic="net-remote">@@net-remote@@</a>).</p>
<p>Choisir d'abord le <b>modèle d'imprimante</b>, puis saisir son <b>adresse IP</b> (affichée dans les réglages réseau de l'écran de l'imprimante, par ex. 192.168.1.50). Les autres champs dépendent de la marque :</p>
<table class="htab">
<tr><th>Imprimante</th><th>Champs</th></tr>
<tr><td>Centauri Carbon</td><td><b>Identifiant carte mère</b> : laisser « auto », il est lu au premier test. <b>Rechercher</b> trouve la Centauri sur le réseau (diffusion « M99999 », port 3000).</td></tr>
<tr><td>Creality (K1, K2, Hi, Ender-3 V3…)</td><td><b>Port Moonraker</b> : laisser vide pour le firmware d'origine (Creality OS). Saisir 7125 ou 4408 seulement si l'imprimante est rootée.</td></tr>
<tr><td>Neptune 4, OrangeStorm Giga</td><td><b>Port Moonraker</b> : laisser vide (7125, 4408, 4409 et 80 sont essayés).</td></tr>
<tr><td>Bambu Lab</td><td><b>N° de série</b> et <b>code d'accès</b>, affichés sur l'imprimante (Réglages › Réseau) une fois le mode LAN et le mode développeur activés.</td></tr>
<tr><td>Prusa</td><td><b>Utilisateur</b> (« maker ») et <b>mot de passe</b> PrusaLink (Réglages › Réseau › PrusaLink sur l'imprimante), ou une <b>clé API</b>.</td></tr>
<tr><td>UltiMaker</td><td><b>Appairer</b> : la demande « SVG2Print » s'affiche sur l'écran de l'imprimante ; l'accepter. L'API UltiMaker lance toujours le fichier dès l'envoi.</td></tr>
</table>
<p>Les identifiants sont enregistrés sur l'appareil, par adresse IP : choisir l'imprimante dans <b>Mes imprimantes</b> les retrouve. Ils sont aussi transmis à <b>Surveiller</b> (Android) au lancement d'une impression.</p>
<h4>Mes imprimantes</h4>
<p>La liste <b>Mes imprimantes</b>, en haut de l'étape Imprimante (onglets Relief SVG et Modèle 3D), évite de ressaisir les adresses :</p>
<ul>
<li>sur <b>Android</b>, elle reprend automatiquement les imprimantes de l'écran <b>Surveiller</b> (nom affiché et adresse IP) ; une modification faite dans <i>Surveiller › Réglages</i> est prise en compte au retour dans l'application ;</li>
<li><b>Gérer la liste…</b> permet d'en ajouter d'autres (nom, modèle parmi toutes les marques, adresse IP), notamment sous Windows ;</li>
<li>choisir une imprimante règle le modèle, l'adresse et les identifiants dans les deux onglets ; l'identifiant carte mère de chaque Centauri Carbon est mémorisé ;</li>
<li><b>Autre imprimante (saisie manuelle)</b> affiche les champs habituels.</li>
</ul>
<p><b>Tester la connexion</b> affiche l'état de l'imprimante et ses températures.</p>
${warn('Ne jamais ouvrir les ports des imprimantes sur Internet (box, DMZ) : ils n’ont ni mot de passe ni chiffrement.')}`,
  },

  // ===================================================================== 3
  {
    id: 'vec', title: 'Vectoriser une image', parent: null,
    keywords: ['vectoriser', 'Trait Fin', 'image', 'photo', 'scan', 'croquis', 'SVG', 'PNG', 'JPG'],
    html: `
<p>L'onglet <b>Vectoriser</b> (outil <i>Trait Fin</i>) transforme une image matricielle en tracés vectoriels propres, prêts à imprimer.</p>
${fig('vectoriser', 'Onglet Vectoriser : l’image d’exemple et son tracé en ligne centrale')}
<h4>Ouvrir une image</h4>
<ul>
<li><b>Ouvrir une image</b> (galerie, fichiers), <b>glisser-déposer</b> sur la feuille, ou <b>coller</b> (<kbd>Ctrl</kbd>+<kbd>V</kbd>).</li>
<li><b>Exemple</b> charge une image de démonstration.</li>
<li>Affichage : <i>Tracé</i>, <i>Superposé</i> (tracé sur l'image) ou <i>Image</i>. Zoom à deux doigts ou à la molette, déplacement au doigt.</li>
</ul>
${see('vec-modes', 'vec-settings', 'vec-export')}`,
  },
  {
    id: 'vec-modes', title: 'Ligne centrale ou contour', parent: 'vec',
    keywords: ['ligne centrale', 'contour', 'squelette', 'mode', 'remplir'],
    html: `
<table class="htab">
<tr><th>Mode</th><th>Résultat</th><th>Idéal pour</th></tr>
<tr><td><b>Ligne centrale</b></td><td>Chaque trait devient <b>une seule ligne</b> passant par son milieu ; l'épaisseur est choisie ensuite.</td><td>Croquis, plans, dessins au trait, écriture manuscrite</td></tr>
<tr><td><b>Contour</b></td><td>Une ligne fine et lisse suit le <b>bord</b> des formes ; option <i>Remplir les formes</i>.</td><td>Logos, aplats, texte, silhouettes</td></tr>
</table>
${tip('Pour imprimer un dessin au trait en relief, la ligne centrale donne des traits d’épaisseur régulière : l’onglet Relief SVG les lit en mode « parcours ».')}`,
  },
  {
    id: 'vec-settings', title: 'Réglages de détection et de nettoyage', parent: 'vec',
    keywords: ['seuil', 'Otsu', 'inversion', 'bruit', 'résolution', 'taches', 'trous', 'barbules', 'lissage', 'simplification', 'nœuds'],
    html: `
<table class="htab">
<tr><th>Réglage</th><th>Défaut</th><th>Effet</th></tr>
<tr><td>Seuil noir / blanc</td><td>auto</td><td>Niveau de gris séparant trait et fond. Automatique (méthode d'Otsu) ou manuel.</td></tr>
<tr><td>Traits clairs sur fond sombre</td><td>non</td><td>À cocher pour un tableau noir, un négatif…</td></tr>
<tr><td>Adoucir le bruit</td><td>×1</td><td>Flou léger avant le seuil (grain de photo, scan).</td></tr>
<tr><td>Résolution de calcul</td><td>1200 px</td><td>Plus haut = plus de détails, calcul plus long.</td></tr>
<tr><td>Supprimer les taches</td><td>20 px²</td><td>Efface les points isolés plus petits.</td></tr>
<tr><td>Boucher les petits trous</td><td>30 px²</td><td>Remplit les trous dans les traits.</td></tr>
<tr><td>Couper les barbules</td><td>8 px</td><td>Retire les petites branches parasites (ligne centrale).</td></tr>
<tr><td>Ignorer les traits courts</td><td>6 px</td><td>Supprime les tracés plus courts.</td></tr>
<tr><td>Lissage</td><td>4</td><td>Adoucit les courbes.</td></tr>
<tr><td>Simplification</td><td>0,6 px</td><td>Écart toléré avant d'ajouter un nœud : plus haut = fichier plus léger.</td></tr>
</table>
<p>Le bandeau d'état signale un fond pris pour du trait (« Essayez Traits clairs sur fond sombre ») ou l'absence de trait (« Ajustez le seuil »).</p>`,
  },
  {
    id: 'vec-export', title: 'Enregistrer ou imprimer le SVG', parent: 'vec',
    keywords: ['enregistrer SVG', 'copier le code', 'Imprimer en 3D', 'épaisseur', 'couleur'],
    html: `
<ul>
<li><b>Épaisseur</b> et <b>Couleur</b> du trait : appliquées au SVG enregistré.</li>
<li><b>Enregistrer le SVG</b> : boîte « Enregistrer sous » (Windows) ou partage Android (Fichiers, Drive…).</li>
<li><b>Copier le code</b> : le SVG en texte dans le presse-papiers.</li>
<li><b>Imprimer en 3D</b> : ouvre directement le tracé dans l'onglet <b>Relief SVG</b> (mode « parcours » pour la ligne centrale). Il ne reste qu'à régler la taille et la largeur des traits.</li>
</ul>
<p>Les compteurs indiquent le nombre de tracés, de nœuds et la taille du fichier.</p>`,
  },

  // ===================================================================== 4
  {
    id: 'svg', title: 'Imprimer un SVG en relief', parent: null,
    keywords: ['relief', 'SVG', 'plaque', 'positif', 'négatif', 'creux', 'pochoir', 'trancheur 2,5D'],
    html: `
<p>L'onglet <b>Relief SVG</b> fabrique une pièce à partir d'un dessin SVG : une <b>plaque</b> avec le motif en <b>relief</b> (positif) ou en <b>creux</b> (négatif). Les parois sont pleines (remplissage 100 %). Le tranchage est intégré et ne dépend d'aucun logiciel externe.</p>
${fig('relief', 'Onglet Relief SVG : motif positif sur plaque, prêt à trancher')}
<p>Le travail suit cinq étapes numérotées dans le panneau de droite (sous l'aperçu sur téléphone).</p>
${see('svg-file', 'svg-pattern', 'svg-filament', 'svg-slice')}`,
  },
  {
    id: 'svg-file', title: 'Étape 1 – Fichier', parent: 'svg',
    keywords: ['ouvrir SVG', 'lecture du dessin', 'un seul passage', 'trait unique', 'épaisseur', 'traits', 'formes pleines', 'blanc est du vide', 'largeur des traits', 'texte'],
    html: `
<ul>
<li><b>Ouvrir un SVG</b> ou glisser-déposer le fichier sur le plateau. Les formes pleines, les traits, les transformations, les styles CSS et les unités (mm, cm, in, pt, px) sont pris en compte.</li>
<li><b>Lecture du dessin</b> :
<ul>
<li><i>Un seul passage de buse</i> (par défaut) : chaque ligne du dessin est tracée une seule fois, de la largeur de la buse, quelle que soit l'épaisseur du trait dans le SVG. Les formes pleines donnent leur contour. Les lignes en double ne sont pas repassées et le débit baisse aux croisements.</li>
<li><i>Remplissages + traits épais</i>, <i>Traits épais uniquement</i> ou <i>Formes pleines uniquement</i> : formes remplies à 100 %, avec l'épaisseur du dessin.</li>
</ul></li>
<li><b>Largeur des traits</b> (sauf passage unique) : 0 = largeur du SVG ; sinon largeur imposée en mm. Les traits plus fins que 0,4 mm sont élargis (signalé en rouge).</li>
<li><b>Le blanc est du vide</b> : les zones blanches du dessin ne sont pas imprimées.</li>
</ul>
${tip('Le texte d’un SVG doit être converti en tracés (Inkscape : Chemin › Objet en chemin).')}
${warn('Un dessin plus grand que le plateau est réduit automatiquement ; le journal l’indique.')}`,
  },
  {
    id: 'svg-pattern', title: 'Étapes 2 et 3 – Imprimante et motif', parent: 'svg',
    keywords: ['positif', 'négatif', 'miroir', 'rotation', 'échelle', 'proportions', 'agrandir au plateau', 'épaisseur plaque', 'hauteur motif', 'forme de plaque', 'marge', 'coins'],
    html: `
<p><b>Imprimante</b> : choisie dans <i>Mes imprimantes</i>, ou saisie à la main (voir <a href="#first-connect" data-topic="first-connect">@@first-connect@@</a>).</p>
<p><b>Motif</b> :</p>
<table class="htab">
<tr><th>Réglage</th><th>Défaut</th><th>Détail</th></tr>
<tr><td>Positif / Négatif</td><td>Positif</td><td>Motif en saillie, ou en creux dans la plaque. Avec une plaque de 0 mm, le négatif donne un <b>pochoir</b>.</td></tr>
<tr><td>Largeur / hauteur / échelle</td><td>—</td><td>Chaîne ⛓ : proportions verrouillées ou libres.</td></tr>
<tr><td>Rotation, miroir ↔ ↕, pivoter 90°</td><td>—</td><td>Le miroir sert par exemple aux tampons.</td></tr>
<tr><td>Agrandir au plateau / Taille d'origine</td><td>—</td><td>Remplit le plateau en gardant les proportions.</td></tr>
<tr><td>Épaisseur plaque</td><td>1 mm</td><td>0 = motif seul.</td></tr>
<tr><td>Hauteur du motif</td><td>0,2 mm</td><td>Une seule couche par défaut. De 0,2 à 1 mm (raccourcis 0,2 · 0,4 · 0,6 · 0,8 · 1).</td></tr>
<tr><td>Forme de plaque</td><td>Rectangle</td><td>Rectangle, suit le contour, ou ovale.</td></tr>
<tr><td>Marge / rayon des coins</td><td>5 mm / 3 mm</td><td>Bord autour du motif, arrondi des coins.</td></tr>
</table>`,
  },
  {
    id: 'svg-filament', title: 'Étape 4 – Filament et CANVAS', parent: 'svg',
    keywords: ['matière', 'filament', 'PLA', 'PETG', 'TPU', 'nylon', 'CANVAS', 'plaque et motif', 'deux couleurs', 'réglages avancés', 'vitesses'],
    html: `
<ul>
<li><b>Filament</b> : matière (PLA, PETG, TPU 95A, nylon PA) et type — <i>Haute vitesse (HS)</i>, <i>Standard (50 mm/s)</i> ou <i>Personnalisée</i> (vitesse au choix, débit calculé) — ou un filament de l'onglet Filaments (voir <a href="#fil" data-topic="fil">@@fil@@</a>). Le réglage optimisé de l'imprimante est appliqué, vitesses comprises (voir <a href="#printers" data-topic="printers">@@printers@@</a>).</li>
<li><b>Modifier les réglages filament</b> : températures, ventilateur, débit, débit volumique max, avance de pression, rétraction, levée Z.</li>
<li><b>Réglages d'impression avancés</b> : hauteur de couche (0,2 mm), largeur d'extrusion (0,45 mm), parois (2), vitesses, accélérations.</li>
</ul>
<h4>Plaque et motif de couleurs différentes (CANVAS)</h4>
<p>Sur la Centauri Carbon équipée du CANVAS, cocher <b>Plaque et motif de couleurs différentes</b>, puis choisir l'emplacement (1 à 4) et la couleur de la plaque et du motif, et la matière du motif. Un <b>seul changement de filament</b> a lieu, juste avant la première couche du motif ; la purge est calculée d'après les deux couleurs.</p>
<p>Pour imprimer toute la pièce dans une seule couleur depuis un emplacement choisi, donnez le même emplacement à la plaque et au motif. L'application indique à la Centauri le plateau à utiliser ; sans le CANVAS coché, elle prend le filament actif.</p>
${tip('Plaque blanche et motif noir, ou l’inverse : l’effet le plus lisible, avec une seule purge.')}`,
  },
  {
    id: 'svg-slice', title: 'Étape 5 – Trancher et imprimer', parent: 'svg',
    keywords: ['trancher', 'G-code', 'couches', 'aperçu', 'durée', 'filament', 'envoyer', 'nivellement', 'vignette'],
    html: `
<ol>
<li><b>Trancher</b> calcule le G-code (quelques secondes). L'aperçu passe en vue <b>Couches</b> : curseur pour parcourir chaque couche.</li>
<li>Le bandeau affiche dimensions, nombre de couches, durée et poids de filament estimés.</li>
<li><b>Enregistrer le G-code</b> pour l'imprimer depuis une clé USB, ou <b>Envoyer à l'imprimante</b>.</li>
</ol>
<ul>
<li><b>Lancer l'impression après l'envoi</b> : sinon le fichier est seulement déposé sur l'imprimante.</li>
<li><b>Nivellement automatique avant impression</b> (Centauri Carbon).</li>
<li><b>Éteindre l'imprimante à la fin (prise Tapo)</b> (Android) : la prise associée dans Surveiller est coupée quand l'impression est terminée et la buse redescendue sous 80 °C (voir <a href="#mon-tapo" data-topic="mon-tapo">@@mon-tapo@@</a>).</li>
</ul>
${fig('relief-couches', 'Aperçu couche par couche après tranchage')}
<p>Le G-code reprend les débuts et fins officiels des imprimantes (purge, nettoyage de buse, <code>START_PRINT</code> sur K1) et contient une vignette affichée sur leur écran.</p>`,
  },

  // ===================================================================== 5
  {
    id: 'm3', title: 'Imprimer un modèle 3D', parent: null,
    keywords: ['modèle 3D', 'STL', '3MF', 'OBJ', 'trancheur', 'CuraEngine', 'impression 3D'],
    html: `
<p>L'onglet <b>Modèle 3D</b> tranche des fichiers <b>STL</b>, <b>3MF</b> et <b>OBJ</b> avec <b>CuraEngine</b> (le moteur de Cura), exécuté sur l'appareil. Le G-code est ensuite adapté à Klipper (Centauri Carbon et K1).</p>
${fig('m3-pieces', 'Onglet Modèle 3D : deux objets, deux filaments, sur la Centauri Carbon')}
${see('m3-open', 'm3-move', 'm3-orient', 'm3-support', 'm3-filament', 'm3-canvas', 'm3-quality', 'm3-expert', 'm3-slice')}`,
  },
  {
    id: 'm3-open', title: 'Ouvrir des fichiers 3D', parent: 'm3',
    keywords: ['ouvrir', 'STL', '3MF', 'OBJ', 'Bambu Studio', 'OrcaSlicer', 'ElegooSlicer', 'projet', 'pièces', 'unités', 'pouces'],
    html: `
<ul>
<li><b>Ouvrir des fichiers 3D</b> (plusieurs à la fois, voir <a href="#finder" data-topic="finder">Rechercher un fichier</a>) ou glisser-déposer sur la vue.</li>
<li>Les projets <b>3MF</b> de Bambu Studio, OrcaSlicer ou ElegooSlicer gardent leurs <b>objets</b>, leurs <b>pièces</b> (assemblages), le <b>filament</b> attribué à chacun et les <b>couleurs</b> des filaments. S'il y a plusieurs filaments, le multicolore CANVAS s'active tout seul (Centauri Carbon).</li>
<li>La peinture multicolore (pinceau de Bambu/Orca) n'est pas reprise : les couleurs se choisissent par objet ou par pièce.</li>
<li>Un modèle de moins de 3 mm est signalé : souvent un fichier en pouces → échelle 2540 %.</li>
</ul>`,
  },
  {
    id: 'scarf', title: 'Jointure biseautée', parent: 'm3',
    keywords: ['jointure', 'couture', 'boursouflure', 'bourrelet', 'biseau', 'scarf', 'seam', 'Bambu Studio', 'chevauchement'],
    html: `
<p>Quand une paroi fait le tour de la pièce, la buse finit là où elle a commencé : un petit bourrelet se forme à chaque couche. La <b>jointure biseautée</b> reprend la méthode de Bambu Studio (« scarf seam ») :</p>
<ul>
<li>la boucle <b>démarre en biseau</b> : la buse part presque au niveau de la couche du dessous (10 % de la hauteur) et monte sur 10 mm pendant que le débit augmente ;</li>
<li>à la fin du tour, elle <b>repasse sur ce biseau</b> à pleine hauteur avec un débit qui diminue d'autant. La quantité de matière reste celle d'une ligne normale.</li>
</ul>
<p>Elle est activée par défaut pour les parois externes (<i>Modèle 3D › Placement et supports</i>) et pour les boucles de Relief SVG (<i>Réglages d'impression avancés</i>). Les petites boucles ont un biseau plus court. La 1re couche, le mode vase et les impressions de calibration ne sont pas modifiés.</p>
${tip('S’il reste un léger bourrelet, calibrer l’avance de pression et la rétraction du filament (onglet Calibration) : la jointure en dépend aussi.')}`,
  },
  {
    id: 'm3-move', title: 'Sélectionner, déplacer, pivoter', parent: 'm3',
    keywords: ['sélection', 'déplacer', 'pivoter', 'rotation', 'échelle', 'retirer', 'vue 3D', 'caméra', 'surplombs'],
    html: `
<ul>
<li><b>Vue</b> : un doigt (ou clic gauche) pour tourner, deux doigts (ou molette) pour zoomer, clic droit / deux doigts pour décaler. <b>Recentrer</b> revient à la vue d'ensemble.</li>
<li><b>Sélectionner</b> : toucher l'objet dans la vue ou dans la liste. <b>Déplacer</b> : faire glisser l'objet sélectionné sur le plateau.</li>
<li>Pour l'objet sélectionné : <b>Pivoter X / Y / Z 90°</b>, <b>Échelle (%)</b> et dimensions.</li>
<li><b>✕</b> retire l'objet de la liste.</li>
<li>Case <b>Surplombs</b> : les faces qui auront besoin de supports s'affichent en <b style="color:#e0473a">rouge</b>.</li>
</ul>`,
  },
  {
    id: 'm3-orient', title: 'Orientation automatique : solidité ou supports', parent: 'm3',
    keywords: ['orientation', 'solidité', 'résistance', 'couches', 'anisotropie', 'moins de supports', 'placer automatiquement', 'placement'],
    html: `
<p>Une pièce imprimée en FDM est nettement plus <b>faible entre les couches</b> (axe vertical) que dans le plan des couches : sous un effort, elle casse d'abord en se délaminant. L'orientation compte donc autant que le remplissage.</p>
<table class="htab">
<tr><th>Mode</th><th>Ce que cherche l'application</th></tr>
<tr><td><b>Solidité</b></td><td>Coucher la <b>plus grande dimension</b> de la pièce à plat, pour que les couches soient dans le sens des efforts ; garder une grande face d'appui et peu de surplombs ; éviter les pièces hautes et étroites qui se décollent.</td></tr>
<tr><td><b>Moins de supports</b></td><td>La surface en surplomb la plus faible possible (moins de matière perdue, surfaces plus propres), avec une bonne face d'appui.</td></tr>
</table>
<p><b>Orienter automatiquement</b> s'applique à l'objet sélectionné, ou à tous si aucun n'est sélectionné. L'application compare les grandes faces planes du modèle et les six directions principales, puis aligne la pièce sur les axes du plateau. Le résultat (objets pivotés, surplombs en %) s'affiche sous les boutons et la vue 3D revient à l'écran ; si la pièce est déjà dans la meilleure position, l'application le dit.</p>
<p><b>Placer automatiquement</b> range tous les objets sur le plateau en laissant la place de la tour de purge.</p>
${tip('Une barre, un crochet ou une patte de fixation doivent presque toujours être imprimés couchés. Un bac ou un boîtier : ouverture vers le haut.')}`,
  },
  {
    id: 'm3-support', title: 'Supports et adhérence', parent: 'm3',
    keywords: ['supports', 'arborescents', 'tree', 'classiques', 'posés sur la pièce', 'partent de la pièce', 'semelle', 'surplombs imprimables', 'cône', 'angle de surplomb', 'depuis le plateau', 'jupe', 'bordure', 'brim', 'adhérence', 'interface', 'retrait des supports', 'supports difficiles à retirer', 'décoller', 'première couche', 'écrasée', 'squish'],
    html: `
<table class="htab">
<tr><th>Réglage</th><th>Défaut</th><th>Détail</th></tr>
<tr><td>Supports</td><td>Arborescents</td><td><b>Arborescents</b> : branches qui touchent peu la pièce, faciles à retirer ; elles contournent la pièce pour descendre jusqu'au plateau. <b>Posés sur la pièce</b> : supports droits qui <b>partent de la pièce</b>, juste sous le surplomb, au lieu de descendre au plateau ; ils démarrent deux couches au-dessus de la surface où ils s'appuient, pour se détacher sans arracher la pièce. Beaucoup moins de matière quand un surplomb se trouve au-dessus d'une autre partie de la pièce. <b>Classiques</b> : colonnes en zigzag, sur le plateau et sur la pièce, pour les grands surplombs plats. <b>Aucun</b>.</td></tr>
<tr><td>Retrait des supports</td><td>Facile</td><td>Règle d'un coup l'écart, la densité et le débit des supports, pour tous les types : voir le tableau ci-dessous.</td></tr>
<tr><td>Angle de surplomb</td><td>50°</td><td>Une face penchée au-delà de cet angle (par rapport à la verticale) reçoit un support.</td></tr>
<tr><td>Depuis le plateau uniquement</td><td>non</td><td>Supports classiques seulement : interdit les supports posés sur la pièce elle-même.</td></tr>
<tr><td>Rendre les surplombs imprimables</td><td>non</td><td>Comme dans Cura : la pièce est élargie en cône sous chaque surplomb plus penché que l'angle choisi, pour qu'il s'imprime sans support. La forme change (matière ajoutée sous les surplombs) : à réserver aux pièces où cela ne gêne pas.</td></tr>
<tr><td>Adhérence</td><td>Automatique</td><td>Jupe (une boucle autour), bordure / brim (collerette qui tient la pièce), ou aucune. En automatique : bordure pour le nylon et le TPU, jupe sinon. L'aperçu s'affiche en bleu sur le plateau dès le choix, puis dans la vue <i>Couches</i> après tranchage.</td></tr>
<tr><td>1re couche</td><td>Écrasée</td><td>Normale, écrasée (débit +10 %, lignes 15 % plus larges) ou très écrasée (+18 %, +25 %) : la première couche est pressée contre le plateau pour mieux accrocher. Si elle reste trop ronde, baisser aussi le décalage Z sur l'imprimante.</td></tr>
</table>
<h4>Retrait des supports</h4>
<table class="htab">
<tr><th>Niveau</th><th>Écart sous la pièce*</th><th>Toit</th><th>Débit</th><th>Écart mini aux parois</th><th>À choisir pour</th></tr>
<tr><td><b>Très facile</b></td><td>0,4 mm (2 couches)</td><td>35 %</td><td>85 %</td><td>0,8 mm</td><td>PETG, supports coincés ou difficiles d'accès. Dessous plus rugueux.</td></tr>
<tr><td><b>Facile</b></td><td>0,2 mm (1 couche)</td><td>40 %</td><td>90 %</td><td>0,7 mm</td><td>Usage courant (par défaut).</td></tr>
<tr><td><b>Équilibré</b></td><td>0,2 mm (1 couche)</td><td>60 %</td><td>100 %</td><td>0,5 mm</td><td>Grands surplombs plats à bien soutenir.</td></tr>
<tr><td><b>Surface soignée</b></td><td>0,2 mm (1 couche)</td><td>85 %</td><td>100 %</td><td>0,5 mm</td><td>Dessous visible. Le plus dur à retirer.</td></tr>
</table>
<p>* En couches de 0,2 mm. L'écart est toujours un nombre entier de couches ; la valeur réelle est affichée sous le choix.</p>
<p>Les supports ont un <b>toit d'interface</b> sous la pièce (surface plus nette sans coller). Si un support reste trop accroché, passer au niveau plus facile. Les Réglages experts › Supports restent prioritaires sur ce choix. Densité, motif, écarts, supports coniques, bordure des supports et réglages des arbres : <i>Réglages experts › Supports</i>.</p>
${tip('Pour limiter les supports : orientez d’abord avec « Moins de supports », puis choisissez « Posés sur la pièce » si un surplomb surplombe la pièce elle-même. Les arborescents de CuraEngine passent toujours par le plateau quand un chemin existe.')}`,
  },
  {
    id: 'm3-filament', title: 'Imprimante et filament', parent: 'm3',
    keywords: ['imprimante', 'filament', 'matière', 'couleur', 'PLA HS', 'PETG HS', 'TPU', 'nylon', 'séchage', 'colle'],
    html: `
<p>Choisir l'imprimante (l'adresse IP est la même que dans l'onglet Relief SVG), puis la matière, le <b>type</b> (<i>HS rapide</i> ou <i>Standard</i>, limité à 50 mm/s) et la couleur du filament. La couleur sert à l'aperçu et, en multicolore, au calcul des purges.</p>
<ul>
<li><b>PLA</b> : le plus simple et net ; en <i>HS</i> jusqu'à ~250 mm/s, en <i>Standard</i> à 50 mm/s. Ventilation de la chambre activée sur la Centauri pour éviter le bouchage.</li>
<li><b>PETG</b> : plus résistant à la chaleur et aux chocs, plus souple que le PLA ; HS ou Standard (50 mm/s).</li>
<li><b>TPU 95A</b> : souple. Vitesse plafonnée à 30 mm/s, rétraction courte ; bobine montée en direct.</li>
<li><b>Nylon PA</b> : très résistant, absorbe l'humidité. <b>Sécher la bobine</b> (70 °C, 8 h) juste avant, capot fermé, film de colle sur le plateau PEI ; bordure automatique.</li>
</ul>
<p>Les vitesses sont automatiquement limitées par le débit maximal de chaque filament.</p>`,
  },
  {
    id: 'm3-canvas', title: 'Multicolore CANVAS (Elegoo)', parent: 'm3',
    keywords: ['CANVAS', 'multicolore', 'multifilament', 'emplacement', 'slot', 'tour de purge', 'purge', 'M6211', 'slot_map', 'lire le CANVAS', 'AMS'],
    html: `
<p>Le <b>CANVAS</b> est le système 4 couleurs d'Elegoo pour la Centauri Carbon. Il n'existe pas sur la K1.</p>
<ol>
<li>Cocher <b>Multifilament CANVAS (4 emplacements)</b>. Quatre lignes apparaissent : matière et couleur de chaque emplacement.</li>
<li><b>Lire le CANVAS de l'imprimante</b> : reprend les matières et couleurs réellement chargées, et mémorise la correspondance avec les plateaux.</li>
<li>Dans la liste des objets, choisir le <b>filament 1 à 4</b> de chaque objet (« Mixte » pour un assemblage dont les pièces ont des filaments différents).</li>
<li><b>Tour de purge</b> (conseillée) : petite tour imprimée à l'arrière pour stabiliser le débit après chaque changement.</li>
<li><b>Volume de purge (×)</b> : multiplie la purge calculée d'après les couleurs (passer du foncé au clair demande plus de purge).</li>
</ol>
<p>À l'envoi, l'application <b>lit le CANVAS</b> et indique à l'imprimante quel plateau utiliser pour chaque filament. Un emplacement vide est refusé, et une matière différente de celle du tranchage est signalée dans le journal.</p>
<h4>Une seule couleur, depuis un emplacement précis</h4>
<p>Cochez aussi <b>Multifilament CANVAS</b>, puis choisissez l'emplacement (<i>Filament 1 à 4</i>) de l'objet dans la liste. Sans cette case, la Centauri imprime avec le <b>filament actif</b>, c'est-à-dire le dernier utilisé.</p>
${warn('Le TPU ne passe pas dans le CANVAS (il est refusé). Le nylon y est possible mais doit être parfaitement sec.')}
${tip('Chaque couche où deux couleurs se côtoient coûte un changement (environ 1 min et quelques grammes de purge). Grouper les couleurs par hauteur réduit fortement le temps.')}`,
  },
  {
    id: 'm3-quality', title: 'Qualité et solidité', parent: 'm3',
    keywords: ['qualité', 'préréglage', 'rapide', 'standard', 'solide', 'résistance max', 'parois', 'remplissage', 'gyroïde', 'couches pleines', 'hauteur de couche'],
    html: `
<table class="htab">
<tr><th>Préréglage</th><th>Couche</th><th>Parois</th><th>Dessus / dessous</th><th>Remplissage</th></tr>
<tr><td>Rapide</td><td>0,28 mm</td><td>2</td><td>3 / 3</td><td>15 % grille</td></tr>
<tr><td>Standard</td><td>0,20 mm</td><td>3</td><td>4 / 4</td><td>20 % gyroïde</td></tr>
<tr><td><b>Solide</b> (défaut)</td><td>0,20 mm</td><td>4</td><td>5 / 5</td><td>40 % gyroïde</td></tr>
<tr><td>Résistance max</td><td>0,20 mm</td><td>6</td><td>6 / 6</td><td>60 % gyroïde</td></tr>
</table>
<p>Ce qui rend une pièce solide, dans l'ordre : l'<b>orientation</b>, le nombre de <b>parois</b> (elles portent l'essentiel des efforts), puis le <b>remplissage</b>. Le motif <b>gyroïde</b> résiste à peu près autant dans toutes les directions.</p>
<p>Pour aller plus loin : <b>Réglages experts</b>, sous les préréglages (voir l'article suivant).</p>`,
  },
  {
    id: 'm3-expert', title: 'Réglages experts (comme Cura)', parent: 'm3',
    keywords: ['expert', 'Cura', 'réglages avancés', 'lissage', 'ironing', 'jointure', 'couture', 'seam', 'pont', 'bridge', 'couches adaptatives', 'remplissage progressif', 'fuzzy skin', 'texture', 'mode vase', 'spirale', 'accélération', 'jerk', 'combing', 'patte d’éléphant', 'expansion horizontale', 'supports coniques'],
    html: `
<p>Sous <i>Qualité et solidité</i>, <b>Réglages experts</b> ouvre les réglages de Cura, rangés dans les mêmes catégories que Cura 5. Seuls ceux que le CuraEngine intégré sait appliquer sont proposés (une centaine) :</p>
<table class="htab">
<tr><th>Catégorie</th><th>Exemples</th></tr>
<tr><td>Qualité</td><td>hauteur de la 1re couche, largeurs de ligne par élément, couches adaptatives</td></tr>
<tr><td>Parois</td><td>paroi externe en premier, paroi supplémentaire une couche sur deux, position de la jointure Z, expansion horizontale, compensation de la patte d'éléphant, expansion des trous, vitesse des parois en surplomb</td></tr>
<tr><td>Dessus / dessous</td><td>couches de surface supérieure, motifs, <b>lissage</b> (ironing) et ses réglages</td></tr>
<tr><td>Remplissage</td><td>parois du remplissage, remplissage progressif, couches de remplissage plus épaisses, remplissage seulement sous les surfaces</td></tr>
<tr><td>Vitesse et accélérations</td><td>couches de démarrage lentes, petits détails, accélérations et jerk</td></tr>
<tr><td>Déplacements</td><td>détour (combing), évitement des pièces et supports, rétraction au changement de couche</td></tr>
<tr><td>Supports</td><td>motif, densité, parois, écarts, supports coniques, toit et semelle d'interface, bordure, réglages des arbres</td></tr>
<tr><td>Adhérence</td><td>lignes de jupe, largeur, lignes et écart de la bordure</td></tr>
<tr><td>Ponts</td><td>vitesses, débits, densité et ventilateur des ponts</td></tr>
<tr><td>Modes spéciaux</td><td>mode vase (spirale), une pièce après l'autre, mode surface</td></tr>
<tr><td>Expérimental</td><td>surplombs imprimables, surface texturée (fuzzy skin), petits trous, tolérance de découpe</td></tr>
</table>
<ul>
<li>Un champ <b>vide</b> reste <b>automatique</b> : la valeur utilisée est affichée en gris (celle que calcule l'application d'après l'imprimante et le filament, sinon celle de Cura).</li>
<li>Un réglage modifié est entouré de couleur ; le nombre de réglages modifiés s'affiche sur chaque catégorie et en tête du panneau.</li>
<li>La <b>recherche</b> trouve un réglage par le début d'un mot (« lissage », « jointure », « pont »…).</li>
<li><b>Tout remettre en automatique</b> efface tous les réglages experts.</li>
</ul>
<p>Les réglages propres au filament (températures, débits par élément, vitesses, rétraction avancée, roue libre, refroidissement) se règlent dans l'onglet <b>Filaments</b>, mode expert. Les impressions de calibration ignorent les réglages experts pour rester comparables.</p>
${tip('« Une pièce après l’autre » et le mode vase changent beaucoup le tranchage : pièces basses et bien espacées pour le premier, une seule paroi et pas de dessus pour le second.')}`,
  },
  {
    id: 'm3-slice', title: 'Trancher, vérifier, envoyer', parent: 'm3',
    keywords: ['trancher', 'aperçu', 'couches', 'légende', 'durée', 'poids', 'G-code', 'envoyer', 'vignette', 'CuraEngine'],
    html: `
<ol>
<li><b>Trancher</b> : le moteur se charge à la première utilisation, puis le calcul prend de quelques secondes à quelques minutes selon le modèle.</li>
<li>La vue <b>Couches</b> montre les trajets : couleurs par type (paroi externe, parois, remplissage, dessus/dessous, supports) ou, en multicolore, par filament. Le curseur parcourt les couches.</li>
<li>Le bandeau donne la durée, le poids total ; le journal détaille le poids par filament et le nombre de changements.</li>
<li><b>Enregistrer le G-code</b> ou <b>Envoyer à l'imprimante</b>.</li>
</ol>
<h4>Deux impressions en parallèle</h4>
<p>L'envoi se fait en arrière-plan et apparaît dans <b>Envois en cours</b> (progression, puis ✓ ou ✕). <b>Annuler l'envoi</b> arrête le transfert tant que l'impression n'a pas démarré : aucune impression n'est alors lancée. Pendant ce temps, on prépare l'impression suivante :</p>
<ol>
<li>lancer la 1re impression sur l'imprimante 1 ;</li>
<li><b>Nouveau plateau</b> (étape 1), puis ouvrir le modèle suivant ;</li>
<li>dans <i>Mes imprimantes</i>, choisir l'imprimante 2 : sur Android, la liste indique pour chacune si elle est <i>libre</i> ou <i>en impression</i>, avec son avancement ;</li>
<li>trancher et envoyer.</li>
</ol>
<p>L'application refuse un second envoi vers une imprimante qui reçoit déjà un fichier ou qui imprime. Sur Android, chaque imprimante utilisée est ajoutée à <b>Surveiller</b> si elle n'y est pas encore : les deux impressions s'y suivent côte à côte.</p>
${fig('m3-couches', 'Aperçu des couches en multicolore : filament 1, filament 2, tour de purge')}
<p>Toute modification (objet, réglage, imprimante) efface le tranchage précédent : il faut retrancher avant d'envoyer.</p>`,
  },

  // ===================================================================== Filaments
  {
    id: 'fil', title: 'Filaments personnalisés et vitesse', parent: null,
    keywords: ['filaments', 'personnalisé', 'bibliothèque', 'vitesse personnalisée', 'débit', 'débit volumique', 'mode rapide', 'mode expert', 'Cura', 'haute vitesse', 'standard'],
    html: `
<p>Chaque filament se choisit par sa <b>matière</b> (PLA, PETG, TPU, nylon) et son <b>type</b> :</p>
<table class="htab">
<tr><th>Type</th><th>Pour</th><th>Vitesse</th></tr>
<tr><td><b>Haute vitesse (HS)</b></td><td>Filaments « HS », « High Speed », « Rapid »</td><td>Pleine vitesse de l'imprimante, limitée par le débit du filament</td></tr>
<tr><td><b>Standard</b></td><td>Filaments classiques</td><td>50 mm/s</td></tr>
<tr><td><b>Personnalisée…</b></td><td>Choisir soi-même la vitesse</td><td>Vitesse saisie ; débit et température calculés</td></tr>
</table>
<h4>Comment la vitesse donne le débit</h4>
<p>Le <b>débit</b> (mm³/s) est la quantité de plastique que la buse doit fondre chaque seconde : <b>vitesse × section de la ligne</b>. Au tranchage, la limite est calculée sur la matière réellement déposée (largeur × hauteur × débit, 1re couche et couches épaisses comprises) : la vitesse baisse d'elle-même si le filament ne peut pas suivre. Pour une ligne de 0,45 × 0,2 mm (0,081 mm²), 100 mm/s demandent environ <b>8,1 mm³/s</b>.</p>
<ul>
<li>Plus le débit est élevé, plus la buse doit être chaude : la température est ajustée entre celle du filament standard (à 50 mm/s) et celle du filament HS (à 80 % de son débit max).</li>
<li>Si la vitesse demande plus que ce que le filament peut fondre (21 mm³/s pour le PLA HS sur la Centauri, 16 pour le PETG HS…), la vitesse est <b>limitée</b> et un avertissement s'affiche.</li>
</ul>
<h4>L'onglet Filaments</h4>
<p>Il garde vos filaments sous un nom (« PETG gris atelier »…) ; ils apparaissent ensuite dans <b>Mes filaments</b> des onglets Relief SVG et Modèle 3D, y compris pour chaque emplacement du CANVAS.</p>
<ol>
<li><b>+ Nouveau filament</b>, puis nom, couleur et <b>réglages de départ</b> (PLA HS, PETG standard…).</li>
<li><b>Mode rapide</b> : seule la vitesse se règle (curseur ou saisie) ; le débit nécessaire, la température et l'accélération sont calculés et affichés.</li>
<li><b>Mode expert</b> : tous les réglages d'extrusion, groupés comme dans Cura :
  <ul>
  <li><i>Températures</i> : buse, buse 1re couche, plateau, plateau 1re couche, température max (CANVAS) ;</li>
  <li><i>Débit</i> : multiplicateur (%), débit volumique max, avance de pression, densité ;</li>
  <li><i>Vitesses</i> : paroi externe, parois internes, remplissage, dessus/dessous, supports, 1re couche, déplacements, accélération max — le débit de chaque vitesse est affiché, en rouge s'il dépasse le débit max ;</li>
  <li><i>Rétraction</i> : longueur, vitesse, levée Z ;</li>
  <li><i>Refroidissement</i> : ventilateur, ventilateur max, couches sans ventilateur ;</li>
  <li>réglages avancés façon Cura, vides = automatiques : <i>Températures</i> (attente, caisson), <i>Débit par élément</i> (paroi externe, parois internes, dessus/dessous, remplissage, supports, tour de purge), <i>Vitesses</i> (surface supérieure, interface de support, tour de purge, déplacements de 1re couche, jupe/bordure), <i>Rétraction</i> (ré-amorçage, amorçage supplémentaire, déplacement min, nombre max, roue libre / coasting), <i>Refroidissement</i> (ventilateur de 1re couche, durée min de couche, vitesse min, relever la tête).</li>
  </ul></li>
</ol>
${fig('filaments', 'Onglet Filaments, mode rapide : la vitesse choisie donne le débit et la température')}
<p>Toute modification est enregistrée aussitôt et prise en compte au prochain tranchage. <b>Dupliquer</b> sert à décliner un réglage, <b>Revenir aux réglages de départ</b> à repartir de zéro en mode expert.</p>
${tip('En mode expert, une vitesse dont le débit dépasse le « débit volumique max » est réduite au tranchage : augmentez ce débit seulement si le filament le supporte (souvent indiqué « jusqu’à N mm³/s » ou par une vitesse max sur la bobine).')}`,
  },
  {
    id: 'calib', title: 'Calibration des filaments', parent: null,
    keywords: ['calibration', 'test', 'tour de température', 'débit', 'flow', 'avance de pression', 'pressure advance', 'rétraction', 'débit volumique', 'bibliothèque', 'filament calibré', 'machine'],
    html: `
<p>L'onglet <b>Calibration</b> règle un filament précis (marque, couleur) sur une machine précise, avec des impressions de test comme dans Creality Print ou OrcaSlicer. Les résultats sont gardés dans une <b>bibliothèque</b> et repris au tranchage.</p>
<h4>La fiche d'un filament</h4>
<ul>
<li><b>Nom, marque, couleur</b> du filament, et la <b>machine</b> : une imprimante de « Mes imprimantes » ou un modèle (toutes les Centauri, toutes les K1).</li>
<li><b>Filament de base</b> : ses réglages servent par défaut (PLA HS, PETG, TPU, nylon, vitesse, ou un de « Mes filaments »).</li>
<li><b>Réglages calibrés</b> : température de buse et de plateau, débit, avance de pression, rétraction (longueur, vitesse), débit volumique max. Une case vide garde la valeur par défaut, affichée en gris. Les tests remplissent ces cases ; on peut aussi les saisir.</li>
</ul>
<h4>Les impressions de test</h4>
<table>
<tr><th>Test</th><th>Ce qui est imprimé</th><th>Résultat</th></tr>
<tr><td>Température</td><td>Tour à étages, du plus chaud (en bas) au plus froid, 5 °C d'écart.</td><td>L'étage le plus net.</td></tr>
<tr><td>Débit</td><td>9 carrés côte à côte, débit croissant de gauche (repère) à droite.</td><td>Le carré au dessus le plus lisse et plein.</td></tr>
<tr><td>Avance de pression</td><td>Tour creuse imprimée vite, avance croissante avec la hauteur.</td><td>Hauteur (mm) des angles les plus nets.</td></tr>
<tr><td>Rétraction</td><td>Deux piliers, rétraction plus longue à chaque étage.</td><td>Le premier étage sans fils.</td></tr>
<tr><td>Débit volumique max</td><td>Vase à paroi unique de plus en plus rapide.</td><td>Hauteur (mm) où la paroi se dégrade ; 5 % de marge sont retirés.</td></tr>
</table>
<p>Ordre conseillé : température, débit, avance de pression, rétraction, débit max. Chaque test utilise les réglages déjà calibrés.</p>
<ol>
<li>Choisissez la fiche, puis un test ; ajustez si besoin la plage testée.</li>
<li><b>Préparer l'impression du test</b> ouvre le test dans Modèle 3D, sur la machine de la fiche. Tranchez et envoyez comme d'habitude ; « Quitter le test » revient au plateau normal.</li>
<li>Après l'impression, revenez dans Calibration : <b>Résultat du test</b> propose les étages ou carrés avec leur valeur, ou calcule la valeur à partir de la hauteur mesurée. <b>Enregistrer</b> met la fiche à jour et l'ajoute à l'historique.</li>
</ol>
<h4>Au tranchage</h4>
<p>Dans le choix du filament (Relief SVG, Modèle 3D, CANVAS), la rubrique <b>Filaments calibrés</b> liste les fiches, celles de la machine choisie d'abord. Un filament calibré applique ses réglages calibrés, et les valeurs par défaut pour le reste. Une fiche calibrée pour une autre machine est signalée.</p>
${tip('Le test de débit et le test de débit max utilisent M221 et la vitesse des traits, l’avance de pression SET_PRESSURE_ADVANCE : commandes Klipper acceptées par la Centauri Carbon et la K1.')}`,
  },
  {
    id: 'canvas', title: 'Mes CANVAS : bobines et secours', parent: 'fil',
    keywords: ['CANVAS', 'bobine', 'plateau', 'couleur', 'retirer', 'supprimer', 'modifier', 'secours', 'fin de filament', 'recharge automatique', 'auto refill', 'deux CANVAS'],
    html: `
<p>Dans l'onglet <b>Filaments</b>, la rubrique <b>Mes CANVAS</b> affiche une fiche par Centauri Carbon de « Mes imprimantes » ou de Surveiller. Chaque imprimante a donc son propre CANVAS, avec ses 4 bobines.</p>
<ul>
<li><b>CANVAS installé</b> : décochez-le pour une Centauri sans CANVAS. Le multifilament est alors désactivé quand on la choisit dans Modèle 3D.</li>
<li><b>Lire le CANVAS</b> : reprend la matière et la couleur de chaque bobine chargée, ainsi que l'état de la recharge automatique.</li>
<li><b>Modifier</b> une bobine (filament, couleur, nom) : la modification est gardée en mémoire et reste prioritaire sur une nouvelle lecture, ce qui est utile pour une bobine sans puce. <b>Valeurs de l'imprimante</b> annule la modification.</li>
<li><b>Retirer</b> une bobine : elle n'est plus utilisée à l'envoi. Si des objets lui sont affectés, une bobine compatible chargée la remplace (voir ci-dessous), sinon l'envoi est refusé. <b>Remettre</b> la réactive.</li>
</ul>
<p>Dans Modèle 3D, les bobines affichées sont celles du CANVAS de l'imprimante choisie. Une couleur changée dans Modèle 3D est enregistrée dans la fiche de cette imprimante.</p>
<h4>Secours en fin de bobine</h4>
<p>Le réglage <b>Fin de bobine pendant l'impression</b> définit ce qui est « compatible » : même matière (une autre couleur convient), même matière et même couleur, ou pas de secours.</p>
<ul>
<li><b>À l'envoi</b> : si une bobine prévue est vide ou retirée, l'application lit le CANVAS et prend à sa place une bobine compatible chargée. Le journal indique aussi les bobines de secours disponibles pour chaque filament.</li>
<li><b>Pendant l'impression</b> : c'est l'imprimante qui enchaîne seule sur une bobine identique, à condition que la <b>recharge automatique</b> soit activée sur son écran (réglages du CANVAS). Le protocole réseau de la Centauri ne permet pas à l'application de changer de bobine en cours d'impression.</li>
<li><b>Si l'impression se met en pause</b> : Surveiller lit le CANVAS, indique la bobine en cause et les bobines compatibles chargées, et envoie une notification. Choisissez la bobine sur l'écran de l'imprimante, puis touchez <b>Reprendre</b>.</li>
</ul>
${tip('Pour que la recharge automatique de l’imprimante accepte une autre bobine de la même matière, déclarez-la sur l’écran de l’imprimante avec la même matière et la même couleur que la bobine principale.')}`,
  },

  // ===================================================================== 6
  {
    id: 'mon', title: 'Surveiller les imprimantes (Android)', parent: null,
    keywords: ['surveiller', 'surveillance', 'PrintMonitor', 'tableau de bord', 'Android'],
    html: `
<p>L'onglet <b>Surveiller</b> ouvre l'écran natif de surveillance (Android uniquement). Il suit jusqu'à <b>6 imprimantes</b> de toutes les marques prises en charge (Elegoo, Creality, Bambu Lab, Prusa, UltiMaker), avec leurs caméras et leurs prises connectées, entièrement en local (aucun cloud).</p>
<table class="htab">
<tr><th>Imprimante</th><th>Suivi</th><th>Commandes</th><th>Caméra</th></tr>
<tr><td>Centauri Carbon</td><td>SDCP, temps réel</td><td>pause, reprise, arrêt, lumière</td><td>intégrée</td></tr>
<tr><td>Creality OS</td><td>WebSocket 9999, temps réel</td><td>pause, reprise, arrêt, lumière</td><td>intégrée (8080 ou page 8000)</td></tr>
<tr><td>Klipper / Moonraker</td><td>WebSocket 7125, temps réel</td><td>pause, reprise, arrêt</td><td>webcam 8080</td></tr>
<tr><td>Bambu Lab</td><td>MQTT, temps réel</td><td>pause, reprise, arrêt, lumière</td><td>P1/A1 : intégrée ; X1/H2D : écran Caméras</td></tr>
<tr><td>Prusa</td><td>PrusaLink, toutes les 3 s</td><td>pause, reprise, arrêt</td><td>—</td></tr>
<tr><td>UltiMaker</td><td>API locale, toutes les 3 s</td><td>pause, reprise, arrêt, lumière (après appairage)</td><td>intégrée 8080</td></tr>
</table>
<p><b>‹ Retour</b> revient à l'application ; <b>Réglages</b> ouvre la configuration.</p>
${see('mon-dash', 'mon-tapo', 'mon-settings')}`,
  },
  {
    id: 'mon-dash', title: 'Tableau de bord et commandes', parent: 'mon',
    keywords: ['tableau de bord', 'progression', 'températures', 'caméra', 'pause', 'reprendre', 'arrêter', 'lumière', 'fin de filament', 'notifications'],
    html: `
<p>Avec plusieurs imprimantes, un <b>résumé</b> en haut de l'écran donne pour chacune l'état, l'avancement, la couche et l'heure de fin ; toucher une ligne mène à sa carte.</p>
<p>Une carte par imprimante :</p>
<ul>
<li><b>État</b>, fichier en cours, <b>progression</b>, couche en cours sur le total (par ex. <i>couche 2/30</i>), temps écoulé / restant et <b>heure de fin de l'impression complète</b>. Ces valeurs viennent de l'en-tête du G-code : un fichier tranché avec une ancienne version de l'application affiche <i>couche 1/0</i> ; il suffit de le trancher et de l'envoyer à nouveau ;</li>
<li>températures buse, plateau, caisson ;</li>
<li><b>caméra</b> en direct (masquable) ;</li>
<li>boutons <b>Pause</b>, <b>Reprendre</b>, <b>Arrêter l'impression</b> (avec confirmation) ;</li>
<li><b>Lumière interne</b> marche / arrêt ;</li>
<li>indicateur <b>Filament</b> (détecteur de fin de filament).</li>
</ul>
<p><b>Notifications</b> : impression terminée, pause (fin de filament ?), erreur, arrêt, perte de connexion pendant une impression.</p>
${warn('La surveillance à distance ne remplace pas un détecteur de fumée près des imprimantes.')}`,
  },
  {
    id: 'mon-tapo', title: 'Prises connectées et extinction automatique', parent: 'mon',
    keywords: ['Tapo', 'Kasa', 'Shelly', 'Tasmota', 'Sonoff', 'Home Assistant', 'prise', 'P110', 'P115', 'HS110', 'KP115', 'consommation', 'puissance', 'extinction automatique', 'éteindre à la fin', 'couper la prise', 'compatibilité tierce', 'jeton'],
    html: `
<p>Chaque imprimante peut avoir sa prise connectée, choisie dans <i>Surveiller › Réglages › Prise connectée</i> :</p>
<table class="htab">
<tr><th>Prise</th><th>Réglage</th><th>Mesure</th></tr>
<tr><td>TP-Link <b>Tapo</b> (P100, P110, P115…)</td><td>Adresse IP + compte Tapo (une fois pour toutes les prises)</td><td>puissance et consommation du jour (P110/P115)</td></tr>
<tr><td>TP-Link <b>Kasa</b> (HS100, HS103, HS110, KP115…)</td><td>Adresse IP (protocole local, port 9999)</td><td>puissance (HS110, KP115)</td></tr>
<tr><td><b>Shelly</b> (Plug S, Plus Plug S, Gen1 à Gen3)</td><td>Adresse IP ; authentification de la prise désactivée</td><td>puissance</td></tr>
<tr><td><b>Tasmota</b> / Sonoff (Athom, Nous…)</td><td>Adresse IP</td><td>puissance et consommation du jour</td></tr>
<tr><td><b>Home Assistant</b> (toute prise qu'il pilote)</td><td>Entité (<code>switch.prise_imprimante</code>) + adresse de Home Assistant et jeton longue durée (une fois)</td><td>selon la prise</td></tr>
</table>
<ul>
<li>Marche / arrêt de la prise, <b>puissance</b> instantanée et <b>consommation du jour</b> quand la prise les mesure.</li>
<li>Garde-fou : couper une prise alors que la buse est chaude ou qu'une impression tourne demande une confirmation.</li>
<li><b>Extinction automatique</b> (option par imprimante, dans les réglages) : la prise est coupée après <b>chaque</b> impression, dès que la buse est redescendue <b>sous 80 °C</b> (deux mesures de suite).</li>
<li><b>Éteindre à la fin de l'impression</b> (interrupteur sur la carte de l'imprimante) : même coupure, pour l'impression en cours seulement. Il s'arme aussi avec la case <i>Éteindre l'imprimante à la fin</i> au moment de l'envoi, dans les onglets Relief SVG et Modèle 3D.</li>
<li>Une impression <b>annulée</b> ne coupe pas la prise. Si la prise ne répond pas, une notification demande d'éteindre à la main. La surveillance reste active écran éteint jusqu'à la coupure.</li>
</ul>
${tip('Tapo : dans l’appli Tapo, Moi › Services tiers › Compatibilité tierce → activer. Sans cette option, les firmwares récents refusent les connexions locales. Kasa récentes (protocole KLAP) : choisir « Tapo ». Home Assistant : Profil › Sécurité › Jetons d’accès longue durée.')}`,
  },
  {
    id: 'mon-cam', title: 'Caméras (Tapo, RTSP/ONVIF, MJPEG, Bambu Lab)', parent: 'mon',
    keywords: ['caméra', 'Tapo', 'C210', 'C210P2', 'RTSP', 'ONVIF', 'MJPEG', 'Bambu', 'Reolink', 'Hikvision', 'position', 'orientation', 'preset', 'vidéo'],
    html: `
<p>L'onglet <b>Caméras</b> (Android) affiche jusqu'à <b>4 caméras</b> en direct, en local ou à distance par le VPN. Type de chaque caméra :</p>
<table class="htab">
<tr><th>Type</th><th>Réglage</th><th>Orientation</th></tr>
<tr><td><b>Tapo</b> (C210, C200…)</td><td>Adresse IP + compte de la caméra</td><td>oui (C210)</td></tr>
<tr><td><b>RTSP / ONVIF</b> (toutes marques)</td><td>Adresse <code>rtsp://…</code> du fabricant, identifiant et mot de passe ; port ONVIF (souvent 80, 8000 ou 8899) pour une caméra motorisée</td><td>oui si la caméra a l'ONVIF PTZ</td></tr>
<tr><td><b>MJPEG</b></td><td>Adresse <code>http://…</code> du flux ou d'une image</td><td>—</td></tr>
<tr><td><b>Bambu Lab</b></td><td>Adresse IP et code d'accès de l'imprimante (mode LAN). P1S, P1P, A1, A1 mini : caméra JPEG ; X1C, X1E, H2D : flux RTSPS (expérimental)</td><td>—</td></tr>
</table>
<h4>Préparer une caméra Tapo</h4>
<ol>
<li>Dans l'appli Tapo, ouvrez la caméra puis <b>Paramètres › Paramètres avancés › Compte de la caméra</b>. Créez un identifiant et un mot de passe : ils sont différents de votre compte TP-Link.</li>
<li>Dans la box, donnez une <b>adresse IP fixe</b> à la caméra.</li>
</ol>
<h4>Configurer</h4>
<p>Dans <b>Caméras › Configurer</b>, pour chacun des 4 emplacements, choisissez le type puis saisissez un nom et les champs demandés (pour une Tapo : adresse IP, identifiant et mot de passe du compte de la caméra). <b>Tester</b> vérifie la connexion. Le réglage <b>Haute définition</b> utilise le flux 1 (2K) ; désactivé, l'appli prend le flux 2, plus léger, conseillé à distance.</p>
<h4>Visualiser et orienter</h4>
<ul>
<li>Chaque caméra s'affiche dans une carte. <b>Agrandir</b> n'affiche qu'elle, et <b>HD/SD</b> change la qualité.</li>
<li>Les flèches ▲ ▼ ◀ ▶ orientent la caméra motorisée (C210, caméra ONVIF PTZ) par petits pas.</li>
<li><b>Mémoriser la position</b> enregistre l'orientation actuelle sous un nom, par exemple « Imprimante 1 ». Toucher ce nom ramène la caméra à cette position ; un appui long la supprime. Les positions sont enregistrées dans la caméra, comme celles de l'appli Tapo, qui apparaissent aussi ici.</li>
</ul>
${tip('Pas d’image : vérifiez l’adresse IP et le compte de la caméra (pas le compte TP-Link). Les caméras Tapo n’acceptent qu’un petit nombre de spectateurs en local à la fois : fermez l’image dans l’appli Tapo si besoin.')}`,
  },
  {
    id: 'mon-settings', title: 'Réglages de la surveillance', parent: 'mon',
    keywords: ['réglages', 'nom affiché', 'adresse IP', 'URL caméra', 'e-mail', 'mot de passe', 'arrière-plan', 'batterie'],
    html: `
<table class="htab">
<tr><th>Réglage</th><th>Rôle</th></tr>
<tr><td>Modèle</td><td>Modèle de l'imprimante, toutes marques (6 emplacements). Une imprimante lancée depuis l'application est ajoutée automatiquement avec son modèle et ses identifiants.</td></tr>
<tr><td>Nom affiché</td><td>Distinguer les imprimantes (« atelier », « bureau »…) dans le tableau de bord et les notifications.</td></tr>
<tr><td>Adresse IP de l'imprimante</td><td>Laisser vide pour masquer l'imprimante.</td></tr>
<tr><td>Identifiants</td><td>Bambu Lab : n° de série et code d'accès. Prusa : utilisateur et mot de passe PrusaLink ou clé API. UltiMaker : repris de l'appairage fait dans l'application.</td></tr>
<tr><td>Prise connectée</td><td>Type (Tapo, Kasa, Shelly, Tasmota, Home Assistant) et adresse IP, ou entité Home Assistant.</td></tr>
<tr><td>Extinction automatique</td><td>Voir <a href="#mon-tapo" data-topic="mon-tapo">@@mon-tapo@@</a>.</td></tr>
<tr><td>URL caméra</td><td>À remplir seulement si l'adresse par défaut ne fonctionne pas (ex. K1 rootée : <code>http://IP:4408/webcam/?action=stream</code>).</td></tr>
<tr><td>E-mail / mot de passe Tapo</td><td>Identifiants du compte Tapo, gardés sur le téléphone uniquement (chiffrés).</td></tr>
<tr><td>Home Assistant</td><td>Adresse (ex. <code>http://192.168.1.10:8123</code>) et jeton d'accès longue durée, pour les prises Home Assistant.</td></tr>
<tr><td>Surveillance en arrière-plan</td><td>Pendant une impression lancée depuis l'application (ou vue en cours dans Surveiller), garde la liaison avec l'imprimante écran éteint pour les alertes et l'extinction automatique. Une notification « SVG2Print : impression en cours » l'indique ; elle s'arrête seule à la fin de l'impression et après l'extinction. Elle reste toujours active, même désactivée, quand une coupure de prise est prévue, pour que l'extinction se fasse. Application quittée sans impression en cours : plus aucune connexion aux imprimantes.</td></tr>
</table>
${tip('Pour les alertes écran éteint : Paramètres Android › Applis › SVG2Print › Batterie → Non restreinte.')}`,
  },

  // ===================================================================== 7
  {
    id: 'net', title: 'Réseau et accès à distance', parent: null,
    keywords: ['réseau', 'Livebox', 'box', 'Wi-Fi', 'VPN'],
    html: `
<p>Les imprimantes et les prises se pilotent sur le <b>réseau local</b>. Deux réglages rendent l'ensemble fiable : des <b>adresses IP fixes</b>, et un <b>VPN</b> pour y accéder hors de la maison.</p>
${see('net-ip', 'net-remote')}`,
  },
  {
    id: 'net-ip', title: 'Adresses IP fixes (Livebox 5)', parent: 'net',
    keywords: ['IP fixe', 'bail statique', 'DHCP', 'Livebox', 'adresse MAC', 'plan d’adressage'],
    html: `
<p>Sans IP fixe, une imprimante peut changer d'adresse après un redémarrage et l'application ne la retrouve plus.</p>
<ol>
<li>Ouvrir <code>http://192.168.1.1</code> ; identifiant <code>admin</code>, mot de passe par défaut : les 8 premiers caractères de la clé Wi-Fi.</li>
<li><i>Paramètres avancés › Réseau › DHCP</i> : ajouter un <b>bail statique</b> pour chaque appareil.</li>
<li>Redémarrer chaque appareil et vérifier l'adresse sur son écran.</li>
</ol>
<table class="htab">
<tr><th>Appareil</th><th>IP conseillée</th></tr>
<tr><td>Raspberry Pi / NAS (VPN)</td><td>192.168.1.10</td></tr>
<tr><td>Centauri Carbon n° 1 / sa prise</td><td>192.168.1.50 / .52</td></tr>
<tr><td>Creality K1 / sa prise</td><td>192.168.1.51 / .53</td></tr>
<tr><td>Centauri Carbon n° 2 / sa prise</td><td>192.168.1.54 / .55</td></tr>
</table>`,
  },
  {
    id: 'net-remote', title: 'Accès depuis l’extérieur (VPN)', parent: 'net',
    keywords: ['VPN', 'Tailscale', 'WireGuard', 'à distance', '4G', 'NAT', 'sécurité', 'DynDNS'],
    html: `
${warn('Ne jamais ouvrir dans la box (NAT/PAT, DMZ) les ports des imprimantes ou des prises (80, 3030, 3031, 7125, 8080, 9999) : n’importe qui pourrait lancer ou modifier une impression.')}
<p>La bonne méthode est un <b>VPN</b> : le téléphone rejoint le réseau de la maison et l'application garde les mêmes adresses 192.168.1.x. Il faut un petit appareil toujours allumé (Raspberry Pi, NAS ou PC).</p>
<table class="htab">
<tr><th>Solution</th><th>Avantages</th><th>À faire</th></tr>
<tr><td><b>Tailscale</b> (recommandé)</td><td>Gratuit, chiffré, rien à ouvrir sur la box</td><td>Installer Tailscale sur le Pi avec la route 192.168.1.0/24, approuver la route dans la console, installer Tailscale sur le téléphone.</td></tr>
<tr><td><b>WireGuard</b> (PiVPN)</td><td>Indépendant de tout service</td><td>Règle NAT UDP 51820 vers le Pi, nom DynDNS, profil importé par QR code.</td></tr>
</table>
<p>Test : couper le Wi-Fi, rester en 4G/5G, ouvrir l'application. La procédure complète est dans <code>docs/GUIDE-surveillance.md</code>.</p>`,
  },

  // ===================================================================== 8
  {
    id: 'trouble', title: 'Dépannage', parent: null,
    keywords: ['dépannage', 'problème', 'erreur', 'ne fonctionne pas'],
    html: `
<table class="htab">
<tr><th>Symptôme</th><th>Cause probable / solution</th></tr>
<tr><td>« Impossible de joindre l'imprimante »</td><td>Vérifier l'IP et que l'appareil est sur le même réseau (ou VPN actif).</td></tr>
<tr><td>Centauri « Hors ligne » ou WebSocket refusé</td><td>Elle accepte 5 connexions au plus : fermer Home Assistant, ElegooSlicer… Un refus immédiat sur le port 3030 peut aussi signaler une Centauri Carbon 2, pas encore prise en charge.</td></tr>
<tr><td>« L'imprimante n'a pas transmis son identifiant »</td><td>Saisir l'identifiant carte mère (menu réseau de l'imprimante) ou utiliser <i>Rechercher</i>.</td></tr>
<tr><td>Démarrage refusé : imprimante occupée</td><td>Une impression est en cours ou un message attend sur l'écran.</td></tr>
<tr><td>K1 : « Moonraker refuse l'accès »</td><td>Authentification activée sur Moonraker : l'autoriser pour le réseau local.</td></tr>
<tr><td>« Les objets dépassent du plateau »</td><td><i>Placer automatiquement</i>, réduire l'échelle ou retirer un objet.</td></tr>
<tr><td>« Pas de place pour la tour de purge »</td><td>Libérer le coin arrière ; sinon la purge se fait seulement par le CANVAS.</td></tr>
<tr><td>« Le TPU ne passe pas dans le CANVAS »</td><td>Imprimer le TPU seul, en bobine directe, sans multicolore.</td></tr>
<tr><td>Aperçu 3D indisponible (WebGL)</td><td>Appareil trop ancien : le tranchage et l'envoi restent possibles.</td></tr>
<tr><td>Vectorisation : le fond devient du trait</td><td>Cocher <i>Traits clairs sur fond sombre</i> ou régler le seuil.</td></tr>
<tr><td>Caméra Centauri noire</td><td>Un seul flux possible : fermer la caméra dans ElegooSlicer / l'appli Elegoo.</td></tr>
<tr><td>Caméra K1 injoignable après mise à jour</td><td>Les firmwares récents ne diffusent plus le MJPEG 8080 : réappliquer le correctif <code>S59mjpg_streamer</code> (K1 rootée, voir le guide de surveillance).</td></tr>
<tr><td>Impression lancée avec le mauvais filament (CANVAS)</td><td>Cocher <i>Multifilament CANVAS</i> (Modèle 3D) ou <i>Plaque et motif de couleurs différentes</i> (Relief SVG) et choisir l'emplacement : sinon la Centauri prend le dernier filament utilisé.</td></tr>
<tr><td>« L'emplacement N du CANVAS est vide »</td><td>Charger le filament dans cet emplacement, ou choisir un autre emplacement pour l'objet.</td></tr>
<tr><td>Prise Tapo « HTTP 403 »</td><td>Activer <i>Compatibilité tierce</i> dans l'appli Tapo.</td></tr>
<tr><td>Bambu Lab : « code d’accès refusé » ou pas de réponse au port 8883</td><td>Activer le <i>mode LAN</i> et le <i>mode développeur</i> sur l'imprimante, recopier le code d'accès affiché (il change si le mode LAN est désactivé puis réactivé).</td></tr>
<tr><td>Prusa : « accès refusé »</td><td>Utilisateur « maker » et mot de passe PrusaLink de l'écran de l'imprimante (pas celui de Prusa Connect), ou une clé API.</td></tr>
<tr><td>UltiMaker : « appairez l’imprimante »</td><td>Toucher <i>Appairer</i> puis accepter la demande sur l'écran de l'imprimante dans les 2 minutes.</td></tr>
<tr><td>Creality : « connexion impossible au port 9999 »</td><td>Firmware d'origine requis ; sur une imprimante rootée, saisir le port Moonraker (7125 ou 4408).</td></tr>
<tr><td>Prise Shelly « accès refusé »</td><td>Désactiver l'authentification de la prise dans son interface web.</td></tr>
<tr><td>Pas d'alerte écran éteint</td><td>Batterie « Non restreinte », surveillance en arrière-plan activée, notifications autorisées.</td></tr>
<tr><td>Mise à jour Android impossible</td><td>Seulement depuis une très ancienne version signée autrement : désinstaller une fois, puis réinstaller.</td></tr>
</table>`,
  },

  // ===================================================================== 9
  {
    id: 'glossary', title: 'Glossaire', parent: null,
    keywords: ['glossaire', 'définitions', 'vocabulaire'],
    html: `
<dl class="hgloss">
<dt>CANVAS</dt><dd>Système multicolore 4 emplacements d'Elegoo pour la Centauri Carbon.</dd>
<dt>CuraEngine</dt><dd>Moteur de tranchage du logiciel Cura, utilisé ici en WebAssembly pour l'onglet Modèle 3D.</dd>
<dt>Débit volumique</dt><dd>Quantité de plastique fondu par seconde (mm³/s) ; limite la vitesse réellement possible.</dd>
<dt>G-code</dt><dd>Fichier d'instructions exécuté par l'imprimante (déplacements, températures…).</dd>
<dt>Gyroïde</dt><dd>Motif de remplissage ondulé, résistant dans toutes les directions.</dd>
<dt>Jupe / bordure (brim)</dt><dd>Boucle autour de la pièce / collerette collée à la pièce pour l'aider à tenir au plateau.</dd>
<dt>Klipper</dt><dd>Micrologiciel des Centauri Carbon et K1.</dd>
<dt>Ligne centrale</dt><dd>Vectorisation qui garde le milieu de chaque trait (squelette).</dd>
<dt>Moonraker</dt><dd>Interface réseau de Klipper utilisée pour envoyer les fichiers à la K1.</dd>
<dt>Parois</dt><dd>Contours successifs de chaque couche ; elles portent l'essentiel des efforts.</dd>
<dt>PEI</dt><dd>Revêtement du plateau, sur lequel le plastique adhère à chaud.</dd>
<dt>Purge / tour de purge</dt><dd>Plastique expulsé à chaque changement de couleur pour nettoyer la buse ; petite tour qui stabilise le débit.</dd>
<dt>SDCP</dt><dd>Protocole réseau des imprimantes Elegoo (WebSocket port 3030).</dd>
<dt>Surplomb</dt><dd>Partie d'une pièce qui « déborde » au-dessus du vide et nécessite un support.</dd>
<dt>SVG</dt><dd>Format de dessin vectoriel (tracés, formes) indépendant de la résolution.</dd>
<dt>Tranchage</dt><dd>Découpage du modèle en couches et calcul des trajets de la buse.</dd>
<dt>VPN</dt><dd>Tunnel chiffré qui relie le téléphone au réseau de la maison.</dd>
</dl>`,
  },
  {
    id: 'about', title: 'À propos et licences', parent: null,
    keywords: ['à propos', 'version', 'licence', 'AGPL', 'CuraEngine', 'three.js', 'Clipper', 'sources', 'GitHub'],
    html: `
<p><b>SVG2Print</b> réunit trois projets : <i>Trait Fin</i> (vectorisation), <i>SVG2Print</i> (relief SVG et tranchage 3D) et <i>PrintMonitor</i> (surveillance Android). Code source : dépôt GitHub <code>DevAppDec91/SVG-print</code>.</p>
<table class="htab">
<tr><th>Composant</th><th>Licence</th></tr>
<tr><td>CuraEngine (paquet <code>cura-wasm</code>)</td><td>AGPL-3.0</td></tr>
<tr><td>three.js (vue 3D)</td><td>MIT</td></tr>
<tr><td>Clipper (géométrie 2D)</td><td>Boost</td></tr>
<tr><td>Capacitor (Android), Electron (Windows)</td><td>MIT</td></tr>
<tr><td>fflate (lecture 3MF), esbuild</td><td>MIT</td></tr>
</table>
<p>Les G-code de début et de fin, ainsi que le changement de filament CANVAS (<code>M6211</code>), reprennent les profils officiels ElegooSlicer / OrcaSlicer. Le guide PDF (<b>SVG2Print-Guide.pdf</b>, dans la page <a href="https://github.com/DevAppDec91/SVG-print/releases/tag/latest" target="_blank" rel="noopener">Releases</a> du dépôt) reprend le contenu de cette aide, avec un sommaire paginé.</p>`,
  },
];

// Remplace les renvois @@id@@ par le titre du sujet
const byId = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
for (const t of TOPICS) t.html = t.html.replace(/@@([a-z0-9-]+)@@/g, (_, id) => (byId[id] ? byId[id].title : id));

// Aide contextuelle : identifiant d'étape → sujet
export const CONTEXT = {
  vector: 'vec', print: 'svg', model: 'm3', filaments: 'fil', calib: 'calib',
  'svg-1': 'svg-file', 'svg-2': 'first-connect', 'svg-3': 'svg-pattern', 'svg-4': 'svg-filament', 'svg-5': 'svg-slice',
  'm3-1': 'm3-open', 'm3-2': 'm3-orient', 'm3-3': 'm3-canvas', 'm3-4': 'm3-quality', 'm3-5': 'm3-slice',
};
