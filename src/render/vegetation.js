// Static, two-sided cutouts. Understory patches cross two quads at the root; crowns add a low, outward spray.
import { PATCH_CELL, PATCH_FLOATS } from '../sim/planting.js';

const card = /* wgsl */ `
@group(1) @binding(0) var foliage: texture_2d_array<f32>;
@group(1) @binding(1) var leafSampler: sampler;
struct CardOut {
  @builtin(position) pos: vec4f,
  @location(0) world: vec3f,
  @location(1) uv: vec2f,
  @location(2) normal: vec3f,
  @location(3) @interpolate(flat) grade: vec2f,
}
fn patchVertex(id: u32, root: vec4f, form: vec4f) -> CardOut {
  let corners = array<vec2f,6>(vec2f(0,0),vec2f(1,0),vec2f(0,1),vec2f(0,1),vec2f(1,0),vec2f(1,1));
  let corner = corners[id % 6u];
  let p = vec2f(corner.x,(corner.y + f32((id / 6u) % 2u))*.5);
  let plane = id / 12u;
  let a = root.w + select(f32(plane), -1.0, plane == 2u)*1.5707963;
  let side = vec2f(cos(a),sin(a));
  let crossDir = vec2f(-side.y,side.x);
  // A raised midpoint and a drooping tip make a spray read edge-on. Only the tips
  // respond to wind; both passes sample the same world-space gust and time.
  let crown = form.z < .5;
  let curl = p.y*p.y;
  let gust = sin(dot(root.xz,vec2f(.39,.23))+G.camPos.w*1.9+root.w);
  let cant = select(.27,.55,plane==2u)*(.88+.12*sin(root.w));
  let dxz = side*((p.x-.5)*form.x*(1.-.10*curl)) + crossDir*(curl*form.x*cant) +
    vec2f(.068,.042)*form.y*gust*curl;
  let arch = select(.12,.36,crown)*p.y*(1.-p.y)*4.;
  var v: CardOut;
  v.world = root.xyz + vec3f(dxz.x,(p.y+arch)*form.y*select(1.,.48,plane == 2u),dxz.y);
  v.uv = vec2f(select(p.x, 1.-p.x, plane == 1u), 1.-p.y);
  // Light a volume, rather than two flat sheets with a hard seam down the middle.
  v.normal = vec3f(side.x*(p.x-.5)*1.5,.53+p.y*.47,side.y*(p.x-.5)*1.5);
  v.grade = form.zw;
  return v;
}
fn leafSample(v: CardOut) -> vec4f {
  // An almost edge-on plane has a huge UV derivative along one axis. Do not let that
  // collapse the entire silhouette to a solid coarse mip, leaving a rectangular streak.
  let dx = clamp(dpdx(v.uv), vec2f(-.045), vec2f(.045));
  let dy = clamp(dpdy(v.uv), vec2f(-.045), vec2f(.045));
  return textureSampleGrad(foliage,leafSampler,v.uv,i32(v.grade.x),dx,dy);
}
`;

export const foliageLit =
  card +
  /* wgsl */ `
@vertex fn vs(@builtin(vertex_index) id:u32, @location(0) root:vec4f, @location(1) form:vec4f) -> CardOut {
  var v = patchVertex(id,root,form); v.pos = G.viewProj*vec4f(v.world,1); return v;
}
@fragment fn fs(v: CardOut) -> FOut {
  let texel = leafSample(v);
  if (texel.a < .32) { discard; }
  if (staticCutaway(v.world, v.pos.xy, min(G.focus.w, 2.0))) { discard; }
  let hue = texel.g-texel.r;
  let n = normalize(v.normal+vec3f(hue*.58,0.,(texel.g-texel.b)*.56));
  let open = 1.-shelter(v.world.xz,v.world.y);
  let wet = open*G.world.w;
  let rough = mix(.84,.65,wet);
  // Darker inner twigs, cooler wet greens, a little more lamp response on the upper leaves.
  let ink = pow(texel.rgb, vec3f(.76)) * vec3f(.87,1.14,.87) * (v.grade.y*(1.-.13*wet)*mix(1.0,.72,v.uv.y));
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
@vertex fn vs(@builtin(vertex_index) id:u32, @location(0) root:vec4f, @location(1) form:vec4f) -> CardOut {
  var v = patchVertex(id,root,form); v.pos = G.lightVP*vec4f(v.world,1); return v;
}
@fragment fn fs(v: CardOut) { if (leafSample(v).a < .32) { discard; } }
`;

export class VegetationPass {
  constructor(device, texture, litModule, shadowModule, sceneLayout, shadowLayout, samples) {
    this.device = device;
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
  setWorld(planting) {
    this.buffer?.destroy();
    this.buffer = null;
    this.planting = planting;
    if (!planting?.data.length) return;
    this.buffer = this.device.createBuffer({
      size: planting.data.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.device.queue.writeBuffer(this.buffer, 0, planting.data);
  }
  draw(pass, x, z, shadow = false, compact = false, cull = null) {
    let draws = 0,
      count = 0;
    if (!this.buffer) return [draws, count];
    pass.setPipeline(shadow ? this.shadow : this.lit);
    pass.setBindGroup(1, this.bind);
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
          pass.draw(group === 0 ? 36 : 24, length, 0, first);
          count += length;
          draws++;
        }
      }
    }
    return [draws, count];
  }
}
