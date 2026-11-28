// Plant billboards. A tree is a whole-tree card that turns about its trunk to face the viewer (the
// key light, in the shadow pass) under two drooping canopy layers that carry it from above. A shrub
// or a tuft is three crossed cards leaning apart from one root, under a cap seen from above. Wind bows
// every plant from its root in gusts that cross the district, and ruffles the leaves inside a card.
import { PATCH_CELL, PATCH_FLOATS } from '../sim/planting.js';

// Layers of the card array, in FOLIAGE_PATHS order (render/assets.js).
export const CARD = { TREE: 0, CROWN: 2, SHRUB: 4, SHRUB_TOP: 5, TUFT: 6, BLADES: 7, TUFT_TOP: 8 };
// Vertices per instance: a 6-step trunk card and two 4 x 4 canopy layers; 3 crossed 4-step cards and a 2 x 2 cap.
export const TREE_VERTS = 36 + 2 * 96,
  UNDER_VERTS = 72 + 24;

const card = /* wgsl */ `
@group(1) @binding(0) var foliage: texture_2d_array<f32>;
@group(1) @binding(1) var leafSampler: sampler;
struct CardOut {
  @builtin(position) pos: vec4f,
  @location(0) world: vec3f,
  @location(1) uv: vec2f,
  @location(2) normal: vec3f,
  @location(3) @interpolate(flat) grade: vec4f,  // layer, tone, how much of a canopy layer shows, time
  @location(4) ruffle: vec2f,                    // leaf movement inside the card (uv), its phase
}
fn quad(id: u32) -> vec2f {
  let corners = array<vec2f,6>(vec2f(0,0),vec2f(1,0),vec2f(0,1),vec2f(0,1),vec2f(1,0),vec2f(1,1));
  return corners[id % 6u];
}
// Slow gust fronts travel down one bearing with a faster ripple inside them. push is the lean, in
// shares of a plant's full travel: a steady set downwind that grows with the gust, and a swing about it.
struct Wind { push: vec2f, gust: f32 }
fn windAt(p: vec2f, phase: f32) -> Wind {
  let t = G.camPos.w;
  let bearing = vec2f(.84,.54);
  let side = vec2f(-bearing.y,bearing.x);
  let along = dot(p,bearing);
  let across = dot(p,side);
  let front = .5+.5*sin(along*.085 - t*.8 + 1.6*sin(across*.05 + t*.21));
  let ripple = .5+.5*sin(along*.33 - t*2.1 + across*.12);
  let gust = .28 + .52*front*front + .20*ripple;
  let swing = sin(t*2.7 + phase + along*.8)*(.4+.6*gust);
  let yaw = sin(t*1.9 + phase*1.7 + across*.6)*.14;
  return Wind(bearing*(gust*.62+swing*.38) + side*yaw, gust);
}
// A tree: root.w turns its canopy and picks a mirrored trunk; air is exposure and card variant.
fn treeVertex(id: u32, root: vec4f, form: vec4f, air: vec4f, facing: vec2f, fade: f32) -> CardOut {
  let broad = air.y > .5;
  let wind = windAt(root.xz, root.w);
  let reach = .06*air.x*form.y;
  var v: CardOut;
  var layer = select(${CARD.TREE}.,${CARD.TREE + 1}.,broad);
  var show = 1.;
  if (id < 36u) {
    let c = quad(id);
    let t = (f32(id/6u)+c.y)/6.;
    let s = c.x-.5;
    let right = vec2f(facing.y,-facing.x);
    // The trunk bows from its foot; the crown also rocks across the card a little later than the bow.
    let lean = wind.push*(reach*t*t);
    let rock = sin(G.camPos.w*1.5 + root.w + t*4.)*.012*air.x*form.y*smoothstep(.3,.8,t);
    let across = right*(s*form.x+rock);
    v.world = root.xyz + vec3f(across.x+lean.x, t*form.y - dot(lean,lean)/max(form.y,.1), across.y+lean.y);
    v.uv = vec2f(select(c.x,1.-c.x,fract(root.w*.731) > .5), 1.-t);
    let n = right*(s*1.5) + facing*.55;
    v.normal = vec3f(n.x,.25+t*.8,n.y);
    v.ruffle = vec2f(.0058*air.x*(.45+.55*wind.gust)*smoothstep(.2,.5,t), root.w*5.);
  } else {
    let d = id-36u;
    let low = d >= 96u;
    let cell = (d%96u)/6u;
    let ab = (vec2f(f32(cell%4u),f32(cell/4u))+quad(d))*.5-1.;
    let r2 = dot(ab,ab);
    // Crown radius in card widths; the two layers' heights in card heights.
    let crown = select(vec3f(.50,.90,.68),vec3f(.47,.88,.62),broad);
    let a = root.w + select(0.,2.2,low) + sin(G.camPos.w*.7+root.w)*.05*air.x;
    let turned = vec2f(ab.x*cos(a)-ab.y*sin(a), ab.x*sin(a)+ab.y*cos(a));
    let radius = crown.x*form.x*select(.78,1.,low);
    let h = select(crown.y,crown.z,low);
    let lean = wind.push*(reach*h*h);
    // The rim of each layer lifts and drops as the gust passes under it.
    let flap = sin(G.camPos.w*2.4 + root.w*3. + ab.x*2.3 + ab.y*1.7 + f32(low))*.022*air.x*form.y*r2*(.5+.5*wind.gust);
    v.world = root.xyz + vec3f(turned.x*radius+lean.x, form.y*h - .32*radius*r2 + flap, turned.y*radius+lean.y);
    v.uv = ab*.5+.5;
    v.normal = vec3f(turned.x*.8,1.-.3*r2,turned.y*.8);
    v.ruffle = vec2f(.0048*air.x*(.45+.55*wind.gust), root.w*5.+f32(low)*2.);
    layer = select(${CARD.CROWN}.,${CARD.CROWN + 1}.,broad);
    show = fade;
  }
  v.grade = vec4f(layer,form.w,show,G.camPos.w);
  return v;
}
// Shrubs and grass: three cards through one root, 60 degrees apart, each leaning out from it. They
// stand nearly upright at eye level and open into a rosette under a high camera (open 0..1), so a
// clump never shows as a thin cross. Grass travels far in the wind, shrubs less.
fn understoryVertex(id: u32, root: vec4f, form: vec4f, air: vec4f, open: f32) -> CardOut {
  let grass = form.z > 1.5;
  let wind = windAt(root.xz, root.w*2.3);
  let travel = wind.push*(select(.13,.46,grass)*air.x*form.y);
  var v: CardOut;
  var layer = select(${CARD.SHRUB}.,select(${CARD.TUFT}.,${CARD.BLADES}.,form.y > form.x*.9),grass);
  if (id < 72u) {
    let plane = id/24u;
    let c = quad(id);
    let t = (f32((id%24u)/6u)+c.y)/4.;
    let s = c.x-.5;
    let a = root.w + f32(plane)*1.0471976;
    let side = vec2f(cos(a),sin(a));
    let out = vec2f(-side.y,side.x)*select(1.,-1.,plane == 1u);
    let lean = select(mix(.20,.30,open)*form.x, mix(min(.30*form.x,.36*form.y),min(.32*form.x,.6*form.y),open), grass);
    let splay = lean*(.88+.12*sin(root.w*7.+f32(plane)));
    let bow = travel*pow(t,1.6);
    let xz = side*(s*form.x) + out*(t*t*splay) + bow;
    v.world = root.xyz + vec3f(xz.x, t*form.y - .5*dot(bow,bow)/max(form.y,.05), xz.y);
    v.uv = vec2f(select(c.x,1.-c.x,plane == 1u), 1.-t);
    // Light a volume, rather than three flat sheets with a hard seam down the middle.
    v.normal = vec3f(side.x*s*1.5 + out.x*.25, .53+t*.47, side.y*s*1.5 + out.y*.25);
    v.ruffle = vec2f(select(.0050,.0016,grass)*air.x*(.45+.55*wind.gust)*t, root.w*5.+f32(plane));
  } else {
    // The plant seen from above. A shrub's cap of leaves always shows; a tuft's opens only under a
    // high camera, low among its blades, and closes to a point at eye level.
    let d = id-72u;
    let cell = d/6u;
    let ab = vec2f(f32(cell%2u),f32(cell/2u))+quad(d)-1.;
    let r2 = dot(ab,ab);
    let a = root.w+.6;
    let turned = vec2f(ab.x*cos(a)-ab.y*sin(a), ab.x*sin(a)+ab.y*cos(a));
    let radius = select(.46,.56*open,grass)*form.x;
    let bow = travel*select(.72,.2,grass);
    v.world = root.xyz + vec3f(turned.x*radius+bow.x, form.y*select(.80-.24*r2,.34-.2*r2,grass), turned.y*radius+bow.y);
    v.uv = ab*.5+.5;
    v.normal = vec3f(turned.x*.7,1.-.3*r2,turned.y*.7);
    v.ruffle = vec2f(.0045*air.x*(.45+.55*wind.gust), root.w*5.+3.);
    layer = select(${CARD.SHRUB_TOP}.,${CARD.TUFT_TOP}.,grass);
  }
  // Shrub leaves photograph paler than the trees over them.
  v.grade = vec4f(layer,form.w*select(.84,1.,grass),1.,G.camPos.w);
  return v;
}
// high: 0 for a viewer level with the plant, 1 for one well above it.
fn plantVertex(id: u32, root: vec4f, form: vec4f, air: vec4f, facing: vec2f, high: f32) -> CardOut {
  if (form.z < .5) { return treeVertex(id,root,form,air,facing,smoothstep(.12,.42,high)); }
  return understoryVertex(id,root,form,air,smoothstep(.5,.85,high));
}
// Premultiplied colour and coverage. Leaves shift a few texels inside the card, in patches a
// branchlet wide, so a crown shimmers while its outline holds.
fn leafSample(v: CardOut) -> vec4f {
  // An almost edge-on plane has a huge UV derivative along one axis. Do not let that
  // collapse the entire silhouette to a solid coarse mip, leaving a rectangular streak.
  let dx = clamp(dpdx(v.uv), vec2f(-.045), vec2f(.045));
  let dy = clamp(dpdy(v.uv), vec2f(-.045), vec2f(.045));
  let t = v.grade.w;
  let stir = vec2f(sin(t*5.1 + v.uv.y*38. + v.ruffle.y), cos(t*4.3 + v.uv.x*33. + v.ruffle.y*1.3));
  return textureSampleGrad(foliage,leafSampler,v.uv + stir*v.ruffle.x,i32(v.grade.x),dx,dy);
}
// Distant cards keep their coverage as the mips average the gaps between leaves away.
// A card the camera is about to pass through thins out instead of filling the screen.
fn leafCut(v: CardOut, dist: f32) -> f32 { return mix(1.01, mix(.34,.15,smoothstep(18.,110.,dist)), v.grade.z*smoothstep(.9,3.2,dist)); }
`;

const inputs = '@builtin(vertex_index) id:u32, @location(0) root:vec4f, @location(1) form:vec4f, @location(2) air:vec4f';

export const foliageLit =
  card +
  /* wgsl */ `
@vertex fn vs(${inputs}) -> CardOut {
  // Tree cards stand parallel to the screen. The canopy layers show to a camera above the crown and
  // thin away toward eye level, where the card alone is the tree.
  let f = G.camFwd.xz;
  let facing = -normalize(select(f, G.camUp.xz, dot(f,f) < 1e-4));
  let eye = normalize(G.camPos.xyz - (root.xyz + vec3f(0.,form.y*.72,0.)));
  var v = plantVertex(id,root,form,air,facing,eye.y);
  v.pos = G.viewProj*vec4f(v.world,1);
  return v;
}
@fragment fn fs(v: CardOut) -> FOut {
  let texel = leafSample(v);
  if (texel.a < leafCut(v, distance(v.world,G.camPos.xyz))) { discard; }
  if (staticCutaway(v.world, v.pos.xy, min(G.focus.w, 2.0))) { discard; }
  // Stored premultiplied in display space: dividing the filtered sample leaves no dark fringe.
  let leaf = pow(texel.rgb/max(texel.a,.004), vec3f(2.2));
  let n = normalize(v.normal+vec3f((leaf.g-leaf.r)*.9,0.,(leaf.g-leaf.b)*.9));
  let open = 1.-shelter(v.world.xz,v.world.y);
  let wet = open*G.world.w;
  let rough = mix(.84,.65,wet);
  // Deeper, cooler wet greens; the photographed light under the canopy is already in the card.
  let green = pow(leaf, vec3f(.9)) * vec3f(.90,1.08,.86);
  let ink = max(mix(vec3f(dot(green,vec3f(.3,.59,.11))), green, 1.24), vec3f(0.)) * (v.grade.y*1.14*(1.-.13*wet));
  let f0 = vec3f(.026);
  // Sub-pixel leaves transmit light from either side. Keep the broad waxy reflection faint
  // so an entire plane does not flash silver under a lamp or in screen-space reflections.
  let env = mix(.018,.055,open);
  let col = lighting(v.world,n,ink,rough,f0,env) + ink * (G.ambient.rgb * .35 + G.lightCol.rgb * (.11+.20*open)*max(0.,dot(-n,G.lightDir.xyz)));
  return FOut(vec4f(applyFog(col,v.world),depthA(v.world)),surfOut(v.world,n,rough,f0,env));
}`;
export const foliageShadow =
  card +
  /* wgsl */ `
@vertex fn vs(${inputs}) -> CardOut {
  // Turned to the key light, a tree card throws the whole tree; both canopy layers shade the ground.
  let l = G.lightDir.xz;
  let facing = select(normalize(l), vec2f(0.,1.), dot(l,l) < 1e-4);
  var v = plantVertex(id,root,form,air,facing,.6);
  v.pos = G.lightVP*vec4f(v.world,1);
  return v;
}
@fragment fn fs(v: CardOut) { if (leafSample(v).a < leafCut(v,18.)) { discard; } }
`;

export class VegetationPass {
  constructor(device, texture, litModule, shadowModule, sceneLayout, shadowLayout, samples) {
    this.device = device;
    this.storeys = new Map(); // resident tower storeys (sim/towers.js): geometry object -> its plant buffer
    const bgl = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '2d-array' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ],
    });
    this.bind = device.createBindGroup({
      layout: bgl,
      entries: [
        { binding: 0, resource: texture.createView({ dimension: '2d-array' }) },
        {
          binding: 1,
          resource: device.createSampler({
            minFilter: 'linear',
            magFilter: 'linear',
            mipmapFilter: 'linear',
            maxAnisotropy: 4,
          }),
        },
      ],
    });
    const pipeline = (module, globals, shadow) =>
      device.createRenderPipeline({
        label: shadow ? 'plant shadows' : 'planting',
        layout: device.createPipelineLayout({ bindGroupLayouts: [globals, bgl] }),
        vertex: {
          module,
          entryPoint: 'vs',
          buffers: [
            {
              arrayStride: PATCH_FLOATS * 4,
              stepMode: 'instance',
              attributes: [
                { shaderLocation: 0, offset: 0, format: 'float32x4' },
                { shaderLocation: 1, offset: 16, format: 'float32x4' },
                { shaderLocation: 2, offset: 32, format: 'float32x4' },
              ],
            },
          ],
        },
        fragment: { module, entryPoint: 'fs', targets: shadow ? [] : [{ format: 'rgba16float' }, { format: 'rgba8unorm' }] },
        primitive: { topology: 'triangle-list', cullMode: 'none' },
        multisample: { count: shadow ? 1 : samples },
        depthStencil: {
          format: shadow ? 'depth32float' : 'depth24plus',
          depthWriteEnabled: true,
          depthCompare: 'less',
          depthBias: shadow ? 2 : 0,
        },
      });
    this.lit = pipeline(litModule, sceneLayout, false);
    this.shadow = pipeline(shadowModule, shadowLayout, true);
  }
  upload(data) {
    const buffer = this.device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    this.device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  }
  setWorld(planting) {
    this.buffer?.destroy();
    this.buffer = null;
    for (const held of this.storeys.values()) held.buffer.destroy();
    this.storeys.clear();
    this.planting = planting;
    if (planting?.data.length) this.buffer = this.upload(planting.data);
  }
  // Tower storeys carry their own understory (planters): hold the resident ones, free the rest.
  syncStoreys(world) {
    const live = new Set();
    for (const stack of world.stacks || [])
      for (const geo of stack.geo.values()) {
        if (!geo.plants?.length) continue;
        live.add(geo);
        if (!this.storeys.has(geo)) this.storeys.set(geo, { buffer: this.upload(geo.plants), n: geo.plants.length / PATCH_FLOATS });
      }
    for (const [geo, held] of this.storeys)
      if (!live.has(geo)) {
        held.buffer.destroy();
        this.storeys.delete(geo);
      }
  }
  draw(pass, x, z, shadow = false, compact = false, cull = null, world = null) {
    let draws = 0,
      count = 0;
    if (!this.buffer && !this.storeys.size) return [draws, count];
    pass.setPipeline(shadow ? this.shadow : this.lit);
    pass.setBindGroup(1, this.bind);
    // The storey each tower has loaded and the one under it, as the mesh pass draws them.
    if (!shadow)
      for (const stack of world?.stacks || [])
        for (const k of [stack.layer - 1, stack.layer]) {
          const held = this.storeys.get(stack.geo.get(k));
          if (!held) continue;
          pass.setVertexBuffer(0, held.buffer);
          pass.draw(UNDER_VERTS, held.n);
          count += held.n;
          draws++;
        }
    if (!this.buffer) return [draws, count];
    pass.setVertexBuffer(0, this.buffer);
    const { starts, n } = this.planting;
    for (let group = 0; group < 2; group++) {
      const reach = shadow ? 45 : group ? (compact ? 40 : 64) : compact ? 120 : 200;
      const loX = Math.max(0, Math.floor((x - reach) / PATCH_CELL)),
        hiX = Math.min(n - 1, Math.floor((x + reach) / PATCH_CELL));
      const loZ = Math.max(0, Math.floor((z - reach) / PATCH_CELL)),
        hiZ = Math.min(n - 1, Math.floor((z + reach) / PATCH_CELL));
      for (let row = loZ; row <= hiZ; row++) {
        let left = loX,
          right = hiX;
        if (cull) {
          // A horizontal half-plane intersects a row in a contiguous interval.
          const behind = (col) =>
            ((col + 0.5) * PATCH_CELL - cull[0]) * cull[2] + ((row + 0.5) * PATCH_CELL - cull[1]) * cull[3] <
            -PATCH_CELL * 0.75 - 3;
          while (left <= right && behind(left)) left++;
          while (left <= right && behind(right)) right--;
        }
        if (left > right) continue;
        const i = group * n * n + row * n,
          first = starts[i + left],
          length = starts[i + right + 1] - first;
        if (length) {
          pass.draw(group === 0 ? TREE_VERTS : UNDER_VERTS, length, 0, first);
          count += length;
          draws++;
        }
      }
    }
    return [draws, count];
  }
}
