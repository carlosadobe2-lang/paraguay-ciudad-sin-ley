# Paraguay: Ciudad Sin Ley — Asunción
Juego 3D de mundo abierto directamente en el navegador (Three.js / WebGL).

## Dirección de arte y mapa
- Cámara de tercera persona y protagonista visible.
- Ampliación del escenario con hitos estilizados inspirados en el Centro Histórico: Palacio de López, Panteón Nacional, Cabildo y Antigua Estación.
- Corredor ribereño de la Costanera con superficie fluvial, paseo, luminarias, bancos y vegetación.
- Materiales PBR procedurales, texturas de piel/tela de mayor resolución, iluminación cálida y niebla atmosférica.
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
`blender/generate_npc_pack.py` crea un paquete humanoide procedural para Blender 3.6+. El archivo GLB solo se genera al ejecutar el script con Blender; todavía no se incluye como exportación verificada. El pack requiere una fase adicional de rigging, skinning, LOD y animaciones para sustituir los personajes actuales.

## Controles
- WASD: mover
- Mouse: orientar cámara
- Shift: correr
- Espacio: saltar
- E: hablar/interactuar
- ESC: liberar el mouse

## Fuentes documentales
- [MOPC — Revitalización del Centro Histórico](https://mopc.gov.py/mopc-licita-obras-para-revitalizar-el-centro-historico-de-asuncion/)
- [MOPC — Centro Histórico y Asunción 500](https://mopc.gov.py/el-centro-historico-de-asuncion-avanza-con-obras-hacia-su-quinto-centenario/)
- [Proyecto de Resiliencia Urbana de la Franja Costera](https://resilienciaurbana.gov.py/)
- [Secretaría Nacional de Cultura — Tereré](https://cultura.gov.py/2025/09/terere/)
- [Secretaría Nacional de Cultura — Poncho Para'i](https://cultura.gov.py/2025/09/poncho-parai/)
- [Museo del Barro — Ao po'i y ñandutí](https://www.youtube.com/watch?v=M1eM2J3qAjo)

## Estado técnico honesto
Esta iteración amplía el escenario, la ambientación, los materiales y la primera misión. No equivale todavía a calidad GTA VI: faltan personajes humanos escaneados o modelados profesionalmente, esqueletos y animaciones completas, vehículos conducibles, audio, interiores y validación visual en distintos equipos. Los assets externos solo se incorporarán con licencia compatible y atribución registrada.
