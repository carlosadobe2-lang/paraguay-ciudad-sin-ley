#!/usr/bin/env bash
# Downloads the free assets and builds the characters. Needs curl, unzip, git, blender.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"

# CC0: HDRI from Poly Haven, PBR surfaces from ambientCG
mkdir -p assets/hdri assets/textures/{asphalt,concrete,plaster,bricks} assets/characters
curl() { command curl --connect-timeout 20 --max-time 240 "$@"; }
curl -fsSL --retry 3 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_06_puresky_1k.hdr' -o assets/hdri/kloppenheim_06_puresky_1k.hdr || echo 'WARNING no HDRI'
for set in asphalt:Asphalt033:asphalt_02 concrete:Concrete046:concrete_floor_02 plaster:Plaster001:painted_plaster_wall bricks:Bricks097:red_brick_03; do
  IFS=: read -r dir ambient haven <<<"$set"
  if curl -fsSL "https://ambientcg.com/get?file=${ambient}_2K-JPG.zip" -o "$work/$dir.zip"; then
    unzip -oq "$work/$dir.zip" -d "assets/textures/$dir"; echo "TEXTURE_OK $dir ambientCG 2K"
  else
    echo "WARNING ambientCG unavailable for $dir; trying Poly Haven 1K"
    for pair in diff:Color nor_gl:NormalGL rough:Roughness; do
      curl -fsSL --retry 2 "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$haven/${haven}_${pair%:*}_1k.jpg" \
        -o "assets/textures/$dir/${ambient}_2K-JPG_${pair#*:}.jpg" && echo "TEXTURE_OK $dir ${pair#*:} PolyHaven" || echo "WARNING no texture $dir ${pair#*:}"
    done
  fi
done

# CC0 (mint.gg): vehicles and trees. Optional: the game has code-built fallbacks.
mkdir -p assets/models assets/reference
# Real Paraguay architecture references (Wikimedia Commons; CC0/CC BY).
curl -fsSL --retry 2 'https://commons.wikimedia.org/wiki/Special:FilePath/Palacio_de_los_L%C3%B3pez_Asunci%C3%B3n_2.jpg' -o assets/reference/palacio-lopez.jpg || echo 'WARNING palace reference photo unavailable'
curl -fsSL --retry 2 'https://commons.wikimedia.org/wiki/Special:FilePath/Pante%C3%B3n_Nacional_de_los_H%C3%A9roes.jpg' -o assets/reference/panteon-heroes.jpg || echo 'WARNING pantheon reference photo unavailable'
curl -fsSL --retry 2 'https://commons.wikimedia.org/wiki/Special:FilePath/Asuncion_-_Casa_de_la_Independencia.jpg' -o assets/reference/casa-independencia.jpg || echo 'WARNING independence house reference photo unavailable'
# Vehicles: prefer the "moving pack" GLB (separate wheels); fall back to the static model.
for slug in black-sedan-car green-sedan-car blue-sedan-car burgundy-sedan-car beige-sedan-car hybrid-hatchback-car rusty-old-pickup-truck indian-state-transport-bus mango-tree purple-jacaranda-tree large-green-oak-tree queen-palm-tree; do
  out="assets/models/$slug.glb"
  case "$slug" in *-tree) : ;; *)
    for try in 1 2 3; do
      code=$(curl -sSL -o "$out" -w '%{http_code}' "https://mint.gg/api/moving-packs/free/$slug" || true)
      [ "$code" = 200 ] && break
      echo "PACK $slug HTTP $code (try $try)"; rm -f "$out"; [ "$code" = 429 ] || break; sleep 25
    done ;;
  esac
  [ -f "$out" ] && [ "$(head -c 4 "$out")" = glTF ] || curl -fsSL --retry 2 "https://mint.gg/free-3d-models/download/$slug.glb" -o "$out" || true
  if [ -f "$out" ] && [ "$(head -c 4 "$out")" = glTF ]; then python3 tools/inspect_glb.py "$out"; else echo "GLB missing $slug"; rm -f "$out"; fi
done

# CC0 Mint models: realistic city fauna and street furniture (optional downloads).
# Missing assets never block the build; the game keeps its procedural environment.
for slug in golden-retriever-dog tabby-house-cat city-pigeon wooden-park-bench victorian-street-lamp; do
  out="assets/models/$slug.glb"
  [ -s "$out" ] || curl -fsSL --retry 2 "https://mint.gg/free-3d-models/download/$slug.glb" -o "$out" || true
  if [ -s "$out" ] && [ "$(head -c 4 "$out")" = glTF ]; then
    python3 tools/inspect_glb.py "$out" || { echo "WARNING invalid optional model $slug"; rm -f "$out"; }
  else
    echo "OPTIONAL_MODEL_MISSING $slug"; rm -f "$out"
  fi
done

# MIT: Microsoft Rocketbox avatars, pinned to one commit
rb="$work/rocketbox"
git clone -q --filter=blob:none --no-checkout https://github.com/microsoft/Microsoft-Rocketbox "$rb"
paths=('/LICENSE.md')
for a in Adults/Male_Adult_01 Adults/Male_Adult_04 Adults/Male_Adult_09 Adults/Female_Adult_15 Adults/Female_Adult_03 Adults/Female_Adult_10 Professions/Police_Male_01; do
  paths+=("/Assets/Avatars/$a/Export/${a##*/}.fbx" "/Assets/Avatars/$a/Textures/*_color.tga" "/Assets/Avatars/$a/Textures/*_normal.tga")
done
for g in m f; do
  paths+=("/Assets/Animations/all_animations_max_motextr_static/${g}_idle_neutral_01.max.fbx"
          "/Assets/Animations/all_animations_max_motextr_static/${g}_gestic_talk_neutral_01.max.fbx"
          "/Assets/Animations/all_animations_max_motextr_xy/${g}_walk_neutral.max.fbx"
          "/Assets/Animations/all_animations_max_motextr_xy/${g}_run_neutral.max.fbx")
  for clip in walk_fast_01 run_fast_01 walk_start walk_stop run_start run_stop crouch_in crouch_out walk_cool_01 walk_stroll_01 walk_slow_01 run_slow_01; do
    paths+=("/Assets/Animations/all_animations_max_motextr_xy/${g}_${clip}.max.fbx")
  done
  for clip in idle_breathe_01 idle_breathe_02 idle_neutral_02 idle_nervous_01 idle_waiting_01 crouch_idle idle_look_around_01; do
    paths+=("/Assets/Animations/all_animations_max_motextr_static/${g}_${clip}.max.fbx")
  done
  for clip in turn_left_90 turn_right_90; do
    paths+=("/Assets/Animations/all_animations_max_motextr_xyz/${g}_${clip}.max.fbx")
  done
done
git -C "$rb" sparse-checkout set --no-cone "${paths[@]}"
git -C "$rb" checkout -q 0943055db6ec570bcef9f2c8b41c9e5467c808f9
blender --background --factory-startup --python-exit-code 1 --python blender/build_characters.py -- "$rb" assets/characters
python3 tools/inspect_glb.py assets/characters/*.glb
cp "$rb/LICENSE.md" assets/characters/ROCKETBOX-LICENSE.md

# High-detail CC0 rigged humans from Grab3D. Correct download routes are the
# model page's dedicated rigged files; keep Rocketbox MIT models as fallback.
download_cc0_character() {
  local slug="$1" out="$2" url="https://grab3d.com/dl/$1-rigged/$1-rigged.glb"
  if curl -fsSL --retry 2 "$url" -o "$out" && [ "$(head -c 4 "$out")" = glTF ]; then
    local optimized="$out.optimized.glb"
    if blender --background --factory-startup --python-exit-code 1 --python blender/optimize_cc0_character.py -- "$out" "$optimized"; then
      mv "$optimized" "$out"
    else
      echo "WARNING LOD optimization failed for $slug; retaining original CC0 GLB"
      rm -f "$optimized"
    fi
    # These CC0 rigs provide walk/run. The browser supplies procedural
    # idle/talk poses, so do not discard them for missing optional clips.
    python3 tools/inspect_glb.py "$out" --allow-locomotion-only
    echo "CC0_CHARACTER_OK $slug (walk/run; procedural idle/talk)"
  else
    echo "WARNING CC0 character unavailable: $slug; using MIT Rocketbox fallback"
    rm -f "$out"
  fi
}
download_cc0_character man-base-character assets/characters/cc0-male.glb
download_cc0_character woman-base-character assets/characters/cc0-female.glb

# Additional CC0 realistic city architecture and vehicle bodies (GLB + embedded PBR).
# Missing optional assets never block the game; procedural buildings/cars remain visible.
for slug in realistic-city-building realistic-house brick-apartment-building realistic-modern-car black-car silver-sedan-car; do
  out="assets/models/$slug.glb"
  curl -fsSL --retry 2 "https://mint.gg/free-3d-models/download/$slug.glb" -o "$out" || true
  if [ -s "$out" ] && [ "$(head -c 4 "$out")" = glTF ]; then
    python3 tools/inspect_glb.py "$out" || { echo "WARNING invalid optional model $slug"; rm -f "$out"; }
  else
    echo "OPTIONAL_MODEL_MISSING $slug"; rm -f "$out"
  fi
done
python3 tools/build_asuncion_osm.py || echo 'WARNING GIS unavailable; procedural map fallback remains enabled'
rm -rf "$work"
