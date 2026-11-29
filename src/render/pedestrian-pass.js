// Indexed outfits share their pose texture between the lit and shadow passes.
import { INST_FLOATS } from '../sim/emit.js';
import { PEOPLE_CAP, PEOPLE_STRIDE } from './people.js';

// Both authored skeletons have the same palm joint and grip point in the bind pose.
// Keep just this point per frame on the CPU so held props follow the GPU animation.
export function bakeGrip({ meta, animation }) {
  const { width, height } = meta.anim, points = new Float32Array(height * 3);
  const half = new Uint16Array(animation.buffer, animation.byteOffset, animation.byteLength / 2);
  const value = h => (h & 0x8000 ? -1 : 1) * ((h & 1023) / 1024 + ((h & 0x7c00) ? 1 : 0)) * 2 ** (Math.max(1, (h >> 10) & 31) - 15);
  for (let f = 0; f < height; f++) for (let axis = 0; axis < 3; axis++) {
    const row = (f * width + 16 * 3 + axis) * 4;
    points[f * 3 + axis] = .69 * value(half[row]) + 1.46 * value(half[row+1]) + .075 * value(half[row+2]) + value(half[row+3]);
  }
  return points;
}

export class PedestrianPass {
  constructor(d, pack, instanceLayout, lit, shadow, sceneLayout, shadowLayout) {
    this.meta = pack.meta;
    this.grip = bakeGrip(pack);
    const upload = (label, data, usage) => {
      const buffer = d.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
      d.queue.writeBuffer(buffer, 0, data);
      return buffer;
    };
    this.vertices = upload('pedestrian vertices', pack.vertices, GPUBufferUsage.VERTEX);
    this.indices = upload('pedestrian indices', pack.indices, GPUBufferUsage.INDEX);
    this.instances = d.createBuffer({ label: 'pedestrian instances', size: this.meta.models.length * PEOPLE_CAP * INST_FLOATS * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    const { width, height } = this.meta.anim;
    const poses = d.createTexture({ label: 'pedestrian poses', size: [width, height], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    d.queue.writeTexture({ texture: poses }, pack.animation, { bytesPerRow: width * 8 }, [width, height]);
    const layout = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, texture: { sampleType: 'unfilterable-float' } }] });
    this.poses = d.createBindGroup({ layout, entries: [{ binding: 0, resource: poses.createView() }] });
    const attributes = [[0, 0, 'float32x3'], [1, 12, 'snorm8x4'], [7, 16, 'unorm8x4'], [8, 20, 'uint8x4'], [9, 24, 'uint8x4'], [10, 28, 'unorm8x4']]
      .map(([shaderLocation, offset, format]) => ({ shaderLocation, offset, format }));
    const buffers = [{ arrayStride: PEOPLE_STRIDE, attributes }, instanceLayout];
    const pipeline = (label, base, globals) => d.createRenderPipeline({ ...base, label,
      layout: d.createPipelineLayout({ bindGroupLayouts: [globals, layout] }), vertex: { ...base.vertex, entryPoint: 'vsPerson', buffers } });
    this.lit = pipeline('pedestrians', lit, sceneLayout);
    this.shadow = pipeline('pedestrian shadows', shadow, shadowLayout);
  }
  upload(queue, batch) {
    let total = 0;
    for (let i = 0; i < batch.counts.length; i++) {
      const n = batch.counts[i];
      if (n) queue.writeBuffer(this.instances, i * PEOPLE_CAP * INST_FLOATS * 4, batch.data[i], 0, n * INST_FLOATS);
      total += n;
    }
    return total;
  }
  draw(pass, batch, shadows) {
    let draws = 0;
    for (let i = 0; i < batch.counts.length; i++) {
      const n = batch.counts[i];
      if (!n) continue;
      if (!draws) {
        pass.setPipeline(shadows ? this.shadow : this.lit);
        pass.setBindGroup(1, this.poses);
        pass.setIndexBuffer(this.indices, 'uint16');
      }
      const model = this.meta.models[i];
      pass.setVertexBuffer(0, this.vertices, model.base * PEOPLE_STRIDE);
      pass.setVertexBuffer(1, this.instances, i * PEOPLE_CAP * INST_FLOATS * 4);
      pass.drawIndexed(model.count, n, model.first);
      draws++;
    }
    return draws;
  }
}
