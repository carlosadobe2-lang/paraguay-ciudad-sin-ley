# Paraguay: Ciudad Sin Ley — Distrito Centro

Juego 3D directamente en el navegador, desplegado con GitHub Pages.

## Mejoras visuales de esta versión
- Distrito urbano procedural inspirado en el centro paraguayo: fachadas comerciales, balcones, toldos, carteles en español, persianas, puertas, aire acondicionado y tanques de agua.
- Red vial, veredas, línea central, parada de colectivo y pequeña plaza.
- Cableado aéreo, postes, transformadores y autos estacionados.
- Vegetación subtropical mediante **InstancedMesh** para reducir draw calls.
- Materiales PBR generados proceduralmente en tiempo de ejecución: albedo, normal y roughness para asfalto, hormigón, vereda, revoque, ladrillo y techos.
- Sombras dinámicas, tone mapping ACES, niebla atmosférica y capas de nubes de bajo coste.
- Calidad adaptativa para móviles y escritorio.

## Ejecutar
Abrir la URL de GitHub Pages o ejecutar un servidor estático local:
`python3 -m http.server 8080`

## Controles
- WASD: caminar
- Mouse: mirar
- Shift: correr
- Espacio: saltar
- E: interactuar
- ESC: liberar el mouse

## Recursos y licencias
Esta versión usa texturas originales generadas proceduralmente por el juego, no redistribuye archivos binarios de terceros.
Bibliotecas de referencia para incorporar mapas PBR y modelos CC0 en futuras iteraciones:
- Poly Haven: https://polyhaven.com/ — assets CC0, incluidos modelos, HDRIs y materiales.
- Licencia Poly Haven: https://polyhaven.com/license
- ambientCG: https://ambientcg.com/ — materiales y HDRIs CC0.

## Blender
El archivo `blender/generate_assets.py` genera un kit modular de fachadas, balcones, toldos, postes y props paraguayos y permite exportarlo a GLB desde Blender 3.6+.

## Estado
Vertical slice visual ampliado. La ciudad y los elementos de calle son procedurales; todavía faltan misiones completas, NPCs con IA, vehículos conducibles, combate, audio y guardado.
