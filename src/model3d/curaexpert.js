// Réglages experts, sur le modèle des catégories de Cura 5 (Qualité, Parois, Dessus/dessous, Remplissage, Vitesse,
// Déplacement, Supports, Adhérence, Ponts, Modes spéciaux, Expérimental).
// Seuls les réglages connus du CuraEngine embarqué (définitions « setting_version 16 ») sont proposés ;
// test/curaexpert.cjs vérifie chaque clé et chaque valeur de liste.
// Champ : { k: clé Cura, l: libellé, t: 'n' (nombre) | 'b' (oui/non) | 'e' (liste), u: unité, min, max, o: options, h: aide }
// Une valeur vide = automatique (réglage calculé par l'application, sinon valeur par défaut de Cura).

const B = (k, l, h) => ({ k, l, t: 'b', h });
const N = (k, l, u, min, max, h) => ({ k, l, t: 'n', u, min, max, h });
const E = (k, l, o, h) => ({ k, l, t: 'e', o, h });

const SEAM_POS = { back: 'Arrière', backleft: 'Arrière gauche', backright: 'Arrière droite', left: 'Gauche', right: 'Droite', frontleft: 'Avant gauche', front: 'Avant', frontright: 'Avant droite' };
const SKIN_PATTERNS = { lines: 'Lignes', concentric: 'Concentrique', zigzag: 'Zigzag' };
const SUPPORT_PATTERNS = { lines: 'Lignes', grid: 'Grille', triangles: 'Triangles', concentric: 'Concentrique', zigzag: 'Zigzag', cross: 'Croix', gyroid: 'Gyroïde' };
const IFACE_PATTERNS = { lines: 'Lignes', grid: 'Grille', triangles: 'Triangles', concentric: 'Concentrique', zigzag: 'Zigzag' };

/** Réglages d'impression experts (onglet Modèle 3D), appliqués à toute la pièce. */
export const PRINT_EXPERT = [
  { id: 'quality', label: 'Qualité', fields: [
    N('layer_height_0', 'Hauteur de la 1re couche', 'mm', 0.1, 0.4),
    N('line_width', 'Largeur de ligne', 'mm', 0.2, 1),
    N('wall_line_width_0', 'Largeur de la paroi externe', 'mm', 0.2, 1),
    N('wall_line_width_x', 'Largeur des parois internes', 'mm', 0.2, 1),
    N('skin_line_width', 'Largeur dessus / dessous', 'mm', 0.2, 1),
    N('infill_line_width', 'Largeur du remplissage', 'mm', 0.2, 1),
    N('support_line_width', 'Largeur des supports', 'mm', 0.2, 1),
    B('adaptive_layer_height_enabled', 'Couches adaptatives', 'Couches plus fines sur les pentes douces, plus épaisses ailleurs'),
    N('adaptive_layer_height_variation', 'Variation max des couches adaptatives', 'mm', 0.01, 0.2),
  ] },
  { id: 'walls', label: 'Parois', fields: [
    B('outer_inset_first', 'Paroi externe en premier', 'Meilleure précision des cotes, surplombs plus délicats'),
    B('alternate_extra_perimeter', 'Paroi supplémentaire une couche sur deux', 'Croise les parois pour plus de solidité'),
    B('fill_outline_gaps', 'Remplir les petits espaces entre parois'),
    B('optimize_wall_printing_order', 'Optimiser l’ordre des parois', 'Moins de déplacements et de rétractions'),
    N('wall_0_wipe_dist', 'Essuyage en fin de paroi externe', 'mm', 0, 2),
    E('z_seam_type', 'Alignement de la jointure Z', { back: 'Position choisie', shortest: 'Au plus court', random: 'Aléatoire', sharpest_corner: 'Coin le plus marqué' }),
    E('z_seam_position', 'Position de la jointure', SEAM_POS, 'Avec « Position choisie »'),
    E('z_seam_corner', 'Préférence de coin', { z_seam_corner_none: 'Aucune', z_seam_corner_inner: 'Cacher dans les coins rentrants', z_seam_corner_outer: 'Montrer sur les coins saillants', z_seam_corner_any: 'Cacher ou montrer', z_seam_corner_weighted: 'Pondérée' }),
    N('xy_offset', 'Expansion horizontale', 'mm', -1, 1, 'Négatif : pièce plus petite'),
    N('xy_offset_layer_0', 'Compensation patte d’éléphant (1re couche)', 'mm', -1, 0.5, 'Négatif : rentre la 1re couche'),
    N('hole_xy_offset', 'Expansion des trous', 'mm', -1, 1, 'Positif : trous plus grands'),
    N('wall_overhang_angle', 'Angle des parois en surplomb', '°', 0, 90),
    N('wall_overhang_speed_factor', 'Vitesse des parois en surplomb', '%', 10, 100),
  ] },
  { id: 'topbottom', label: 'Dessus / dessous', fields: [
    N('roofing_layer_count', 'Couches de surface supérieure', '', 0, 5, 'Dernières couches du dessus, plus soignées'),
    E('top_bottom_pattern', 'Motif dessus / dessous', SKIN_PATTERNS),
    E('top_bottom_pattern_0', 'Motif de la 1re couche', SKIN_PATTERNS),
    N('skin_overlap', 'Chevauchement avec les parois', '%', 0, 50),
    N('skin_edge_support_layers', 'Couches de soutien des bords du dessus', '', 0, 5),
    B('ironing_enabled', 'Lissage (ironing)', 'La buse repasse sur le dessus pour le rendre lisse'),
    B('ironing_only_highest_layer', 'Lisser seulement la couche la plus haute'),
    E('ironing_pattern', 'Motif de lissage', { concentric: 'Concentrique', zigzag: 'Zigzag' }),
    N('ironing_line_spacing', 'Écart des lignes de lissage', 'mm', 0.05, 1),
    N('ironing_flow', 'Débit de lissage', '%', 0, 50),
    N('ironing_inset', 'Retrait du lissage', 'mm', 0, 2),
    N('speed_ironing', 'Vitesse de lissage', 'mm/s', 5, 200),
  ] },
  { id: 'infill', label: 'Remplissage', fields: [
    N('infill_wall_line_count', 'Parois autour du remplissage', '', 0, 3),
    N('gradual_infill_steps', 'Paliers de remplissage progressif', '', 0, 5, 'Remplissage plus dense en haut de la pièce'),
    N('gradual_infill_step_height', 'Hauteur des paliers', 'mm', 0.5, 20),
    N('infill_sparse_thickness', 'Épaisseur des couches de remplissage', 'mm', 0.08, 0.6, 'Multiple de la hauteur de couche'),
    B('infill_before_walls', 'Remplissage avant les parois'),
    B('zig_zaggify_infill', 'Relier les lignes de remplissage'),
    B('connect_infill_polygons', 'Relier les polygones de remplissage'),
    N('infill_overlap', 'Chevauchement avec les parois', '%', 0, 50),
    N('min_infill_area', 'Surface min de remplissage', 'mm²', 0, 50),
    B('infill_support_enabled', 'Remplissage seulement sous les surfaces', 'Économise la matière : remplissage uniquement là où il soutient le dessus'),
    B('infill_randomize_start_location', 'Départ du remplissage aléatoire'),
  ] },
  { id: 'speed', label: 'Vitesse et accélérations', fields: [
    N('speed_slowdown_layers', 'Couches de démarrage plus lentes', '', 0, 10),
    N('small_feature_max_length', 'Taille des petits détails', 'mm', 0, 50),
    N('small_feature_speed_factor', 'Vitesse des petits détails', '%', 10, 100),
    B('acceleration_enabled', 'Régler les accélérations'),
    N('acceleration_print', 'Accélération d’impression', 'mm/s²', 100, 30000),
    N('acceleration_wall_0', 'Accélération paroi externe', 'mm/s²', 100, 30000),
    N('acceleration_travel', 'Accélération des déplacements', 'mm/s²', 100, 30000),
    N('acceleration_layer_0', 'Accélération 1re couche', 'mm/s²', 100, 30000),
    B('jerk_enabled', 'Régler le jerk'),
    N('jerk_print', 'Jerk d’impression', 'mm/s', 1, 50),
  ] },
  { id: 'travel', label: 'Déplacements', fields: [
    E('retraction_combing', 'Mode de détour (combing)', { off: 'Désactivé', all: 'Partout', noskin: 'Pas sur les surfaces', infill: 'Dans le remplissage' }),
    N('retraction_combing_max_distance', 'Distance max de détour sans rétraction', 'mm', 0, 100),
    B('travel_avoid_other_parts', 'Éviter les pièces imprimées'),
    B('travel_avoid_supports', 'Éviter les supports'),
    N('travel_avoid_distance', 'Distance d’évitement', 'mm', 0.1, 5),
    B('retract_at_layer_change', 'Rétracter à chaque changement de couche'),
    B('travel_retract_before_outer_wall', 'Rétracter avant la paroi externe'),
    B('retraction_hop_only_when_collides', 'Levée Z seulement au-dessus des pièces'),
  ] },
  { id: 'support', label: 'Supports', fields: [
    E('support_pattern', 'Motif des supports', SUPPORT_PATTERNS),
    N('support_infill_rate', 'Densité des supports', '%', 0, 100),
    N('support_wall_count', 'Parois des supports', '', 0, 3),
    N('support_top_distance', 'Écart au-dessus du support', 'mm', 0, 1),
    N('support_bottom_distance', 'Écart sous le support (posé sur la pièce)', 'mm', 0, 1),
    N('support_xy_distance', 'Écart horizontal', 'mm', 0, 3),
    N('support_xy_distance_overhang', 'Écart horizontal minimal sous les surplombs', 'mm', 0, 3),
    N('support_offset', 'Expansion horizontale des supports', 'mm', -2, 5),
    N('support_join_distance', 'Distance de jonction', 'mm', 0, 10),
    N('minimum_support_area', 'Surface min de support', 'mm²', 0, 50),
    B('support_conical_enabled', 'Supports coniques', 'Plus étroits à la base : moins de contact avec la pièce'),
    N('support_conical_angle', 'Angle des supports coniques', '°', -90, 90),
    B('support_interface_enable', 'Interface de support'),
    B('support_roof_enable', 'Toit de support (sous la pièce)'),
    B('support_bottom_enable', 'Semelle de support (sur la pièce)'),
    N('support_roof_height', 'Épaisseur du toit', 'mm', 0, 3),
    N('support_bottom_height', 'Épaisseur de la semelle', 'mm', 0, 3),
    N('support_roof_density', 'Densité du toit', '%', 0, 100),
    N('support_bottom_density', 'Densité de la semelle', '%', 0, 100),
    E('support_roof_pattern', 'Motif du toit', IFACE_PATTERNS),
    E('support_bottom_pattern', 'Motif de la semelle', IFACE_PATTERNS),
    B('support_brim_enable', 'Bordure des supports'),
    N('support_brim_width', 'Largeur de la bordure des supports', 'mm', 0, 10),
    N('support_tree_angle', 'Arbres : angle des branches', '°', 0, 85),
    N('support_tree_branch_diameter', 'Arbres : diamètre des branches', 'mm', 1, 10),
    N('support_tree_branch_diameter_angle', 'Arbres : élargissement du tronc', '°', 0, 15),
    N('support_tree_branch_distance', 'Arbres : écart entre branches', 'mm', 0.5, 10),
    N('support_tree_collision_resolution', 'Arbres : précision d’évitement', 'mm', 0.1, 2),
  ] },
  { id: 'adhesion', label: 'Adhérence', fields: [
    N('skirt_line_count', 'Lignes de jupe', '', 1, 10),
    N('skirt_gap', 'Écart de la jupe', 'mm', 0, 20),
    N('skirt_brim_minimal_length', 'Longueur min jupe / bordure', 'mm', 0, 1000),
    N('brim_width', 'Largeur de bordure', 'mm', 1, 30),
    N('brim_line_count', 'Lignes de bordure', '', 1, 60),
    N('brim_gap', 'Écart bordure / pièce', 'mm', 0, 1, 'Un petit écart facilite le détachement'),
    B('brim_outside_only', 'Bordure à l’extérieur seulement'),
  ] },
  { id: 'bridge', label: 'Ponts', fields: [
    B('bridge_settings_enabled', 'Réglages des ponts'),
    N('bridge_wall_min_length', 'Longueur min d’un pont', 'mm', 0, 20),
    N('bridge_wall_speed', 'Vitesse des parois de pont', 'mm/s', 5, 100),
    N('bridge_skin_speed', 'Vitesse des surfaces de pont', 'mm/s', 5, 100),
    N('bridge_wall_material_flow', 'Débit des parois de pont', '%', 30, 150),
    N('bridge_skin_material_flow', 'Débit des surfaces de pont', '%', 30, 150),
    N('bridge_skin_density', 'Densité des surfaces de pont', '%', 20, 100),
    N('bridge_fan_speed', 'Ventilateur sur les ponts', '%', 0, 100),
    B('bridge_enable_more_layers', 'Couches de pont supplémentaires'),
  ] },
  { id: 'special', label: 'Modes spéciaux', fields: [
    B('magic_spiralize', 'Mode vase (contour en spirale)', 'Une seule paroi qui monte en continu, sans dessus'),
    E('print_sequence', 'Ordre d’impression', { all_at_once: 'Toutes les pièces ensemble', one_at_a_time: 'Une pièce après l’autre' }, 'Une après l’autre : pièces basses et espacées'),
    E('magic_mesh_surface_mode', 'Mode surface', { normal: 'Normal', surface: 'Surface seule', both: 'Les deux' }),
  ] },
  { id: 'experimental', label: 'Expérimental', fields: [
    B('conical_overhang_enabled', 'Rendre les surplombs imprimables', 'Élargit la pièce en cône sous les surplombs pour se passer de supports'),
    N('conical_overhang_angle', 'Angle max des surplombs', '°', 0, 89),
    B('magic_fuzzy_skin_enabled', 'Surface texturée (fuzzy skin)'),
    N('magic_fuzzy_skin_thickness', 'Épaisseur de la texture', 'mm', 0.05, 2),
    N('magic_fuzzy_skin_point_dist', 'Écart des points de texture', 'mm', 0.1, 5),
    N('small_hole_max_size', 'Diamètre des petits trous', 'mm', 0, 10, 'Trous imprimés plus lentement en dessous de ce diamètre'),
    E('slicing_tolerance', 'Tolérance de découpe', { middle: 'Milieu', exclusive: 'Exclusive', inclusive: 'Inclusive' }),
    N('meshfix_maximum_resolution', 'Résolution max', 'mm', 0.01, 2),
  ] },
];

/** Réglages experts propres à un filament (onglet Filaments, mode expert), appliqués à son extrudeur. */
export const FILAMENT_EXPERT = [
  { id: 'ftemp', label: 'Températures (avancé)', fields: [
    N('material_standby_temperature', 'Température d’attente', '°C', 0, 320, 'Buse au repos entre deux changements de filament'),
    N('build_volume_temperature', 'Température du caisson', '°C', 0, 80),
  ] },
  { id: 'fflow', label: 'Débit par élément', fields: [
    N('wall_0_material_flow', 'Paroi externe', '%', 50, 150),
    N('wall_x_material_flow', 'Parois internes', '%', 50, 150),
    N('skin_material_flow', 'Dessus / dessous', '%', 50, 150),
    N('infill_material_flow', 'Remplissage', '%', 50, 150),
    N('support_material_flow', 'Supports', '%', 50, 150),
    N('prime_tower_flow', 'Tour de purge', '%', 50, 150),
  ] },
  { id: 'fspeed', label: 'Vitesses (avancé)', fields: [
    N('speed_roofing', 'Surface supérieure', 'mm/s', 5, 600),
    N('speed_support_interface', 'Interface de support', 'mm/s', 5, 600),
    N('speed_prime_tower', 'Tour de purge', 'mm/s', 5, 600),
    N('speed_travel_layer_0', 'Déplacements, 1re couche', 'mm/s', 20, 800),
    N('skirt_brim_speed', 'Jupe / bordure', 'mm/s', 5, 300),
  ] },
  { id: 'fretract', label: 'Rétraction (avancé)', fields: [
    N('retraction_prime_speed', 'Vitesse de ré-amorçage', 'mm/s', 5, 100),
    N('retraction_extra_prime_amount', 'Amorçage supplémentaire', 'mm³', 0, 2),
    N('retraction_min_travel', 'Déplacement min avant rétraction', 'mm', 0, 10),
    N('retraction_count_max', 'Rétractions max par fenêtre', '', 1, 100),
    N('retraction_extrusion_window', 'Fenêtre de rétraction', 'mm', 0, 20),
    B('coasting_enable', 'Roue libre (coasting)', 'Coupe l’extrusion juste avant la fin des lignes : moins de bavures'),
    N('coasting_volume', 'Volume de roue libre', 'mm³', 0, 1),
    N('coasting_speed', 'Vitesse en roue libre', '%', 10, 100),
  ] },
  { id: 'fcool', label: 'Refroidissement (avancé)', fields: [
    N('cool_fan_speed_0', 'Ventilateur, 1re couche', '%', 0, 100),
    N('cool_min_layer_time', 'Durée min d’une couche', 's', 0, 60),
    N('cool_min_layer_time_fan_speed_max', 'Ventilateur max en dessous de', 's', 0, 60),
    N('cool_min_speed', 'Vitesse min (couches courtes)', 'mm/s', 1, 100),
    B('cool_lift_head', 'Relever la tête si la couche est trop courte'),
  ] },
];

export const ALL_FIELDS = [...PRINT_EXPERT, ...FILAMENT_EXPERT].flatMap((g) => g.fields);

/** Garde les valeurs renseignées et valides ; tout le reste reste automatique. */
export function cleanExpert(obj) {
  const out = {};
  const byKey = Object.fromEntries(ALL_FIELDS.map((f) => [f.k, f]));
  for (const [k, v] of Object.entries(obj || {})) {
    const f = byKey[k];
    if (!f || v === '' || v == null) continue;
    if (f.t === 'b') out[k] = v === true || v === 'true';
    else if (f.t === 'e') { if (v in f.o) out[k] = v; }
    else if (Number.isFinite(+v)) out[k] = Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, +v));
  }
  return out;
}

/** Valeurs automatiques (celles qu'envoie l'application à CuraEngine), lues dans la ligne de commande. */
export function autoValues(command) {
  if (typeof command === 'string') command = command.split(' ');
  const g = {}, e0 = {};
  let target = g;
  for (let i = 0; i < command.length; i++) {
    if (command[i] === '-e0') target = e0;
    else if (/^-e\d+$/.test(command[i])) target = null;
    else if (command[i] === '-s' && target) { const s = command[++i]; const j = s.indexOf('='); target[s.slice(0, j)] = s.slice(j + 1); }
  }
  return { ...g, ...e0 };
}
