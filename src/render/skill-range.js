// One extra floor sprite per skill footprint. The caller supplies its current floor
// (scene.by) and the same resolved geometry as the existing warning or preview.
export const RANGE_RIM = 42, LANE_RIM = 43;
const colors = { player: [0.06, 1.65, 0.16], enemy: [1.85, 0.055, 0.03] };
const pad = 0.4; // metres beyond the authored edge, including room for antialiasing

export function drawSkillRange(scene, owner, { x, z, r, angle = 0, half = 0, lane }, visibility = 1, dashed = false) {
  const color = colors[owner];
  if (!color || visibility <= 0) return;
  const red = color[0] * visibility, green = color[1] * visibility, blue = color[2] * visibility;
  if (lane) {
    scene.sprite(lane.x, 0.09, lane.z, lane.hw, red, green, blue, LANE_RIM, lane.ux, 0, lane.uz, lane.len);
  } else if (r > 0) {
    scene.sprite(x, 0.09, z, r, red, green, blue, RANGE_RIM, 0, +dashed, angle, half);
  }
}

export const rangeVertex = /* wgsl */ `
  if (kind == ${RANGE_RIM}.) {
    wp = a.xyz + vec3f(uv.x, 0., uv.y) * (a.w + ${pad});
  } else if (kind == ${LANE_RIM}.) {
    let u = vec3f(c.x, 0., c.z); let side = vec3f(-c.z, 0., c.x);
    wp = a.xyz + u * (c.w*.5 + uv.y*(c.w*.5 + ${pad})) + side * uv.x*(a.w + ${pad});
  } else `;

export const rangeFragment = /* wgsl */ `
  if (kind == ${RANGE_RIM}. || kind == ${LANE_RIM}.) {
    let p = uv*(size + ${pad});
    var d = length(p)-size; // signed distance to the authored footprint, in metres
    if (kind == ${LANE_RIM}.) {
      let q = abs(uv)*(vec2f(size,c.w*.5) + vec2f(${pad})) - vec2f(size,c.w*.5);
      d = length(max(q,vec2f(0.))) + min(max(q.x,q.y),0.);
    } else if (c.w > 0.) {
      // Reflect about the aim axis; outside the sector, the closest point is on its flank.
      let axis = vec2f(cos(c.z),sin(c.z));
      let q = vec2f(dot(p,axis),abs(dot(p,vec2f(-axis.y,axis.x))));
      let flank = vec2f(cos(c.w),sin(c.w));
      if (q.y*flank.x > q.x*flank.y) { d = length(q-flank*clamp(dot(q,flank),0.,size)); }
    }
    // Leave the original edge, hatching and final flash visible inside a clear gap.
    let aa = clamp(footprint*(size + ${pad})*.5,.015,.07);
    var stripe = 1.-smoothstep(.075-aa,.075+aa,abs(d-.23));
    if (kind == ${RANGE_RIM}. && c.y > 0.) {
      // Same 16 dashes as reachRing: a pending fuse or an unpaid bomb stays visibly dashed.
      stripe *= step(0.,sin(16.*atan2(uv.y,uv.x)));
    }
    return vec4f(ink*stripe,0.);
  }
`;
