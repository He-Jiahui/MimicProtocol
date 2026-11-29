import { init, exportNavMesh } from 'recast-navigation';
import { bake } from './recast-bake.js';

const ready = init();
self.onmessage = async ({ data }) => {
  await ready;
  const mesh = bake(data);
  if (!mesh) { self.postMessage(null); return; }
  const bytes = exportNavMesh(mesh);
  mesh.destroy();
  self.postMessage(bytes, [bytes.buffer]);
};
