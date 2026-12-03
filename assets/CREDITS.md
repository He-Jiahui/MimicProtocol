# Asset credits

The original JPG surface maps and sky panorama come from [Poly Haven](https://polyhaven.com) and are released under
**CC0 1.0 (public domain)**: https://polyhaven.com/license. Attribution is not required; it is
recorded here for provenance.

Downloaded 2026-11-24 using the Poly Haven public API (`https://api.polyhaven.com/files/<asset_id>`).
Each texture file's MD5 matched the checksum published by the API.

## Surface textures

The Poly Haven surface maps are the 1K JPG downloads, saved without modification (no resize, no re-encode).
`_col` = albedo/diffuse (sRGB), `_nrm` = normal map, **OpenGL convention** (Poly Haven `nor_gl`, +Y up),
`_rgh` = roughness (linear). No DirectX normal maps were used.

"Real-world size" is the physical area one tile covers, as stated by Poly Haven. Use it to set UV scale.

| File | Original asset (author) | Map | Source page | Direct download URL | License | Pixels | Real-world size |
|---|---|---|---|---|---|---|---|
| textures/asphalt_col.jpg | Asphalt 02 (Rob Tuytel) | Diffuse | https://polyhaven.com/a/asphalt_02 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_02/asphalt_02_diff_1k.jpg | CC0 | 1024x1024 | 3 m x 3 m |
| textures/asphalt_nrm.jpg | Asphalt 02 (Rob Tuytel) | Normal (OpenGL) | https://polyhaven.com/a/asphalt_02 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_02/asphalt_02_nor_gl_1k.jpg | CC0 | 1024x1024 | 3 m x 3 m |
| textures/asphalt_rgh.jpg | Asphalt 02 (Rob Tuytel) | Roughness | https://polyhaven.com/a/asphalt_02 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_02/asphalt_02_rough_1k.jpg | CC0 | 1024x1024 | 3 m x 3 m |
| textures/pavement_col.jpg | Large Square Pattern 01 (Rob Tuytel) | Diffuse | https://polyhaven.com/a/large_square_pattern_01 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_square_pattern_01/large_square_pattern_01_diff_1k.jpg | CC0 | 1024x1024 | 3 m x 3 m |
| textures/pavement_nrm.jpg | Large Square Pattern 01 (Rob Tuytel) | Normal (OpenGL) | https://polyhaven.com/a/large_square_pattern_01 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_square_pattern_01/large_square_pattern_01_nor_gl_1k.jpg | CC0 | 1024x1024 | 3 m x 3 m |
| textures/pavement_rgh.jpg | Large Square Pattern 01 (Rob Tuytel) | Roughness | https://polyhaven.com/a/large_square_pattern_01 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/large_square_pattern_01/large_square_pattern_01_rough_1k.jpg | CC0 | 1024x1024 | 3 m x 3 m |
| textures/brick_col.jpg | Red Brick 03 (Rob Tuytel) | Diffuse | https://polyhaven.com/a/red_brick_03 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_diff_1k.jpg | CC0 | 1024x1024 | 1 m x 1 m |
| textures/brick_nrm.jpg | Red Brick 03 (Rob Tuytel) | Normal (OpenGL) | https://polyhaven.com/a/red_brick_03 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_nor_gl_1k.jpg | CC0 | 1024x1024 | 1 m x 1 m |
| textures/brick_rgh.jpg | Red Brick 03 (Rob Tuytel) | Roughness | https://polyhaven.com/a/red_brick_03 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/red_brick_03/red_brick_03_rough_1k.jpg | CC0 | 1024x1024 | 1 m x 1 m |
| textures/plaster_col.jpg | Painted Plaster Wall (Amal Kumar) | Diffuse | https://polyhaven.com/a/painted_plaster_wall | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_diff_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/plaster_nrm.jpg | Painted Plaster Wall (Amal Kumar) | Normal (OpenGL) | https://polyhaven.com/a/painted_plaster_wall | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_nor_gl_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/plaster_rgh.jpg | Painted Plaster Wall (Amal Kumar) | Roughness | https://polyhaven.com/a/painted_plaster_wall | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_plaster_wall/painted_plaster_wall_rough_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/facade_col.jpg | Concrete Tile Facade (Charlotte Baglioni) | Diffuse | https://polyhaven.com/a/concrete_tile_facade | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_tile_facade/concrete_tile_facade_diff_1k.jpg | CC0 | 1024x1024 | 2.09 m x 2.09 m |
| textures/facade_nrm.jpg | Concrete Tile Facade (Charlotte Baglioni) | Normal (OpenGL) | https://polyhaven.com/a/concrete_tile_facade | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_tile_facade/concrete_tile_facade_nor_gl_1k.jpg | CC0 | 1024x1024 | 2.09 m x 2.09 m |
| textures/facade_rgh.jpg | Concrete Tile Facade (Charlotte Baglioni) | Roughness | https://polyhaven.com/a/concrete_tile_facade | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_tile_facade/concrete_tile_facade_rough_1k.jpg | CC0 | 1024x1024 | 2.09 m x 2.09 m |
| textures/metal_col.jpg | Painted Metal Shutter (Dario Barresi, Rico Cilliers, Charlotte Baglioni) | Diffuse | https://polyhaven.com/a/painted_metal_shutter | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_metal_shutter/painted_metal_shutter_diff_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/metal_nrm.jpg | Painted Metal Shutter (Dario Barresi, Rico Cilliers, Charlotte Baglioni) | Normal (OpenGL) | https://polyhaven.com/a/painted_metal_shutter | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_metal_shutter/painted_metal_shutter_nor_gl_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/metal_rgh.jpg | Painted Metal Shutter (Dario Barresi, Rico Cilliers, Charlotte Baglioni) | Roughness | https://polyhaven.com/a/painted_metal_shutter | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/painted_metal_shutter/painted_metal_shutter_rough_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/cobble_col.jpg | Cobblestone Floor 08 (Rob Tuytel) | Diffuse | https://polyhaven.com/a/cobblestone_floor_08 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_floor_08/cobblestone_floor_08_diff_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/cobble_nrm.jpg | Cobblestone Floor 08 (Rob Tuytel) | Normal (OpenGL) | https://polyhaven.com/a/cobblestone_floor_08 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_floor_08/cobblestone_floor_08_nor_gl_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |
| textures/cobble_rgh.jpg | Cobblestone Floor 08 (Rob Tuytel) | Roughness | https://polyhaven.com/a/cobblestone_floor_08 | https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cobblestone_floor_08/cobblestone_floor_08_rough_1k.jpg | CC0 | 1024x1024 | 2 m x 2 m |

## District surface scans (Poly Haven, 2026-11-27)

These repeating WebP pairs are adapted from CC0 1.0 sources. The diffuse map is resized and graded around neutral grey for multiplication with the mesh tint. Each companion retains the source OpenGL normal XY in RG and source roughness in B, resized, edge-matched and quantized to four-code steps. The companion channels are not inferred from the colour. Source JPGs were verified against the Poly Haven API MD5s. Direct links are in diffuse / normal / roughness order.

| Files under `textures/` | Original asset (author) | Source page | Direct download URLs | License | Shipped pixels | Use |
|---|---|---|---|---|---|---|
| `quay-stone-{color,nr}.webp` | Seaworn Stone Tiles (Dimitrios Savva) | https://polyhaven.com/a/seaworn_stone_tiles | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/seaworn_stone_tiles/seaworn_stone_tiles_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/seaworn_stone_tiles/seaworn_stone_tiles_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/seaworn_stone_tiles/seaworn_stone_tiles_rough_1k.jpg) | CC0 | 512 square | Coarse Old Town walks and quay facing |
| `arcade-slate-{color,nr}.webp` | Slate Floor (Dimitrios Savva) | https://polyhaven.com/a/slate_floor | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/slate_floor/slate_floor_rough_1k.jpg) | CC0 | 512 square | Dark Neon Strip arcade paving |
| `court-pavers-{color,nr}.webp` | Herringbone Concrete Tile (Charlotte Baglioni) | https://polyhaven.com/a/herringbone_concrete_tile | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_concrete_tile/herringbone_concrete_tile_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_concrete_tile/herringbone_concrete_tile_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/herringbone_concrete_tile/herringbone_concrete_tile_rough_1k.jpg) | CC0 | 512 square | Residential courtyard walks |
| `lobby-terrazzo-{color,nr}.webp` | Terrazzo Tiles (Amal Kumar) | https://polyhaven.com/a/terrazzo_tiles | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/terrazzo_tiles/terrazzo_tiles_rough_1k.jpg) | CC0 | 512 square | Corporate plaza and lobby floors |
| `apron-{color,nr}.webp` | Hangar Concrete Floor (Dimitrios Savva) | https://polyhaven.com/a/hangar_concrete_floor | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hangar_concrete_floor/hangar_concrete_floor_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hangar_concrete_floor/hangar_concrete_floor_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/hangar_concrete_floor/hangar_concrete_floor_rough_1k.jpg) | CC0 | 512 square | Dock yards, loading floors and rail deck |
| `ribbed-cladding-{color,nr}.webp` | Rectangular Facade Tiles (Charlotte Baglioni) | https://polyhaven.com/a/rectangular_facade_tiles | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rectangular_facade_tiles/rectangular_facade_tiles_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rectangular_facade_tiles/rectangular_facade_tiles_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rectangular_facade_tiles/rectangular_facade_tiles_rough_1k.jpg) | CC0 | 512 square | Arcology tower cladding |
| `checkerplate-{color,nr}.webp` | Metal Plate (Rob Tuytel) | https://polyhaven.com/a/metal_plate | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate/metal_plate_rough_1k.jpg) | CC0 | 256 square | Grating, gangways and industrial tread |
| `street-bark-{color,nr}.webp` | Japanese Zelkova Bark (Charlotte Baglioni) | https://polyhaven.com/a/japanese_zelkova_bark | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/japanese_zelkova_bark/japanese_zelkova_bark_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/japanese_zelkova_bark/japanese_zelkova_bark_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/japanese_zelkova_bark/japanese_zelkova_bark_rough_1k.jpg) | CC0 | 256 square | Courtyard and avenue tree trunks |
| `wheel-rubber-{color,nr}.webp` | Rubber Tiles (Amal Kumar) | https://polyhaven.com/a/rubber_tiles | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rubber_tiles/rubber_tiles_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rubber_tiles/rubber_tiles_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rubber_tiles/rubber_tiles_rough_1k.jpg) | CC0 | 256 square | Parked vehicle wheels and other static rubber |
| `plant-steel-{color,nr}.webp` | Metal Plate 02 (Rob Tuytel) | https://polyhaven.com/a/metal_plate_02 | [diff](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_diff_1k.jpg) / [GL](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_nor_gl_1k.jpg) / [rough](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/metal_plate_02/metal_plate_02_rough_1k.jpg) | CC0 | 256 square | Rail, bollards, pipework and dressed metal |

### Mall tower interiors (2026-11-29)

Spindle Ward streams `assets/models/furniture.bin` with its active and neighbouring tower storeys (`src/sim/towers.js`, `src/sim/tower-furniture.js`). Floors still use `lobby-terrazzo` and `arcade-slate`; shop boards use the generated sign atlas. Each mesh below is [Poly Haven CC0 1.0](https://polyhaven.com/license). The 1K glTF and its geometry buffer were checked against their API MD5s; only reduced positions, normals and indices ship.

| Furniture pack ranges | Model, author and API identity | In-raid placement |
|---|---|---|
| `DESK` | [Metal Office Desk](https://polyhaven.com/a/metal_office_desk), Ulan Cabanilla ([files](https://api.polyhaven.com/files/metal_office_desk)) | Suite office-bay desk under the terminal |
| `RCK1` | [Steel Frame Shelves 01](https://polyhaven.com/a/steel_frame_shelves_01), James Ray Cock ([files](https://api.polyhaven.com/files/steel_frame_shelves_01)) | Stockroom narrow shelving beside the drawer rack |
| `RCK2` | [Steel Frame Shelves 02](https://polyhaven.com/a/steel_frame_shelves_02), James Ray Cock ([files](https://api.polyhaven.com/files/steel_frame_shelves_02)) | Wall rack in each suite office bay |
| `RCK3` | [Steel Frame Shelves 03](https://polyhaven.com/a/steel_frame_shelves_03), Ulan Cabanilla ([files](https://api.polyhaven.com/files/steel_frame_shelves_03)) | Stockroom wide rack with drawers |
| `CORD, GLOW` | [Modern Ceiling Lamp 01](https://polyhaven.com/a/modern_ceiling_lamp_01), James Ray Cock ([files](https://api.polyhaven.com/files/modern_ceiling_lamp_01)) | Pendant over the concourse entry |
| `RAIL, TUBE` | [Mounted Fluorescent Lights](https://polyhaven.com/a/mounted_fluorescent_lights), Ulan Cabanilla ([files](https://api.polyhaven.com/files/mounted_fluorescent_lights)) | Gallery and stockroom ceiling strips |
| `STUL` | [Metal Stool 02](https://polyhaven.com/a/metal_stool_02), Ulan Cabanilla ([files](https://api.polyhaven.com/files/metal_stool_02)) | Food gallery cafe seat |
| `CART, BREW, CUPS` | [Coffee Cart 01](https://polyhaven.com/a/CoffeeCart_01), Joe Seabuhr ([files](https://api.polyhaven.com/files/CoffeeCart_01)) | First concourse concession bay |
| `SIGN` | [Wet Floor Sign 01](https://polyhaven.com/a/WetFloorSign_01), Fran Calvente ([files](https://api.polyhaven.com/files/WetFloorSign_01)) | Cleaning sign beside the coffee cart |
| `DIAL, HAND` | [Wall Clock](https://polyhaven.com/a/wall_clock), PierreB3D ([files](https://api.polyhaven.com/files/wall_clock)) | Concourse front wall by the concession |
| `BOXX` | [Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01), Rahul Chaudhary ([files](https://api.polyhaven.com/files/cardboard_box_01)) | Carton at the end of each stockroom rack |
| `LEGS, ARMS` | [Modern Arm Chair 01](https://polyhaven.com/a/modern_arm_chair_01), Vibrant Nordic ([files](https://api.polyhaven.com/files/modern_arm_chair_01)) | Upholstered chair at a sky lobby seating island |
| `LNGE` | [Mid Century Lounge Chair](https://polyhaven.com/a/mid_century_lounge_chair), Kuutti Siitonen ([files](https://api.polyhaven.com/files/mid_century_lounge_chair)) | Leather chair at the opposite sky lobby islands |
| `SOFA` | [Sofa 02](https://polyhaven.com/a/sofa_02), Kirill Sannikov ([files](https://api.polyhaven.com/files/sofa_02)) | Seeded bench sites in concourse, galleries and suites |
| `TBL1` | [Modern Coffee Table 01](https://polyhaven.com/a/modern_coffee_table_01), Amin ([files](https://api.polyhaven.com/files/modern_coffee_table_01)) | Compact rectangular cafe table on upper galleries |
| `BASE, TBL2` | [Modern Coffee Table 02](https://polyhaven.com/a/modern_coffee_table_02), Amin ([files](https://api.polyhaven.com/files/modern_coffee_table_02)) | Inlaid low table beside each sky lobby chair |
| `CBNT` | [Modern Wooden Cabinet](https://polyhaven.com/a/modern_wooden_cabinet), Patrik Pangerl ([files](https://api.polyhaven.com/files/modern_wooden_cabinet)) | Low cabinet in the second suite unit |

`CASE, BOOK` in the same pack adapt the parametric carcass, plinth, divider, shelf compartments and books from [BookcaseThreeJS](https://github.com/achrefelouafi/BookcaseThreeJS/tree/7998b850187d996f6eec4877b3e22cfab88fc866) (`src/bookcase.js`, `src/books.js`), copyright (c) 2026 **mohamedachrefelouafi**, [MIT](https://github.com/achrefelouafi/BookcaseThreeJS/blob/7998b850187d996f6eec4877b3e22cfab88fc866/LICENSE). The full MIT notice for this author appears below. The first suite unit has the reduced two-column case. No upstream runtime, physics or editor is distributed.

`assets/textures/meridian/furniture-wood-{color,nr}.webp` and `furniture-leather-{color,nr}.webp`: **ambientCG**, [Wood 027](https://ambientcg.com/view?id=Wood027) and [Leather 025](https://ambientcg.com/view?id=Leather025), [CC0 1.0](https://docs.ambientcg.com/license/). The Color, NormalGL and Roughness JPGs from [the pinned public directory](https://github.com/achrefelouafi/BookcaseThreeJS/tree/7998b850187d996f6eec4877b3e22cfab88fc866/public) match the corresponding files in the ambientCG 1K-JPG archives byte for byte. The wood finish is box-projected on the case, cabinet, armchair legs and tables; leather on the book spines and lounge chair. Two 256 px pairs hold tint modulation and normal XY / roughness.

**Rebuild:** Put each model's 1K glTF and its referenced BIN in `SCRATCH/<API ID>/` and the six pinned JPGs in `SCRATCH/bookcase/`. With Python 3.12, numpy 2.5.5, meshoptimizer 0.2.30a0 and Pillow 13.0.0, run `python -B tools/furniture.py SCRATCH assets`. `tools/furniture-sources.json` pins every input by SHA-256. The bookcase geometry is built by the same command.

## District planting (Poly Haven, 2026-11-28)

All sources below are [CC0 1.0](https://polyhaven.com/license). The 1K source maps and the model geometry used for baking were checked against the MD5s in their linked API manifests. Only the derived WebPs ship. Paths are relative to `assets/textures/`.

| Shipped files | Source and author | Adaptation |
|---|---|---|
| `vegetation/park-floor-color.webp`, `vegetation/park-floor-nr.webp` | [Leafy Grass](https://polyhaven.com/a/leafy_grass), Charlotte Baglioni ([files](https://api.polyhaven.com/files/leafy_grass)) | Park ground: graded diffuse, OpenGL normal XY in RG and roughness in B; 512 square. |
| `planting-soil-color.webp`, `planting-soil-nr.webp` | [Forest Floor](https://polyhaven.com/a/forest_floor), eye-candy.xyz ([files](https://api.polyhaven.com/files/forest_floor)) | Leaf litter and exposed earth in pots, tree pits and planter tops; same channel packing, 384 square. Replaces the previous Farm Soil pair. |

### Plant billboards (Poly Haven, 2026-11-28)

The trees, shrubs and grass are textured cards (`src/render/vegetation.js`). Each card is an orthographic
view of a CC0 Poly Haven model, drawn from its 1K glTF geometry with the source diffuse map and the
separate source alpha map, then reduced from a 4096 px render to 1024 px with coverage in the alpha
channel. The only light in a card is how deep each leaf sits under the plant's own canopy; the game
lights it. Colour is spread under the transparent pixels before the lossy WebP encode. The source
files were checked against the MD5s in their linked API manifests. Only the derived WebPs ship; they
replace the earlier `leaf-spray`, `willow-shrub` and 384 px `tuft` cutouts and the bark-cylinder
trees. No image generation was used. Paths are relative to `assets/textures/vegetation/`.

| Shipped files | Source and author | View |
|---|---|---|
| `tree-a.webp`, `crown-a.webp` | [Tree Small 02](https://polyhaven.com/a/tree_small_02), Rico Cilliers ([files](https://api.polyhaven.com/files/tree_small_02)) | The whole tree from the side, foot at the bottom centre; its crown from above (everything over 30% of its height). The slender street and sapling tree. |
| `tree-b.webp`, `crown-b.webp` | [Island Tree 01](https://polyhaven.com/a/island_tree_01), Rob Tuytel and Rico Cilliers ([files](https://api.polyhaven.com/files/island_tree_01)) | The same two views of the broad park tree. |
| `shrub.webp`, `shrub-top.webp` | [Searsia Lucida](https://polyhaven.com/a/searsia_lucida), James Ray Cock and Jenelle van Heerden ([files](https://api.polyhaven.com/files/searsia_lucida)) | Bush C of the set from the side and from above. Hedges, planters, pots and crop heads. |
| `tuft.webp`, `tuft-top.webp`, `blades.webp` | [Grass Medium 01](https://polyhaven.com/a/grass_medium_01), Rob Tuytel and Rico Cilliers ([files](https://api.polyhaven.com/files/grass_medium_01)) | Clumps of the set arranged into one tuft, from the side and from above; the tall seeding clumps alone for reeds, crop rows and ornamental grass. |

## Sky panorama

| File | Original asset (author) | Source page | Direct download URL | License | Pixels |
|---|---|---|---|---|---|
| sky/night.jpg | Kloppenheim 07 (Pure Sky) (Greg Zaal, Jarod Guest), tonemapped JPG | https://polyhaven.com/a/kloppenheim_07_puresky | https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/kloppenheim_07_puresky.jpg | CC0 | 4096x2048 (downscaled from 8192x4096) |

Notes on the sky:
- Equirectangular, overcast night sky with a warm glow along the horizon. The "Pure Sky" variant has the
  ground replaced by a smooth gradient, so there are no ground objects.
- The original tonemapped JPG (8192x4096, 21.1 MB, MD5 matched) was resized with macOS `sips` to
  4096x2048 and re-encoded as JPEG quality 85.
- Poly Haven auto-exposes its tonemapped JPGs, so this file looks brighter than a real night sky (closer to
  dusk). Darken it in the shader to sit under a night scene.

## Meridian art (AI-generated, 2026-11-26)

The following assets were generated for DarkSignal with `gpt-image-2` via Niuma. They are separate from the CC0 downloads above.

| Shipped path | Contents and processing |
|---|---|
| `ui/kits.webp` | 16 class skills, 4 × 4 cells. Luminance masks cropped from an opaque generated sheet. The HUD supplies the live class ink and recessed plate. |
| `ui/items.webp` | 24 named run items and Medkit, cropped from three opaque product sheets and packed into 5 × 5 cells. |
| `textures/meridian/{weave,ceramic,chitin,membrane}-{color,nr}.webp` | Operator fabric, armour, shell and soft Mimic tissue. |
| `textures/meridian/{enamel,freight,rainbed,shutter}-{color,nr}.webp` | Painted vehicle panels, stencilled cargo, reflective asphalt and shuttered storefronts. |

Surface pairs are 256 × 256 repeating tiles. Colour maps modulate the mesh tint around neutral grey. The companion maps are **derived**, not measured: RG stores the signed slopes of periodic luminance as normal XY, and B stores material-specific roughness adjusted by luminance. Edges were blended before deriving maps, then checked again after encoding. Original PNG sheets and prompt receipts are kept in the handoff, outside the game payload.

## Meridian vehicle and canopy glass (AI-generated, 2026-11-27)

`textures/meridian/cab-glass-{color,nr}.webp` is a 256 × 256 repeating pair for vehicle glazing and covered arcades. A single opaque `gpt-image-2` pane generated via Niuma supplies a neutral tint multiplier. Normal XY and roughness are **derived**, using periodic luminance slopes and drop contrast respectively. This pair is separate from the CC0 scans. The prompt and original PNG are in the scene-texture handoff.

## Flat interface icons (AI-generated, 2026-11-29)

These sheets replace the hand-drawn vector sheets `ui/gear.svg` and `ui/stores.svg` and the earlier abstract signal set. Each was generated for DarkSignal as one opaque 1024 px sheet (returned at 1254 px) with `gpt-image-2.6` via Niuma, then cut into cells, trimmed, centred and reduced to 128 px cells. They are project artwork, separate from the CC0 packs; no third-party game UI or icon was used as a reference image.

| Shipped path | Contents and processing |
|---|---|
| `ui/gear.webp` | 16 full-colour pictures, 4 × 4: the six worn slots, field pack, both insurance drones, the three aptitudes, key, descent line, repair and sealed canister. White paper background removed by flood fill (border and outline-enclosed pockets). |
| `ui/stores.webp` | 16 full-colour pictures, 4 × 4: the three hub balances (Cash, Lab Samples, Boss Cores) and salvage, cargo and case types. Same background removal. |
| `ui/signals.webp` | Scan Pulse and 15 terminal/status pictograms, 4 × 4 luminance masks. The same silhouettes serve DOM and canvas. |
| `ui/status.webp` | 16 operator statuses (web, numb grip, traffic, heelprint, sap, venom drain, slowed, susceptible, curse, height, reel, braking, wickerbrace, wreckage, descent line, timer), 4 × 4 luminance masks. |
| `ui/effects.webp` | 8 hostile statuses, scan readouts and base-map places, 4 × 4 luminance masks. |
| `ui/marks.webp` | 16 map and route pins, 4 × 4 luminance masks; the boss gate is a demon's head. |
| `ui/field-skills.webp` | Seamwright and Offset Reader skills plus a spare survey tripod, 3 × 3 luminance masks. |

The prompts, original PNG sheets and the cutting script are kept in the flat-icons handoff, outside the game payload.

## Rigged pedestrians

`models/people.bin` (geometry and baked joint transforms) and `models/people.json` (outfit and clip ranges) derive from Quaternius's [Ultimate Modular Men](https://quaternius.com/packs/ultimatemodularcharacters.html) and [Ultimate Modular Women](https://quaternius.com/packs/ultimatemodularwomen.html). The models and animations are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). `tools/models.mjs` converted five outfits from each pack using the GLBs in the [Ducz.CharacterCreator mirror](https://github.com/LuanDucate/Ducz.CharacterCreator/tree/fcd215b58eec5c9ed97d0ba5f696d0e7dc085e08/public/models); the same revision carries [LICENSE-Quaternius.txt](https://github.com/LuanDucate/Ducz.CharacterCreator/blob/fcd215b58eec5c9ed97d0ba5f696d0e7dc085e08/public/models/LICENSE-Quaternius.txt). Civilians, disguises, clinic patients and staff use these bodies.

## Interface sounds

The following unmodified Ogg Vorbis files under `audio/kenney-interface/` are from **Interface Sounds 1.0** by Kenney, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Source: [Kenney's OpenGameArt release](https://opengameart.org/content/interface-sounds) and [archive with License.txt](https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip).

| File | Cue |
|---|---|
| `glitch_001.ogg` | Scan Pulse |
| `open_001.ogg` | Open |
| `select_002.ogg` | Pickup |
| `confirmation_002.ogg` | Item |

## Earshot raid audio

The cue and ambience files under `assets/audio/earshot/` were rendered for DarkSignal with [Earshot](https://github.com/Leonxlnx/earshot) by Leon Lin. Earshot's code is MIT-licensed. Its rendered audio belongs to the renderer and is free for any use, including commercial use, without attribution.

## Field inventory and Relay art (2026-11-28)

Both WebPs are original GPT Image outputs made for DarkSignal with the built-in image generator and resized for the HUD. They are project artwork, separate from the CC0 packs.

| File | Contents and use |
|---|---|
| `ui/relay-avatar.webp` | 160 × 160 cut-paper portrait of a fictional CRT radio mascot with a headset. Shown beside Relay's messages. |
| `ui/field-cargo.webp` | 512 × 512 transparent sheet of sixteen inventory objects. Included as unused art; the inventory and bag use `ui/gear.webp` and `ui/stores.webp`. |

## Driveable street vehicles

`models/vehicles.bin` contains **sedan.obj** and **taxi.obj** from [Car Kit 3.1 by Kenney](https://kenney.nl/assets/car-kit), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The [source archive mirror and included license](https://github.com/Arslan12216775/kenney_car-kit/tree/153591d606970058a4d0e44aeadf435c2d3f89ed) identify the exact revision. To rebuild, run `python3 tools/vehicles.py '/path/to/Models/OBJ format'` from the repository. The packer verifies the originals, groups triangles by surface, normalizes the dimensions, and packs indexed positions and normals. The game supplies its own wet paint, dark glass, rubber and lamps; no source textures are shipped.

## Plaza hover-car display

The non-driveable car on the first neon or corporate public square is a reduced exterior of [CyberCityThreeJS `public/assets/car.glb`](https://github.com/achrefelouafi/CyberCityThreeJS/blob/f16228563b14a4733a5bd233c44598598ef5b9c5/public/assets/car.glb), copyright (c) 2026 **mohamedachrefelouafi**, [MIT](https://github.com/achrefelouafi/CyberCityThreeJS/blob/f16228563b14a4733a5bd233c44598598ef5b9c5/LICENSE). The [README at the same pin](https://github.com/achrefelouafi/CyberCityThreeJS/blob/f16228563b14a4733a5bd233c44598598ef5b9c5/README.md#third-party-media-all-free-for-commercial-use-with-attribution) identifies the car as generated by the project. Revision: `f16228563b14a4733a5bd233c44598598ef5b9c5`; original GLB SHA-256: `ea337409b84de594cc01372b152943ef41c459881980f18087e6cdcc7c402941`.

`python tools/hover_car.py PATH/TO/car.glb assets/models/vehicles.bin` rebuilds the five `HOV1` ranges after the Kenney and outdoor ranges. The display uses the shipped enamel, cab glass, metal and lamp materials. Only indexed positions and normals ship; there is no cockpit, driving behavior or new texture. The full MIT notice below also covers this mesh.

## Meridian street enemies

The six enemy silhouettes, moving parts and attack cues are original procedural geometry. The Slabback carries [Seaworn Stone Tiles](https://polyhaven.com/a/seaworn_stone_tiles) by Dimitrios Savva on its shell; the Buffer Ram carries [Hangar Concrete Floor](https://polyhaven.com/a/hangar_concrete_floor) by Dimitrios Savva on its impact shoe. Both reuse the shipped `quay-stone` and `apron` colour/normal/roughness pairs documented above ([Poly Haven CC0 1.0](https://polyhaven.com/license)). The other surfaces use the game's existing materials. No new downloads or generated images.

## Field effects, clothing and parked cabins (2026-11-28)

The field effects, garment and face meshes, hinged cabin panels and bed rims are original procedural work for DarkSignal (the procedural tree branchlets of that pass were later replaced by the plant billboards above). That pass did not use an effect pack, animation clip or third-party character model. The impact scar reuses the packed roughness of **Painted Plaster Wall**, Amal Kumar, [Poly Haven](https://polyhaven.com/a/painted_plaster_wall), [CC0 1.0](https://polyhaven.com/license); see the plaster source files above. The planting, fabric, ceramic, enamel and cab-glass maps retain their existing credits and terms above.

`textures/meridian/courier-face.webp` is an original, opaque face plate made for DarkSignal with `gpt-image-2` via Niuma. It is a 256 px reduction of the returned 1254 px image (1024 px requested), projected over the front of the sculpt and graded by the actor's skin tone. It depicts no named person. It is generated project art, not a third-party or CC0 scan.

## Raid effects: mask layers and presentation recipes

[Pixelfx at 5294518](https://github.com/patch-gg/pixelfx/tree/5294518ce7c72e48b6100a744596e0acf57f2826), Patch and Hugo Duprez, MIT. These are locally baked mask derivatives, not original project art. Six opaque WebPs store light, coverage and tone in separate channels; the card shader supplies the ink. Upstream effect paths below are relative to `src/fx/`.

| Shipped layer | Pinned Pixelfx source | Use in a raid |
|---|---|---|
| `assets/fx/muzzle.webp` | `projectiles/_lib.js: flashShape and flash; paired SMG hero/cool lobes` | barrel jet and end face |
| `assets/fx/hit.webp` | `impacts/hit-spark` | oriented star at a classified surface or body contact; also the rail endpoint |
| `assets/fx/fire.webp` | `explosions/_lib.js: fireBall` | upright hot core of blasts and area fire |
| `assets/fx/smoke.webp` | `explosions/_lib.js: lobe, as used by smoke-bomb` | rolling coverage in gun wisps, blast smoke and clouds |
| `assets/fx/collect.webp` | `pickups/collect-burst` | one short card in the colour of a non-small pickup |
| `assets/fx/splash.webp` | `water/rain-splash: isolated crown` | an uncovered rain strike near the shoulder camera |

Pixelfx recipe adaptations in `render/field-events.js` and `render/vfx.js`: `projectiles/muzzle-smg` (per-shot lobe pairs, decelerating smoke and lift); `explosions/_lib` (scorch and cooling crater); `impacts/ricochet` (cooling surface skid); `melee/sword-slash` (fast crescent then cooling edge); `scifi/emp-blast` and `scifi/scanner` (rolling scan lines and echoes); `holy/heal` (floor bloom, rising hoop and spiral motes). Same pin and MIT terms as the layers.

The following presentations adapt software or design recipes by **mohamedachrefelouafi**, under **MIT**. Only the named behavior is carried over, in the existing WebGPU renderer. No bundled artwork, audio or character files are used.

| Source and immutable revision | Adaptation used here |
|---|---|
| [LinearAbiltyCastingThreeJS](https://github.com/achrefelouafi/LinearAbiltyCastingThreeJS/tree/97f1de19617e9a2e3af3c8021c8c21c8f58b40f3) · `97f1de19617e9a2e3af3c8021c8c21c8f58b40f3` | Metre-based inner boundary for zones and lanes; rail core, sheath, moving discs and contact burn. |
| [LinearAbiltyCastingExtendedThreeJS](https://github.com/achrefelouafi/LinearAbiltyCastingExtendedThreeJS/tree/8c377c886ac2c68b26bc65c8f3507905818b974a) · `8c377c886ac2c68b26bc65c8f3507905818b974a` | Caustic floor film for acid and poison, planar rift veins in scorch, and chips on plate break. |
| [LinearAbilityExtThreeJS](https://github.com/achrefelouafi/LinearAbilityExtThreeJS/tree/bf58757ab9b6057515470aa074cdb4026bc54ed7) · `bf58757ab9b6057515470aa074cdb4026bc54ed7` | ReachRing ribbon segments for the operator’s sentry/grenade previews and persistent field rims; short body arcs on the voltaic cue. |
| [AvatarCastingAbilitiesThreeJS](https://github.com/achrefelouafi/AvatarCastingAbilitiesThreeJS/tree/4f8bb5a03bdb4992fa5c4f6433d724efece00c34) · `4f8bb5a03bdb4992fa5c4f6433d724efece00c34` | GroundDecals cooling footprints and tapered travel ribbons on existing dashes/rushes. |
| [AbilityCastingThreeJS](https://github.com/achrefelouafi/AbilityCastingThreeJS/tree/e856fac570a219df2f41ef204396a7cb97edff20) · `e856fac570a219df2f41ef204396a7cb97edff20` | LightningBolt leader/return-stroke appearance reduced to linear noise kinks, a restrike clock and halo on cast arcs. |
| [HandCastAbilityThreeJS](https://github.com/achrefelouafi/HandCastAbilityThreeJS/tree/3431252f7ad88059681d4b9b6484cb7483f7d0d6) · `3431252f7ad88059681d4b9b6484cb7483f7d0d6` | A brighter nose with coverage and a fading additive wake measured along a straight cast or travelled segment. |
| [SamuraiThirdPersonTemplateThreeJS](https://github.com/achrefelouafi/SamuraiThirdPersonTemplateThreeJS/tree/496862cda55bfba3be6d02eec5aee3ca808a31a3) · `496862cda55bfba3be6d02eec5aee3ca808a31a3` | BladeHeat hot edge, cooling after-edge and sparks for the existing melee sweep. |
| [SoldierThirdPersonThreeJS](https://github.com/achrefelouafi/SoldierThirdPersonThreeJS/tree/814a5631aaff1fdb0623be8e1e9356fefe772b43) · `814a5631aaff1fdb0623be8e1e9356fefe772b43` | GunFX contact-aligned tracer, SmokeWisps accumulation and SlashTrails secondary edge; existing body ink and material handling retained. |
| [GeometryPainterThreeJS](https://github.com/achrefelouafi/GeometryPainterThreeJS/tree/79c7556ab8c5d7bcf92fa92d7fc8063db298b5e1) · `79c7556ab8c5d7bcf92fa92d7fc8063db298b5e1` | Cooling warped fissures, a dominant ice chip plus satellite shards, and a light crest crossing static organic veins. |
| [RainSystemThreeJS](https://github.com/achrefelouafi/RainSystemThreeJS/tree/6d13106d35bfd3a363f85685d90f0e88f83fdd3b) · `6d13106d35bfd3a363f85685d90f0e88f83fdd3b` | One GPU drop field wrapped around the observer, velocity-aligned streaks, and a shared distant-light pulse for sky and ambient. |
| [SnowSystemThreeJS](https://github.com/achrefelouafi/SnowSystemThreeJS/tree/c7a3bfbd10c93f8d7b032c322c99b38326edeb80) · `c7a3bfbd10c93f8d7b032c322c99b38326edeb80` | Local frost accumulation and sparse ice sparkle on Rime impacts/pulse and at the Brine Locker. |
| [WaterThreeJS](https://github.com/achrefelouafi/WaterThreeJS/tree/4f85f4a557da80a1dd24b9243869177f30c604c7) · `4f85f4a557da80a1dd24b9243869177f30c604c7` | Summed directional slopes and sparse crest glints on the existing canal. |
| [OceanThreejs](https://github.com/achrefelouafi/OceanThreejs/tree/da18e9254a83a6e990c0077b5d752026f3d5c480) · `da18e9254a83a6e990c0077b5d752026f3d5c480` | Wave-fold foam reduced to a narrow band at quay and submerged object edges. |

**Raid skill presentation (MB-82).** The following additional adaptations use the pinned MIT software revisions linked above, copyright (c) 2026 mohamedachrefelouafi. All shapes are drawn by DarkSignal; no upstream character, prop, screenshot, recording or runtime ships with these skills.

| Repository | Additional in-raid use |
|---|---|
| LinearAbiltyCastingThreeJS | Wound laser sheath, travelling cinder with cracked hot skin, faceted frost lances and Nova Core's brief crown. |
| LinearAbilityExtThreeJS | Hinged, segmented and scribed portals that release boss reinforcements; open crowns, tendrils, sphere windup and climbing boost helix. |
| LinearAbiltyCastingExtendedThreeJS | Caustic vents over poison, crystalline Venom rupture, sheared horizon for a working magnet and draining casts, segmented wake on actual seeking orbs, growing brood buds, strike column and ground rupture. |
| AbilityCastingThreeJS | Fork and return over confirmed electrical links, binding strands on a caught operator, seal and discharge around a charged source. |
| HandCastAbilityThreeJS | Paired flux ribbons, ice nose with splinters, translucent shield skin and facets breaking from a spent barrier. |
| AvatarCastingAbilitiesThreeJS | Swept and tapered ribbons along actual silk, spit and shell trajectories, at the Regent's downdraft marks, and behind the operator's roll, hop and field-kit steps. |
| SamuraiThirdPersonTemplateThreeJS | Rotating target seal at a committed Latchcut mark; rising and withdrawing hoops on the Regent and sight posts. |
| SoldierThirdPersonThreeJS | Closing blades on the selected mark, cutting pulses on Shearwake and a seal-to-column release under a paid airstrike. |
| GeometryPainterThreeJS | Cloth folds and their light share angular phase on the shelter, personal barrier and Matron nest membrane. |
| SnowSystemThreeJS | Figure-eight frost flecks constrained to the travelled length of a Rime Pump bolt. |

Source copies of the notices are under `assets/fx/licenses/`. The complete notices follow so both the Pages credits and the standalone HTML carry them.

**Pixelfx and the Sprite Fusion adaptations**

~~~text
MIT License

Copyright (c) 2026 Patch
Copyright (c) 2026 Hugo Duprez

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
~~~

**Pixelfx upstream notice**

~~~text
# Notices

**Hugo Duprez.** `src/core/sim.js` and the effects that say so at the top of their file adapt Sprite Fusion's
open-source pixel art VFX (https://www.spritefusion.com/pixel-art-vfx), Copyright (c) 2026 Hugo Duprez, MIT License.

**Hollow Crown.** `src/core/act.js` adapts how Hollow Crown plays its skills (poses on 12 fps steps, hit-stops, the springy
straw target), from
https://github.com/rehan-remade/hollow-crown, Copyright (c) 2026 rehan-remade, MIT License.

**Patch Pixel.** The font in `gallery/fonts` is Patch's own and is not covered by this repository's MIT license. See
`gallery/fonts/NOTICE.md`.
~~~

**Casting, environment and combat recipes (identical licence in all thirteen repositories)**

~~~text
MIT License

Copyright (c) 2026 mohamedachrefelouafi

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
~~~

## Outdoor city meshes and architecture

The following ranges share `models/vehicles.bin` with the two Kenney cars. All fifteen models below are [Poly Haven CC0 1.0](https://polyhaven.com/license). Pixel dimensions: **not applicable**; these are reduced silhouettes with city surface materials and no source images. Dimensions are the in-game bounds, not the bounding box of a download containing multiple variants.

| Packed range | Original model, author and source | Triangles | Live outdoor placement | Placed dimensions, X × Y × Z (m) |
|---|---|---:|---|---|
| `HOLE` | [Water Manhole Cover](https://polyhaven.com/a/water_manhole_cover) — Raunox | 1212 | Frame and lid at pavement steam vents and between road wheel tracks; nonblocking | 0.72 × 0.008 × 0.72; relief 0.006 above road |
| `CORD` | [Concrete Road Barrier 02](https://polyhaven.com/a/concrete_road_barrier_02) — Amal Kumar | 260 | Existing crushable cordons and shelter/extract arcs | 2.0–4.4 × 0.9–1.0 × 0.5–0.6 |
| `SACK` | [Trashbag](https://polyhaven.com/a/trashbag) — Benny Weimer | 540 | Sparse kerb and wreck rubbish and existing bag groups at service walls and cargo stops | 0.55 × 0.56 × 0.50 single; variable groups |
| `LAMP` | [Street Lamp 02](https://polyhaven.com/a/street_lamp_02) — Josh Dean | 1369 | Iron bracket and housing mounted on the street mast with a separate emissive lens | 0.48 × 2.08 × 1.00 bracket |
| `SLAT`, `LEGS` | [Modular Street Seating](https://polyhaven.com/a/modular_street_seating) — Stuart Attenborrow | 376 + 960 | First slatted bay, iron supports and arms; pavement, bus shelters, park paths and squares | 1.92 × 0.86 × 0.67 assembled |
| `HYDR` | [Fire Hydrant](https://polyhaven.com/a/fire_hydrant) — Gonçalo Felício | 2698 | Clean body, three caps and chain in the single-cell crushable pavement kit | 0.38 × 0.86 × 0.43 |
| `CAB1` | [Utility Box 01](https://polyhaven.com/a/utility_box_01) — James Ray Cock | 1413 | Crushable kerb cabinet with status lamp and sign plate | 0.76 × 1.4 × 0.5 |
| `CAB2` | [Utility Box 02](https://polyhaven.com/a/utility_box_02) — James Ray Cock | 1701 | Service-wall meter cabinet with a separate conduit | 0.75 × 1.15 × 0.3 |
| `BINS` | [Metal Trash Can](https://polyhaven.com/a/metal_trash_can) — GurJas Studios | 454 | Clean can, leaning lid and handles; kerbs, market edge and carpark perimeter | 0.77 × 0.90 × 0.56 |
| `SCON` | [Security Light](https://polyhaven.com/a/security_light) — Maximilian Schuster | 316 | Metal housing at service doors; separate bulb and existing light | 0.32 × 0.34 × 0.41 |
| `CLAY` | [Planter Pot Clay](https://polyhaven.com/a/planter_pot_clay) — Amal Kumar | 220 | Frontage pots supporting existing outdoor shrub and grass cards | 0.32–0.48 wide; 0.29–0.43 high |
| `FLOD` | [Flood Lights](https://polyhaven.com/a/flood_lights) — James Ray Cock | 735 | One worklight head, handle and yoke on shelter, cordon and extract masts | 0.65 × 0.80 × 0.47 per head |
| `DOLY` | [Hand Truck](https://polyhaven.com/a/hand_truck) — Mutanzom3D | 724 | Two-wheel hand truck staged along the lower quay | 0.58 × 1.30 × 0.62 |
| `CART` | [Industrial Storage Cart](https://polyhaven.com/a/industrial_storage_cart) — Jule Bielitz | 2496 | Retaining-wall side of the lower quay, clear of the waterside walk | 1.45 × 1.36 × 0.94 |
| `DRUM` | [Barrel 03](https://polyhaven.com/a/barrel_03) — Serhii Khromov | 206 | Drum groups in dockside frontages, service alleys, quay and shelter supplies | 0.58 × 0.90 × 0.58 |

Verified on 2026-11-28 against the official files API; only each 1K manifest's glTF and referenced geometry buffer were needed. Rebuild with `python tools/props.py SCRATCH/raw assets/models/vehicles.bin` after supplying these verified inputs (see the packer for offline dependencies). It appends PRP1 without changing the original CAR1 bytes.

| API manifest | glTF MD5 / SHA-256 | Geometry buffer MD5 / SHA-256 |
|---|---|---|
| [water_manhole_cover](https://api.polyhaven.com/files/water_manhole_cover) | `a8efd69493f5919ca44b2e56df448500` / `9d692740cb6e70cee977a6ccb54a270271b81250b47468e9ef6387bd58215cf9` | `5262562d69ba05d21228aec9f5b0306d` / `ada713d1f6f879164d3475e2ee18d69b4c4ecc8f100126e3921b7b3ea42c9267` |
| [concrete_road_barrier_02](https://api.polyhaven.com/files/concrete_road_barrier_02) | `4e6ba4903224a56a2dc3ce4126529c1e` / `52d13b5105ce861db5dd1413a1a924ad5594dee5a8eb37dbe1a9df441fcd7caf` | `205f6effdf30936bd1db4ea7d56e179c` / `254ee05467733e224e127dc76e019e5b5211c0da4248fa3fc75117ec005d7c90` |
| [trashbag](https://api.polyhaven.com/files/trashbag) | `c29158e170beeeb6bb518fe8d4407fe5` / `22202e1ec48d924577584dce6751d5ab198fd7c0aee44602e9a7317b5b60a4a7` | `ad6ebbf5b9aa0179feeea87a4bd289a3` / `7bfac5b9c39a058af347944b437f712718ec129ec883c16339179862cc155fe2` |
| [street_lamp_02](https://api.polyhaven.com/files/street_lamp_02) | `94023fbd7e6392d9276d91ca36c00144` / `3a8a42486c5dc4538a8b44aeeef502c64a1c9d0d42fa5610e37886c355337ff8` | `5c89269a65d65cdb33d018012f003ef7` / `e544c04855dcf728ff2724f691f6784690b8ba3ac323a9a332e56b271ffe1d7c` |
| [modular_street_seating](https://api.polyhaven.com/files/modular_street_seating) | `350ccab60ac6ed46009c6bd578cf212f` / `ae0c5b89927446dd3c3dc8fc021c5a6042448b785f340affaa132307d8a7b18d` | `5c0426b5068d5d41f0a301035ecac9ab` / `968558aa808b6cf74783b375d32a346a4de2ce9c118c0f17fba24c6999f03547` |
| [fire_hydrant](https://api.polyhaven.com/files/fire_hydrant) | `85c3205fe0cdb2b23390ee1205d035c3` / `aaca81b2904e6e5f1fb10a854c7b9a921232624387d1f8757b5c6bdaedcd9eb0` | `636cd237cd1c9a793e3fc3edbf7f6a15` / `a3c7ed023bc4aff190902764326e7f83ae1a108f6bac2a1b637c38a8e03eb516` |
| [utility_box_01](https://api.polyhaven.com/files/utility_box_01) | `a9154d210827ea508c59cb5917ca1d0f` / `5b9f8c45f2640c9dd831dc3450529e45b24c987208ddcf73010fe717ce8c454e` | `5fa84789b367c3f04786e3ba92333c50` / `e4249eb754d7802154eed36bb12070dc24c90fc331f355d60ef7570d61fc0f5c` |
| [utility_box_02](https://api.polyhaven.com/files/utility_box_02) | `e73af61886eedd147d66e7e295543142` / `d3f87ce0852709498602f6a096be99a9e13f0ac2619f99edcebad9e89f9faf00` | `bff3e7d9375d8c5ea5723ad007e45258` / `0f0a3f8ecc0358e36e97120aa752c2456a78bf922671e6f77e402b0aa58ecfce` |
| [metal_trash_can](https://api.polyhaven.com/files/metal_trash_can) | `c322802832a61ad7b17711dfbbc52e6b` / `ccdc55ecfe43db2174c9257891e92551882a874564bb9a7908cafc5268b46c0c` | `fbde1679a66ea644223b97ebc8336a77` / `a9b9f526b655bef865933335f2cfc8c8f0bd1a35fda05b290a93e3061f2b6c8a` |
| [security_light](https://api.polyhaven.com/files/security_light) | `727025a49f3ccbbf14905b577190932b` / `d82d2191df1e30a75c2f2ce07a8abefcd52b0e8eabc819e2ac854da0f16fba18` | `396e444f26305c6bc7ad0747ee3f899e` / `3d45d473d7ad4ace4ce93790db96dd7d6decbd0180b59a7a2774c690594e70e2` |
| [planter_pot_clay](https://api.polyhaven.com/files/planter_pot_clay) | `1c78fcfd6144747c97e2b822a6229c0d` / `f2989068dcff9737c9f3d49d435b70e36d553822ac87134daac055ae9706af1e` | `93aa55f6378a47c3e2d03eb5b98da8b0` / `effd0a038a75a054e55e2f5f71a84c57c1c6efc4e453ae3e62d4ce5167a2913c` |
| [flood_lights](https://api.polyhaven.com/files/flood_lights) | `376e53168b4b87c3e99e03148ee70b98` / `faf02ca575fa632bbd8e27d545b86b81ab1a2cc4739528166844b7e7732a0683` | `bf505feb54130cc9b49ae7f2e3009e09` / `91a47bc265472ac1464216f2a62800bdda99c905ec46e1cfafb7510395351b69` |
| [hand_truck](https://api.polyhaven.com/files/hand_truck) | `9f0d19a6fc0418571c9bb8ac6a9527ce` / `303029ba829f2975ebed80f6f36e38d57cec87379e7214fcfb7d8e6e921c8e58` | `ee7c3a8a47349187da8d605900aac5bf` / `2a7ca50cdfac207defa68f71600f37e7cdd05d35bc94139df5269ea7d8b7a214` |
| [industrial_storage_cart](https://api.polyhaven.com/files/industrial_storage_cart) | `00a94d9dff97c2c18c7c37764f812d6c` / `f420b66b2e56513542b9598f038eb5f5ce120746735997807e58552049884043` | `22c80526ee820188a193b4ea0b91fc2f` / `ae46bc3aceda8234515054b3b4595db14e7eb72148100b5c2cafe1de7393410c` |
| [barrel_03](https://api.polyhaven.com/files/barrel_03) | `204eec2159a38a1dc4b826ef255f9468` / `80e2faf48b7423bb522b573e459d99c5656a16763285ec8268e957fc7d41f9b8` | `6993587e3ef8e0603334e615ab292288` / `10f3202e9ac9acf8dd896f1562c64db58311ffef89efb402d8433e03ad486427` |

The following architectural recipes are adaptations of software by **mohamedachrefelouafi**. No third-party mesh, image, audio, font, editor or Three.js runtime from those projects is distributed here.

| MIT repository, pinned source | Outdoor recipe used in Meridian |
|---|---|
| [CyberPunkProceduralBuildingsThreeJS](https://github.com/achrefelouafi/CyberPunkProceduralBuildingsThreeJS/tree/ddd79418641576c1ddf966e4c457622066688548) · `ddd79418641576c1ddf966e4c457622066688548` | Wire crossarms, insulators and transformer; sagging lanterns; bracketed condenser, junction and drip outlet; vending display; tank bands, dish plinth and antenna base; tenement projections and cages, rare porthole pods, tower fins and halo. Three single-stroke glyphs form the TEA board. |
| [CyberCityThreeJS](https://github.com/achrefelouafi/CyberCityThreeJS/tree/f16228563b14a4733a5bd233c44598598ef5b9c5) · `f16228563b14a4733a5bd233c44598598ef5b9c5` | Floor-aligned lit ledges, stepped mechanical crown, unequal bundled shafts, slotted slab and fin/halo profile; glazed service bridges between shell faces. |
| [BuildingGeneratorThreeJS](https://github.com/achrefelouafi/BuildingGeneratorThreeJS/tree/74cb71b0db1efa894a9763fba3ae67ca8ea54547) · `74cb71b0db1efa894a9763fba3ae67ca8ea54547` | Tenement ground-bay decisions for partly lowered shutters and open display windows, with a separate upper window-cage probability. Placement rules only. |
| [ProceduralBuildingsThreeJS](https://github.com/achrefelouafi/ProceduralBuildingsThreeJS/tree/6c19f1b1f14408353989ad26cda27f1e1ede5e91) · `6c19f1b1f14408353989ad26cda27f1e1ede5e91` | Enclosed projecting balconies, rounded corner bay and parapet; roof step and dormers on old-town gables. Existing rooftop sign boards retained. |
| [Facade-crafter-threejs](https://github.com/achrefelouafi/Facade-crafter-threejs/tree/a66ba67e0eb1c7df62cb2c3977622481a46c07d8) · `a66ba67e0eb1c7df62cb2c3977622481a46c07d8` | Ground-level vitrine, cornice and sill; terrace awning and backed stools on accepted roadside cafe tables. |
| [BasicProceduralBuilding](https://github.com/achrefelouafi/BasicProceduralBuilding/tree/f97984d1c2e5fae484a6c7d0dc01f721c117a6ba) · `f97984d1c2e5fae484a6c7d0dc01f721c117a6ba` | Alternating ground-bay piers in the door and shop-window rhythm. Actual entrances keep their original locations. |
| [building-configurator-threejs](https://github.com/achrefelouafi/building-configurator-threejs/tree/49c1fe0f06e281f2af4ccdba339a829d939fc899) · `49c1fe0f06e281f2af4ccdba339a829d939fc899` | Entrance canopy with soffit lights, paired podium supports and planted terraces on setback roofs. |
| [PoleGeneratorThreeJS](https://github.com/achrefelouafi/PoleGeneratorThreeJS/tree/d4e0deec65320c4763187fdf28e3f2cec640e22d) · `d4e0deec65320c4763187fdf28e3f2cec640e22d` | Quadratic cable sag at four intervals between attachments; three parallel conductors on street runs, plus catenary and lantern strings. |
| [VegetationGeneratorThreeJS](https://github.com/achrefelouafi/VegetationGeneratorThreeJS/tree/f6c26004c0763011248a65725a56ed28339fdf91) · `f6c26004c0763011248a65725a56ed28339fdf91` | Wall-plane runner, drooping side stems and paired leaf clusters on low-danger and fringe service walls and lower quay walls. |
| [GrassSystemThreeJS](https://github.com/achrefelouafi/GrassSystemThreeJS/tree/b236b2a38d9f35daa2ddc7b0152544b10e635d0c) · `b236b2a38d9f35daa2ddc7b0152544b10e635d0c` | Selective moss and damp masks on shallow planting beds, park ground and lower quay masonry, over shipped city surfaces. |

The following notice applies to the plaza hover-car mesh and all ten software sources above:

```text
MIT License

Copyright (c) 2026 mohamedachrefelouafi

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Raid card art and combat samples

`fx/raid-cards.webp` is a static 4 by 4 sheet. The renderer tints a subject inside an existing cast or contact. The first six Pixelfx layers are unchanged.

[Particle Pack 1.1](https://kenney.nl/assets/particle-pack), Kenney Vleugels, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Source ZIP SHA-256 `b631d4b07f7002549fdcf155f01141ad482f79f3440e4e301eed49ce5f1d8958`. Original notice: `fx/licenses/raid-cards/Kenney.txt`. Filter template contributors: Indigo Ray, Craig Nisbet, Zoltan Erdokovy, Heliagon, ThreeDee, Killst4r and Tim2501. Sources below are `PNG (Transparent)/<name>.png`; the sheet preserves tone and alpha separately, reduced to 120 px with a gutter in each cell.

| Cell | Source | Raid use |
|---|---|---|
| 0, 1, 2 | `smoke_10`, `twirl_02`, `magic_02` | Breach rim, vortex currents, marked ground seal |
| 3, 4 | `light_03`, `fire_02` | Organic projectile skin and hot marker/cinder seam |
| 5, 6 | `smoke_08`, `smoke_05` | Lob trails and toxic vents; wall dust, blood mist and cloud vapor |
| 7, 8 | `scorch_02`, `fire_01` | Burn footprint and rising blast/fire lobes |
| 9, 10 | `spark_06`, `trace_05` | Electrical leader and wound cast filaments |
| 11, 12 | `dirt_02`, `star_01` | Ejected material at the lip of a surface scar; field burst flecks |
| 13 | [Ice 003](https://ambientcg.com/a/Ice003), ambientCG / Lennart Demes, CC0 1.0 | Color, displacement and roughness on Rime impacts and Brine Locker ice; [1K JPG archive](https://ambientcg.com/get?file=Ice003_1K-JPG.zip) SHA-256 `df5279cdfd8b2f9adac595086bc5a17a96492647eabd9459d2ccb77358f86325`. Contrast-adjusted, packed into RGB. [License](https://docs.ambientcg.com/license/); `fx/licenses/raid-cards/Ice003.txt`. |
| 14 | `spark_02` | Last Brood breach interior |

The following Oggs under `audio/raid/` are unmodified files from `Audio/` in Kenney's archives. All are by Kenney (Kenney Vleugels), CC0 1.0. The three original pack notices accompany the files.

| Source | Downloaded ZIP SHA-256 | Original filename and event |
|---|---|---|
| [sci-fi-sounds](https://kenney.nl/assets/sci-fi-sounds) | `119340f351a5098ad814f78719438c0da355a9ce8a4c8a3af6a8d48aa3d49e04` | `laserLarge_000.ogg` → `rail`, `slime_000.ogg` → `spit`, `lowFrequency_explosion_001.ogg` → `blast`, `explosionCrunch_000.ogg` → `pop` |
| [impact-sounds](https://kenney.nl/assets/impact-sounds) | `029d734af1582474edf3a694d1b0cebc97c1c152f2f39fa34d4c2bafc5de77f8` | `impactPlate_heavy_000.ogg` → `slam`, `impactSoft_heavy_000.ogg` → `thump`, `impactMetal_light_000.ogg` → `clank`, `impactPunch_medium_000.ogg` → `hurt`, `impactSoft_medium_000.ogg` → `kill`, `impactPunch_heavy_000.ogg` → `killbig` |
| [rpg-audio](https://kenney.nl/assets/rpg-audio) | `6dbeaf8544da958d8f2adcb4a4a4b76c1ade34a05f8ab9edccd327da7375f38b` | `knifeSlice.ogg` → `slash`, `knifeSlice2.ogg` → `slash3`, `cloth4.ogg` → `dash`, `metalLatch.ogg` → `deploy`, `doorOpen_1.ogg` → `door`, `creak3.ogg` → `rattle`, `handleCoins2.ogg` → `coin` |

`audio/raid/rifle-attack.ogg` (shot) and `cg1-attack.ogg` (sentry): from [Chaingun, pistol, rifle, shotgun shots](https://opengameart.org/content/chaingun-pistol-rifle-shotgun-shots), copyright Michel Baradari (apollo-music.de), submitted by qubodup, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Source `shots/rifle.wav` and `shots/cg1.wav` in [shots.7z](https://opengameart.org/sites/default/files/shots.7z), SHA-256 `4a5d78c7520396a4a1da7617d56c456031ac0041c77cb90a019fd75918bfb618`. Mixed to mono, cut to the first 220 ms / 170 ms respectively (no reload), faded the tail and encoded as Vorbis. Original `info.txt` is `audio/raid/shots-LICENSE.txt`.

The Rime Pump's three facets also use the Ice 003 cell. Folded shields sample the existing Meridian `weave-color.webp`; the Matron's nest samples `membrane-color.webp` instead. Both tiles are project art from the Meridian entry above. Neither is a new generation.

## Navigation

Recast Navigation for JavaScript 0.44.0, including its WebAssembly binding, by Isaac Mason (MIT). Recast and Detour by Mikko Mononen (zlib). Both notices follow.

The MIT License

Copyright © 2025 Isaac Mason

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

Copyright (c) 2009 Mikko Mononen memon@inside.org

This software is provided 'as-is', without any express or implied
warranty.  In no event will the authors be held liable for any damages
arising from the use of this software.

Permission is granted to anyone to use this software for any purpose,
including commercial applications, and to alter it and redistribute it
freely, subject to the following restrictions:

1. The origin of this software must not be misrepresented; you must not
claim that you wrote the original software. If you use this software
in a product, an acknowledgment in the product documentation would be
appreciated but is not required.
2. Altered source versions must be plainly marked as such, and must not be
misrepresented as being the original software.
3. This notice may not be removed or altered from any source distribution.

- `ui/meter-sources.webp` — Original operator-meter attack, hazard and recovery pictograms generated for this project with GPT Image 2.6 via Niuma (2026-12-02). Sixteen silhouettes cut from one high-quality sheet, centered and reduced to white alpha masks for runtime tint. Prompt, unmodified PNG and packing script: `art-x-meter-icons/` at the repository root.

## In-raid bonus items

`ui/raid-bonuses.webp` — 52 original flat, full-colour item pictures generated for Mimic Protocol on December 2, 2026, with `gpt-image-2.6` through the authorized Niuma Images workflow. The HUD, item surfaces and world pickups share cells. Black grounds were removed locally and the pictures were centered and packed without repainting. The [used-assets ledger](../art-x-acc-tex/ledger.md) identifies the prompt, unmodified provider PNG and shipped cell for each item, including the rejected first Spindle Reel. Review replacements for Salvage Hem and Second Cycle were generated with the same model and workflow; the ledger retains all three additional original outputs and identifies the two shipped cells.

## Bestiary portraits

`ui/bestiary.webp` contains 19 stills of DarkSignal’s own procedural bodies: the practice dummy and 18 monsters. `tools/bestiary-portraits.mjs` poses `Scene.drawEnemy` and renders the game’s primitive meshes, colours and emissive parts against transparency at a fixed three-quarter angle. The journal uses the same alpha channel for locked silhouettes.

`ui/raid-bindings.webp` — 56 original sensor, effector, advanced-pair and stock pictograms generated for this project through the Niuma image workflow. The second 8 × 8 atlas adds open brackets, chevrons and double rails for monochrome recognition. The original PNG, prompt, packer and 18 px proof are in `art-x-item-runes/`. The existing bonus atlas retains its supply positions.
