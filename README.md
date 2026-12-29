# Paraguay: Ciudad Sin Ley — Asunción
Juego 3D de mundo abierto directamente en el navegador (Three.js / WebGL).

## Dirección de arte y mapa
- Cámara de tercera persona y protagonista visible.
- Ampliación del escenario con hitos estilizados inspirados en el Centro Histórico: Palacio de López, Panteón Nacional, Cabildo y Antigua Estación.
- Corredor ribereño de la Costanera con superficie fluvial, paseo, luminarias, bancos y vegetación.
- Red vial del Centro obtenida de OpenStreetMap (vías, jerarquía y geometría convertidas a metros locales durante el build); si Overpass no responde, se conserva el trazado procedural de respaldo.
- Fachadas y edificios siguen siendo una reconstrucción procedural alineada al sistema de manzanas del juego; las huellas catastrales todavía no sustituyen de forma integral a esos volúmenes.
- Datos cartográficos © colaboradores de OpenStreetMap, disponibles bajo ODbL.
- Superficies PBR CC0 de asfalto, hormigón, revoque y ladrillo, con mapas de color, normales y rugosidad.
- La reconstrucción es una interpretación a escala de videojuego, no una réplica topográfica milimétrica. Para precisión catastral se necesitan GIS, planos, mediciones y fotogrametría autorizada.

## Historia y NPCs
- Primera cadena narrativa de cuatro etapas: chipera, artesana, músico/guarania y vendedor de tereré en dirección a la Costanera.
- Habitantes con roles y vestimenta cotidiana paraguaya; accesorios y textiles tradicionales solo en contextos pertinentes.
- Encuentros educativos con recreaciones artísticas de José Asunción Flores y Agustín Pío Barrios “Mangoré”; no son escaneos ni likeness fotorrealistas.
- Biblia narrativa y guía cultural: `data/story-and-world.json`.
- Investigación documental 2019–2026: `data/asuncion-research-2019-2026.json`.

## Cultura
Se representan prácticas y referencias como tereré y pohã ñana, chipería, guarania, artesanía, ao po'i, ñandutí y poncho para'i. No todos los NPCs visten trajes tradicionales: la ropa cotidiana es la base del mundo contemporáneo.

## Kit Blender
`blender/build_reference_pack.py` es ahora la ruta de integración del personaje de referencia del usuario. Copiá el archivo `Walker_in_Black_Jacke_1110034008.blend` dentro de `blender/` y ejecutá:\n\n\`\`\`bash\nblender --background blender/Walker_in_Black_Jacke_1110034008.blend --python blender/build_reference_pack.py\n\`\`\`\n\nEl proceso conserva mallas, UV, materiales, normales y armature exportables, normaliza la altura a 2,18 m y genera `blender/paraguay_reference_pack.glb`. El navegador intenta cargar ese GLB automáticamente y sustituye los cuerpos de protagonista y NPCs; si el archivo no está presente o falla, mantiene el sistema procedural actual sin bloquear el juego. El GLB no se versiona hasta que la exportación desde el archivo original se ejecute y valide. El pack original todavía necesita retargeting/animaciones específicas y LOD para una locomoción profesional completa.

## Sistemas jugables
- Movimiento en tercera persona con salto, escalada y físicas de personaje con Rapier.
- Vehículo conducible con aceleración, dirección, frenado, colisiones y daño por choques fuertes.
- Tráfico ambiental animado en la avenida principal.
- Peatones con modelos Microsoft Rocketbox (licencia MIT) convertidos con Blender, con animaciones de reposo, caminar, correr y hablar.
- Sistema de alerta policial, persecución, daño y reaparición.
- Misión narrativa por el centro y la Costanera, con recompensa en guaraníes.
- Guardado automático local de progreso, dinero, salud y posición.
- Ciclo de día y noche, faroles, iluminación HDRI y materiales PBR.
- Minimapa en tiempo real y controles táctiles para móviles.
- Optimización de fachadas por lotes de geometría para reducir draw calls.

## Controles
- WASD: mover / conducir.
- Mouse: cámara; en móvil, arrastrar la pantalla.
- Shift: correr / acelerar.
- Espacio: saltar / frenar.
- F: golpear.
- C + W/S: escalar cuando estás junto a una fachada.
- E: hablar, subir o bajar del vehículo.
- En móviles aparecen controles táctiles en pantalla.



## Recursos y pruebas
`tools/fetch_assets.sh` descarga texturas CC0 y genera los personajes (requiere Blender). El flujo `Check game` ejecuta el juego en cada pull request y mide alturas, orientación, ruedas y movimiento.
