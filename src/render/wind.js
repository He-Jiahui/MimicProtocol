export const windField = /* wgsl */ `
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
`;
