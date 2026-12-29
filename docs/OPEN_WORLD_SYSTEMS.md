# Referencias para los sistemas de mundo abierto

Este documento registra las referencias técnicas estudiadas para ampliar *Paraguay: Ciudad Sin Ley*. No se copian mapas, personajes, marcas, sonidos ni recursos de Rockstar.

## Proyectos consultados

- **GTA V web / PlayGTA5** — https://github.com/hammadshakeelai/gta5-web  
  Es una instantánea de cliente compilado para WebAssembly/WebGPU, no el código fuente original de RAGE. El repositorio no declara una licencia abierta para reutilizar los datos del juego. Se usa solo para entender los límites de streaming, memoria y renderizado web; no se incorporan sus archivos.
- **Grand-V** — https://github.com/SebasKitten/Grand-V  
  Port no oficial basado en ingeniería inversa y cliente compilado. No se copian código, datos ni assets.
- **GTA 7 (Chris Sparks)** — https://github.com/depixeled-chris/gta7  
  Código de juego original con licencia MIT. Referencia para vehículos con perfiles, robo de cualquier vehículo, tráfico, colisiones, persecuciones, simulación determinista y pruebas E2E. Si se incorpora código literal, conservar el aviso MIT del proyecto.
- **Ravok (mshaheerz)** — https://github.com/mshaheerz/ravok  
  Código bajo Apache-2.0. Referencia para locomoción de personajes, sincronización de clips, capas de torso/armas, foot IK, peso corporal, apuntado, daño, armas y ragdolls. Los modelos y sonidos de Ravok tienen licencias separadas detalladas en su CREDITS.md; no se reutilizan automáticamente.
- **Mini GTA 6** — https://github.com/imNauman/mini-gta6  
  Referencia funcional para un sandbox Three.js/Rapier con coches, armas, peatones y policía. El repositorio no declara licencia; no se copia código ni assets.

## Reglas de integración

1. Mantener el mapa, edificios, personajes y ambientación del Centro Histórico de Asunción.
2. Reimplementar o adaptar solo código con licencia compatible, conservando sus avisos y licencias.
3. Usar recursos CC0, MIT, Apache-2.0 o CC-BY con atribución y licencia verificada. No descargar contenido de pago ni extraer assets de GTA V.
4. Priorizar sistemas desacoplados y pruebas automatizadas: locomoción, interacción, vehículos, combate, IA civil/policial, interiores y streaming.
5. No declarar una función terminada hasta probarla en Chromium y comprobar que funciona con teclado y controles táctiles.

## Orden técnico de desarrollo

- Controlador humano: aceleración, desaceleración, giro con inercia, movimiento lateral/retroceso, sincronización de zancada, IK de pies y reacción corporal.
- Vehículos: catálogo de coches estáticos y en tráfico, toma de control, ocupación de conductor, entrada/salida, perfiles de manejo y colisiones.
- Interiores: entradas y salidas con transición, locales visitables, caja/objetos interactivos y estado de robo.
- Combate: arma equipada, apuntado, disparos hitscan, munición/recarga, daño y reacciones.
- IA: testigos que huyen/avisan, NPCs que responden a amenazas, policía con búsqueda y persecución.
- Pruebas: smoke test visual, prueba de movimiento del rig, carjacking de coche aparcado y en tráfico, entrar/salir de interiores, disparos y reacción de NPCs.
