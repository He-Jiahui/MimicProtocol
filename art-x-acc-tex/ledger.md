# X-ACC-TEX-1 · Used-assets ledger

All requests: December 2, 2026 (America/Los_Angeles), installed `imagegen-niuma` helper, Niuma Images generations, model `gpt-image-2.6`, quality `high`, requested `1024x1024`, one new original per request. Each sheet is divided into separate item textures. No external visual inputs or third-party source images. Only the packed WebP ships to the game; original byte-for-byte responses and exact prompts are kept here for provenance.

## Generation requests

| Prompt (exact submitted text) | Unmodified provider output | Actual pixels | SHA-256 of output |
| --- | --- | --- | --- |
| [carry](prompts/carry.txt) | [PNG](originals/carry.png) | 1254 × 1254 | `db6f6355e3d20f9d3f005ea37dbda26523111ab31b9a6543c974687d4c09b833` |
| [case](prompts/case.txt) | [PNG](originals/case.png) | 1254 × 1254 | `676bfec68c8aa7b6e96a37691ea8de58c8ea3288a689e30eb8d6a54d18bbf262` |
| [contact](prompts/contact.txt) | [PNG](originals/contact.png) | 1254 × 1254 | `4b167729bda1d883ede700f09120efc4c4d4d981e8f3384feece4b98b9933b0e` |
| [descent](prompts/descent.txt) | [PNG](originals/descent.png) | 1254 × 1254 | `d55f1fde47ff6281d39f884b014d56cac407bea8d20be2d9af9ca92b086d806a` |
| [fieldwear](prompts/fieldwear.txt) | [PNG](originals/fieldwear.png) | 1254 × 1254 | `741e0fdfe211889798fcac330edfafdbcf56cd435697e7c1b1267afef97b45d6` |
| [hardware](prompts/hardware.txt) | [PNG](originals/hardware.png) | 1261 × 1247 | `e46afcf631b00cc1da8ae1ad5178c5369c28ac9b48a1fbb7c45e0dfc9b264fe9` |
| [links-a](prompts/links-a.txt) | [PNG](originals/links-a.png) | 1269 × 1239 | `91c0773afc9593631f2700f708daa5f69d28718d3f0428fd7b49f3da61d20f96` |
| [links-b](prompts/links-b.txt) | [PNG](originals/links-b.png) | 1254 × 1254 | `8fecd05882c8b01b1dadf0c2ba34f4c966eb7f6ad98d2d7e748267cc78f0ad57` |
| [links-field](prompts/links-field.txt) | [PNG](originals/links-field.png) | 1254 × 1254 | `e515429d2fe1278f87b3b26659cde4cdba692b1ab371aa9ab053da56be51e348` |
| [medical](prompts/medical.txt) | [PNG](originals/medical.png) | 1254 × 1254 | `1d5f954e1d48889b8be698f0f93b573e9d1293b4c672e72b821c80876a967dc9` |
| [spindle-reel-r2](prompts/spindle-reel-r2.txt) | [PNG](originals/spindle-reel-r2.png) | 1254 × 1254 | `f252d76476e5a0164135566321783617ab228b93f5d8d389839db6673e51bb0a` |
| [salvage-hem-r2](prompts/salvage-hem-r2.txt) | [PNG](originals/salvage-hem-r2.png) | 1254 × 1254 | `e8d339804d2b0a8fbd5c45aee71463786b1058a2a077772e406478d811db844e` |
| [second-cycle-r2](prompts/second-cycle-r2.txt) | [PNG](originals/second-cycle-r2.png) | 1254 × 1254 | `9828a82c5c0432378b5aefb0f9e2293b31415f88e2cc3be719c5690d08c93ebf` |
| [salvage-hem-r3](prompts/salvage-hem-r3.txt) | [PNG](originals/salvage-hem-r3.png) | 1254 × 1254 | `1883f1f5e504fb8e7fbdb045e3203f3858fbf11b663b5dbe27a5e5338dd20ad3` |

Original X-ACC-TEX-1: ten initial requests, one fresh single-item revision, eleven successful outputs; no rejected models, timeouts, automatic retries, or alternate providers. The first Spindle Reel in `descent.png` is retained as **FAIL** and was not shipped. No monetary charge is inferred from successful delivery.

Review X-REV-ACC-TEX-1 added three successful fresh single-item requests on December 2 with the same settings. The first Salvage Hem (fieldwear sheet) depicted attracted Credits; R2 removed that but resembled medical supplies and is **not shipped**. R3 replaces it. Second Cycle R2 replaces a false contact cue in `links-b.png`. Fourteen successful requests across both packages. The table below lists only the shipped originals. [Review comparisons and verdicts](review-t457u.md).

## Shipped item cells

Each source and prompt is relative to this ledger. Cell column and row start at zero. All cells are 96 × 96 within [`assets/ui/raid-bonuses.webp`](../assets/ui/raid-bonuses.webp); [crops.json](crops.json) gives the exact source rectangle in pixels. Rebuild using [pack.py](pack.py) with Pillow and Node; no network or generation is needed to repack. Effect descriptions: [catalog](catalog.md). Independent comparison: [review](review.md).

| Source item ID | Exact prompt | Provider output | Shipped WebP cell (x,y) |
| --- | --- | --- | --- |
| `split_filament` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (0,0) |
| `follow_charge` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (1,0) |
| `aftershock_lattice` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (2,0) |
| `return_draw` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (3,0) |
| `scoring_bit` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (4,0) |
| `stall_pin` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (5,0) |
| `drag_hook` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (6,0) |
| `meridian_pulse` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (7,0) |
| `thermite_thread` | [contact](prompts/contact.txt) | [contact.png](originals/contact.png) | (0,1) |
| `cadence_spring` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (1,1) |
| `coolant_spine` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (2,1) |
| `reach_collar` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (3,1) |
| `crit_lattice` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (4,1) |
| `impact_reserve` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (5,1) |
| `hardlight_weave` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (6,1) |
| `thorn_mesh` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (7,1) |
| `slip_ward` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (0,2) |
| `stride_capacitor` | [hardware](prompts/hardware.txt) | [hardware.png](originals/hardware.png) | (1,2) |
| `plate_reserve` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (2,2) |
| `stride_oils` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (3,2) |
| `ablative_film` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (4,2) |
| `rime_plate` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (5,2) |
| `second_skin` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (6,2) |
| `quiet_suture` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (7,2) |
| `echo_step` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (0,3) |
| `salvage_hem` | [salvage-hem-r3](prompts/salvage-hem-r3.txt) | [salvage-hem-r3.png](originals/salvage-hem-r3.png) | (1,3) |
| `ghost_veil` | [fieldwear](prompts/fieldwear.txt) | [fieldwear.png](originals/fieldwear.png) | (2,3) |
| `cage_current` | [links-a](prompts/links-a.txt) | [links-a.png](originals/links-a.png) | (3,3) |
| `cold_bus` | [links-a](prompts/links-a.txt) | [links-a.png](originals/links-a.png) | (4,3) |
| `shatter_veil` | [links-a](prompts/links-a.txt) | [links-a.png](originals/links-a.png) | (5,3) |
| `tow_line` | [links-a](prompts/links-a.txt) | [links-a.png](originals/links-a.png) | (6,3) |
| `residual_grid` | [links-b](prompts/links-b.txt) | [links-b.png](originals/links-b.png) | (7,3) |
| `banked_pulse` | [links-b](prompts/links-b.txt) | [links-b.png](originals/links-b.png) | (0,4) |
| `open_interval` | [links-b](prompts/links-b.txt) | [links-b.png](originals/links-b.png) | (1,4) |
| `second_cycle` | [second-cycle-r2](prompts/second-cycle-r2.txt) | [second-cycle-r2.png](originals/second-cycle-r2.png) | (2,4) |
| `kiln_shell` | [links-field](prompts/links-field.txt) | [links-field.png](originals/links-field.png) | (3,4) |
| `clear_band` | [links-field](prompts/links-field.txt) | [links-field.png](originals/links-field.png) | (4,4) |
| `blade_fragment` | [links-field](prompts/links-field.txt) | [links-field.png](originals/links-field.png) | (5,4) |
| `seam_wreckage` | [links-field](prompts/links-field.txt) | [links-field.png](originals/links-field.png) | (6,4) |
| `med_standard` | [medical](prompts/medical.txt) | [medical.png](originals/medical.png) | (7,4) |
| `med_field` | [medical](prompts/medical.txt) | [medical.png](originals/medical.png) | (0,5) |
| `med_trauma` | [medical](prompts/medical.txt) | [medical.png](originals/medical.png) | (1,5) |
| `med_stabilizer` | [medical](prompts/medical.txt) | [medical.png](originals/medical.png) | (2,5) |
| `med_prologue` | [descent](prompts/descent.txt) | [descent.png](originals/descent.png) | (3,5) |
| `spindle_reel` | [spindle-reel-r2](prompts/spindle-reel-r2.txt) | [spindle-reel-r2.png](originals/spindle-reel-r2.png) | (4,5) |
| `wickerbrace_ampoule` | [descent](prompts/descent.txt) | [descent.png](originals/descent.png) | (5,5) |
| `descent_line` | [descent](prompts/descent.txt) | [descent.png](originals/descent.png) | (6,5) |
| `pack_issue` | [carry](prompts/carry.txt) | [carry.png](originals/carry.png) | (7,5) |
| `pack_patrol` | [carry](prompts/carry.txt) | [carry.png](originals/carry.png) | (0,6) |
| `pack_ranger` | [carry](prompts/carry.txt) | [carry.png](originals/carry.png) | (1,6) |
| `xp` | [carry](prompts/carry.txt) | [carry.png](originals/carry.png) | (2,6) |
| `accessory_case` | [case](prompts/case.txt) | [case.png](originals/case.png) | (3,6) |
