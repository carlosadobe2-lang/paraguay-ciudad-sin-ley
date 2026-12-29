#!/usr/bin/env bash
# Downloads the free assets and builds the characters. Needs curl, unzip, git, blender.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"

# CC0: HDRI from Poly Haven, PBR surfaces from ambientCG
mkdir -p assets/hdri assets/textures/{asphalt,concrete,plaster,bricks} assets/characters
curl -fL --retry 3 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_06_puresky_1k.hdr' -o assets/hdri/kloppenheim_06_puresky_1k.hdr
for pair in asphalt:Asphalt033 concrete:Concrete046 plaster:Plaster001 bricks:Bricks097; do
  curl -fL --retry 3 "https://ambientcg.com/get?file=${pair#*:}_1K-JPG.zip" -o "$work/${pair%:*}.zip"
  unzip -oq "$work/${pair%:*}.zip" -d "assets/textures/${pair%:*}"
done

# CC0 (mint.gg): vehicles and trees. Optional: the game has code-built fallbacks.
mkdir -p assets/models
# Vehicles: prefer the "moving pack" GLB (separate wheels); fall back to the static model.
for slug in black-sedan-car green-sedan-car blue-sedan-car burgundy-sedan-car beige-sedan-car hybrid-hatchback-car rusty-old-pickup-truck indian-state-transport-bus mango-tree purple-jacaranda-tree large-green-oak-tree queen-palm-tree; do
  out="assets/models/$slug.glb"
  case "$slug" in *-tree) : ;; *) curl -fsSL --retry 2 "https://mint.gg/api/moving-packs/free/$slug" -o "$out" || rm -f "$out" ;; esac
  [ -f "$out" ] && [ "$(head -c 4 "$out")" = glTF ] || curl -fsSL --retry 2 "https://mint.gg/free-3d-models/download/$slug.glb" -o "$out" || true
  if [ -f "$out" ] && [ "$(head -c 4 "$out")" = glTF ]; then python3 tools/inspect_glb.py "$out"; else echo "GLB missing $slug"; rm -f "$out"; fi
done

# MIT: Microsoft Rocketbox avatars, pinned to one commit
rb="$work/rocketbox"
git clone -q --filter=blob:none --no-checkout https://github.com/microsoft/Microsoft-Rocketbox "$rb"
paths=('/LICENSE.md')
for a in Adults/Male_Adult_0{1..5} Adults/Female_Adult_0{1..5} Professions/Police_Male_01; do
  paths+=("/Assets/Avatars/$a/Export/${a##*/}.fbx" "/Assets/Avatars/$a/Textures/*_color.tga" "/Assets/Avatars/$a/Textures/*_normal.tga")
done
for g in m f; do
  paths+=("/Assets/Animations/all_animations_max_motextr_static/${g}_idle_neutral_01.max.fbx"
          "/Assets/Animations/all_animations_max_motextr_static/${g}_gestic_talk_neutral_01.max.fbx"
          "/Assets/Animations/all_animations_max_motextr_xy/${g}_walk_neutral.max.fbx"
          "/Assets/Animations/all_animations_max_motextr_xy/${g}_run_neutral.max.fbx")
done
git -C "$rb" sparse-checkout set --no-cone "${paths[@]}"
git -C "$rb" checkout -q 0943055db6ec570bcef9f2c8b41c9e5467c808f9
blender --background --factory-startup --python-exit-code 1 --python blender/build_characters.py -- "$rb" assets/characters
cp "$rb/LICENSE.md" assets/characters/ROCKETBOX-LICENSE.md
rm -rf "$work"
