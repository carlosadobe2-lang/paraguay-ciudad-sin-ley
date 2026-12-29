# Paraguay: Ciudad Sin Ley — Distrito Centro
Juego 3D directamente en el navegador (Three.js / WebGL).

## Tercera persona y habitantes
- Cámara orbital detrás del protagonista, con seguimiento suave por orientación y altura.
- Personaje jugable visible, con cabeza, rasgos faciales, ropa por capas, calzado y articulaciones animadas al caminar/correr.
- 16 NPCs en móvil y 28 en escritorio, con movimiento autónomo sencillo, conversaciones contextuales y etiquetas de nombre/oficio.
- Arquetipos: vendedor de tereré, chipera, estudiante, motociclista, albañil, músico, artesana, vecina, lustrabotas y funcionario.
- Encuentros históricos educativos: recreaciones artísticas de José Asunción Flores y Agustín Pío Barrios “Mangoré”. No son escaneos ni retratos fotorrealistas exactos.
- Materiales de piel y ropa creados proceduralmente; tejido, variación de tonos, cabello, ojos y accesorios (termo, guampa, bombilla, canasto y guitarra).
- El juego genera los personajes en tiempo de ejecución con geometrías suaves y materiales propios; no depende de modelos externos.

## Cultura representada
La ambientación incorpora el tereré y el pohã ñana, el español y expresiones guaraníes, la chipería, la artesanía, la guitarra y la guarania. La guarania fue creada por José Asunción Flores en 1925; el tereré es una práctica social de raíces guaraníes.

## Kit de personajes Blender
`blender/generate_npc_pack.py` genera un paquete GLB de personajes con materiales procedurales (piel, tela, cabello y accesorios).
Ejecutar desde la raíz del repo con Blender 3.6+:
`blender --background --python blender/generate_npc_pack.py`
El GLB se genera en `blender/paraguay_npc_pack.glb`. El juego actual utiliza sus modelos procedurales nativos; el GLB queda como fuente de assets para iteraciones con rigging y LOD.

## Kit urbano Blender
`blender/generate_assets.py` genera un kit modular de fachadas, balcones, toldos y postes.

## Controles
- WASD: mover
- Mouse: orientar cámara
- Shift: correr
- Espacio: saltar
- E: hablar/interactuar
- ESC: liberar el mouse

## Rendimiento
Calidad adaptativa: menor cantidad de NPCs y menor resolución de sombras en dispositivos móviles. Personajes con geometría suave y materiales compartidos/procedurales.

## Fuentes culturales
- Secretaría Nacional de Cultura: https://cultura.gov.py/2025/09/terere/
- Secretaría Nacional de Cultura: https://cultura.gov.py/2025/09/guarania-sonido-del-alma-paraguaya/
- Banco Central del Paraguay: https://www.bcp.gov.py/web/institucional/nueva-familia-de-billetes-del-paraguay

## Estado
Vertical slice ampliado. Próximas capas: rigging/esqueleto real, animaciones GLB, diálogo ramificado, peatones con rutas, vehículos conducibles, audio ambiente y misiones completas.
