// Skill cards share the field sprite buffer, depth test and premultiplied blend.
// The registered IDs follow the MB-81 masks. Software sources: assets/CREDITS.md.
export const CAST = Object.freeze({ gate: 31, horizon: 32, seal: 33, veil: 34, facet: 35, flux: 36, fumes: 37, globule: 38 });

export const castVertex = /* wgsl */ `
  if (kind == ${CAST.gate}.) {
    // A hoop hinged at its foot. c.z faces into the arena; c.w is the hinge angle.
    let normal = vec3f(cos(c.z),0.,sin(c.z));
    let along = vec3f(-normal.z,0.,normal.x);
    wp = a.xyz + a.w*(along*uv.x + (1.+uv.y)*(normal*cos(c.w)+vec3f(0.,sin(c.w),0.)));
  } else if (kind == ${CAST.seal}.) {
    wp = a.xyz + vec3f(uv.x,0.,uv.y)*a.w;
  } else if (kind == ${CAST.veil}.) {
    // Each panel spans one sector. Adjacent panels share positions at their seams.
    let angle = mix(c.z,c.w,uv.x*.5+.5); let h=uv.y*.5+.5;
    let fold=sin(angle*6.+c.x*4.); let r=a.w*(1.-.13*h*h+.035*fold*h);
    wp=a.xyz+vec3f(cos(angle)*r,c.y*h*(1.+.11*fold),sin(angle)*r);
  } else if (kind == ${CAST.facet}. || kind == ${CAST.flux}.) {
    let side = normalize(cross(c.xyz,G.camPos.xyz-(a.xyz+c.xyz*c.w*.5))+vec3f(.00001));
    wp=a.xyz+c.xyz*c.w*(uv.y*.5+.5)+side*uv.x*a.w;
  } else `;

export const castFragment = /* wgsl */ `
  if (kind==${CAST.gate}. || kind==${CAST.horizon}.) {
    let theta=atan2(uv.y,uv.x+.00001); let clock=G.camPos.w;
    if (kind==${CAST.horizon}.) {
      let edge=.36; let ring=exp(-abs(r-edge)*60.);
      let arm=pow(.5+.5*cos(theta*2.+r*13.+clock*3.),5.);
      let disk=(1.-smoothstep(edge-.04,edge,r))*min(1.,c.x);
      let gas=smoothstep(edge-.03,edge+.06,r)*(1.-smoothstep(.45,.99,r));
      return vec4f(ink*(ring*(.8+.38*uv.x)+gas*(.08+.68*arm)),disk*.88);
    }
    // The cyst arch seats segmented jambs; the wind hoop has flowing bands;
    // Last Brood's scribed mouth cuts a dark opening with a hot tangent fringe.
    let frame=select(.75+.11*pow(abs(sin(theta)),3.),.78,c.y!=0.);
    let lip=exp(-abs(r-frame)*48.); let inner=1.-smoothstep(frame-.06,frame,r);
    let joints=smoothstep(.06,.2,abs(sin(theta*9.)));
    let bands=.5+.5*cos(theta*3.+r*21.-clock*3.);
    let sparks=pow(.5+.5*cos(theta*27.-r*18.+clock*4.),9.);
    let trim=select(joints,select(.4+.6*bands,.2+sparks,c.y==2.),c.y>0.);
    let casing=(1.-smoothstep(.025,.14,abs(r-frame)))*trim;
    let surface=inner*(.06+.19*bands*bands)*select(1.,.12,c.y==2.);
    return vec4f(ink*(lip*1.45+casing*.66+surface),min(1.,c.x)*(.60*inner+.26*casing));
  }
  if (kind==${CAST.seal}.) {
    let a=atan2(uv.y,uv.x+.00001)-seed; let spokes=abs(sin(4.*a));
    let line=abs(r-(.48+.18*abs(cos(4.*a))));
    let mark=exp(-line*72.)+.62*exp(-abs(r-.85)*75.)+
      .58*exp(-spokes*19.)*smoothstep(.34,.53,r)*(1.-smoothstep(.78,.94,r));
    return vec4f(ink*mark,0.);
  }
  if (kind==${CAST.veil}.) {
    let a=mix(c.z,c.w,uv.x*.5+.5); let h=uv.y*.5+.5;
    let fold=.5+.5*cos(a*6.+age*4.); let weave=pow(.5+.5*cos(a*18.+h*10.-age*3.),5.);
    let hems=exp(-min(h,1.-h)*27.); let gap=.5+.5*smoothstep(.1,.5,abs(sin(a*4.)));
    return vec4f(ink*(hems*.65+fold*fold*(.05+.17*weave))*gap,0.);
  }
  if (kind==${CAST.facet}.) {
    let h=uv.y*.5+.5; let w=min(h*4.+.02,(1.-h)*1.28);
    let inside=1.-smoothstep(w-.035,w+.035,abs(uv.x));
    let ridge=exp(-abs(uv.x-(h-.5)*w*.6)*19.);
    return vec4f(ink*inside*(.20+.44*step(0.,uv.x)+.69*ridge),0.);
  }
  if (kind==${CAST.flux}.) {
    let u=uv.y*.5+.5; let turn=u*min(c.w*2.3,28.)-G.camPos.w*7.;
    let envelope=sin(3.14159*u); let wave=.62*envelope*sin(turn);
    let twist=exp(-abs(uv.x-wave)*15.)+.6*exp(-abs(uv.x+wave)*18.);
    return vec4f(ink*(.48*twist+.35*exp(-abs(uv.x)*18.))*(.35+.65*u),0.);
  }
  if (kind==${CAST.globule}.) {
    let curl=fbm(uv*3.9+vec2f(seed,age*2.));
    let rim=r+(curl-.5)*.19;
    let cover=1.-smoothstep(.61,.78,rim);
    let cracks=1.-smoothstep(.008,.063,abs(curl-.50));
    let belly=max(0.,.45-dot(uv,vec2f(.38,-.58)));
    let lip=exp(-abs(rim-.67)*17.);
    let heat=select(.23+.68*belly,.14+1.2*cracks+belly*.44,c.z>0.);
    return vec4f(ink*(cover*heat+lip*.75),cover*.86);
  }
  if (kind==${CAST.fumes}.) {
    let uv2=vec2f(uv.x,uv.y*.79); let swirl=fbm(uv2*3.+vec2f(seed,-age*2.));
    let body=(1.-smoothstep(.26,1.,length(uv)+(swirl-.48)*.65));
    let cover=body*.25*min(1.,max(ink.r,max(ink.g,ink.b)));
    return vec4f(ink*body*(.075+.57*swirl*swirl),cover);
  }
`;
