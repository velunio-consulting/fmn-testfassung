/* 3D-Netz der Körpersysteme (Three.js).
   Liest Knoten und Zustand aus der SVG-Fassung (#netz), legt eine WebGL-Ebene darüber
   und reagiert auf das Ereignis 'anliegen' aus dem App-Script.
   Rendert nur, solange der Abschnitt sichtbar und der Tab aktiv ist. */
import * as THREE from './vendor/three.module.min.js';

const F = {moos:0x2E4636, salbei:0xA9BBA2, salbeiHell:0xD3DDCD, gold:0xB38A3E, papier:0xF5F7F2};

export function start(box, svg) {
  const knotenEls = [...svg.querySelectorAll('.knoten[data-sys]')];
  const ids = knotenEls.map(k => k.dataset.sys);
  const namen = knotenEls.map(k => k.querySelector('.lbl-w').textContent);
  let aktiv = new Set(knotenEls.filter(k => k.classList.contains('an')).map(k => k.dataset.sys));

  /* Renderer & Ebenen */
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.className = 'netz-3d';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', svg.querySelector('title')?.textContent || 'Netz der Körpersysteme');
  const ebene = document.createElement('div');
  ebene.className = 'netz-3d-ebene';
  ebene.setAttribute('aria-hidden', 'true');
  box.prepend(canvas, ebene);
  box.classList.add('d3');

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
  cam.position.set(0, 0, 11.5);
  scene.add(new THREE.HemisphereLight(0xffffff, F.salbeiHell, 2.2));
  const licht = new THREE.DirectionalLight(0xffffff, 1.6);
  licht.position.set(3, 5, 6);
  scene.add(licht);

  const welt = new THREE.Group();
  scene.add(welt);

  /* Lage der Knoten: Kreis wie in der SVG, aber in der Tiefe versetzt */
  const n = ids.length, R = 2.15;
  const pos = ids.map((_, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / n;
    return new THREE.Vector3(Math.cos(a) * R, -Math.sin(a) * R * .94, Math.sin(i * 2.3 + .6) * .95);
  });

  const cMoos = new THREE.Color(F.moos), cSalbei = new THREE.Color(F.salbei),
        cHell = new THREE.Color(F.salbeiHell), cGold = new THREE.Color(F.gold);

  const kugel = new THREE.SphereGeometry(.2, 40, 28);
  const knoten = pos.map(p => {
    const m = new THREE.Mesh(kugel, new THREE.MeshStandardMaterial({color:F.salbeiHell, roughness:.6}));
    m.position.copy(p);
    welt.add(m);
    return m;
  });
  welt.add(new THREE.Mesh(new THREE.SphereGeometry(.4, 48, 32), new THREE.MeshStandardMaterial({color:F.papier, roughness:.45})));
  const hülle = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(.62, 1)),
    new THREE.LineBasicMaterial({color:F.salbei, transparent:true, opacity:.45}));
  welt.add(hülle);

  /* Verbindungen zwischen Systemen: leicht zur Mitte gebogen */
  const kanten = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const mitte = pos[i].clone().add(pos[j]).multiplyScalar(.5 * .8);
    const geo = new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(pos[i], mitte, pos[j]).getPoints(40));
    const mat = new THREE.LineBasicMaterial({color:F.salbei, transparent:true, opacity:.22});
    welt.add(new THREE.Line(geo, mat));
    kanten.push({a:ids[i], b:ids[j], mat});
  }
  /* Speichen zur Mitte („Sie“) */
  const speichen = pos.map((p, i) => {
    const mat = new THREE.LineDashedMaterial({color:F.salbei, transparent:true, opacity:.4, dashSize:.07, gapSize:.11});
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), p]), mat);
    l.computeLineDistances();
    welt.add(l);
    return {id:ids[i], mat};
  });
  /* Kleine Teilchen wandern auf beteiligten Speichen zur Mitte */
  const tGeo = new THREE.SphereGeometry(.05, 14, 10);
  const teilchen = pos.map((p, i) => {
    const m = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({color:F.gold, transparent:true, opacity:0}));
    welt.add(m);
    return {m, i, t:(i * .37) % 1};
  });
  /* Puls beim Wechsel */
  const ring = new THREE.Mesh(new THREE.RingGeometry(.985, 1, 128),
    new THREE.MeshBasicMaterial({color:F.gold, transparent:true, opacity:0, side:THREE.DoubleSide}));
  scene.add(ring);
  let puls = 1;

  /* Beschriftungen als HTML (scharf, mit echter Schrift) */
  const lbl = namen.map(t => { const d = document.createElement('span'); d.className = 'n3-lbl'; d.textContent = t; ebene.append(d); return d; });
  const lblMitte = document.createElement('span');
  lblMitte.className = 'n3-lbl n3-mitte';
  lblMitte.textContent = 'Sie';
  ebene.append(lblMitte);

  const setze = sys => {
    aktiv = new Set(sys);
    puls = 0;
    lbl.forEach((d, i) => d.classList.toggle('an', aktiv.has(ids[i])));
  };
  document.addEventListener('anliegen', e => setze(e.detail));
  setze([...aktiv]);

  /* Maus-Parallaxe */
  const ziel = new THREE.Vector2(), maus = new THREE.Vector2();
  box.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    ziel.set((e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5).multiplyScalar(2);
  });
  box.addEventListener('pointerleave', () => ziel.set(0, 0));

  /* Größe folgt der SVG-Fläche */
  let w = 0;
  const größe = () => { w = svg.clientWidth || box.clientWidth; renderer.setSize(w, w); cam.aspect = 1; cam.updateProjectionMatrix(); };
  new ResizeObserver(größe).observe(box);
  größe();

  const lerp = THREE.MathUtils.lerp, v = new THREE.Vector3(), mitteV = new THREE.Vector3();
  let zeit = 0, letzt = 0, sichtbar = false, läuft = false;

  function bild(t) {
    if (!sichtbar || document.hidden) { läuft = false; return; }
    requestAnimationFrame(bild);
    const dt = Math.min((t - letzt) / 1000 || 0, .05);
    letzt = t;
    zeit += dt;
    const k = 1 - Math.pow(.004, dt);

    maus.lerp(ziel, 1 - Math.pow(.02, dt));
    welt.rotation.y = Math.sin(zeit * .16) * .5 + maus.x * .35;
    welt.rotation.x = .16 + Math.sin(zeit * .11) * .06 + maus.y * .22;
    hülle.rotation.y += dt * .08;

    knoten.forEach((m, i) => {
      const an = aktiv.has(ids[i]);
      m.material.color.lerp(an ? cMoos : cHell, k);
      m.scale.setScalar(lerp(m.scale.x, an ? 1.3 : 1, k));
    });
    kanten.forEach(e => {
      const an = aktiv.has(e.a) && aktiv.has(e.b);
      e.mat.color.lerp(an ? cMoos : cSalbei, k);
      e.mat.opacity = lerp(e.mat.opacity, an ? .8 : .2, k);
    });
    speichen.forEach(s => {
      const an = aktiv.has(s.id);
      s.mat.color.lerp(an ? cGold : cSalbei, k);
      s.mat.opacity = lerp(s.mat.opacity, an ? .95 : .4, k);
      s.mat.gapSize = lerp(s.mat.gapSize, an ? 0 : .11, k);
    });
    teilchen.forEach(p => {
      p.t = (p.t + dt * .3) % 1;
      p.m.position.copy(pos[p.i]).multiplyScalar(1 - p.t);
      p.m.material.opacity = lerp(p.m.material.opacity, aktiv.has(ids[p.i]) ? Math.sin(p.t * Math.PI) : 0, k);
    });
    if (puls < 1) {
      puls = Math.min(1, puls + dt / 1.4);
      ring.scale.setScalar(.5 + puls * 1.6);
      ring.material.opacity = .7 * (1 - puls);
    }

    renderer.render(scene, cam);

    /* Beschriftungen projizieren: radial nach außen, hintere Knoten leiser */
    mitteV.set(0, 0, 0).project(cam);
    const cx = (mitteV.x * .5 + .5) * w, cy = (-mitteV.y * .5 + .5) * w;
    lblMitte.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) translate(-50%,-50%)`;
    knoten.forEach((m, i) => {
      m.getWorldPosition(v);
      const tiefe = v.z;
      v.project(cam);
      const x = (v.x * .5 + .5) * w, y = (-v.y * .5 + .5) * w;
      let dx = x - cx, dy = y - cy;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      lbl[i].style.transform = `translate(${(x + dx * 26).toFixed(1)}px,${(y + dy * 26).toFixed(1)}px) translate(${(-50 + dx * 50).toFixed(0)}%,${(-50 + dy * 50).toFixed(0)}%)`;
      lbl[i].style.opacity = (.5 + .5 * THREE.MathUtils.clamp((tiefe + 1.2) / 2.4, 0, 1)).toFixed(2);
    });
  }
  const wecken = () => { if (sichtbar && !document.hidden && !läuft) { läuft = true; letzt = performance.now(); requestAnimationFrame(bild); } };
  new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; wecken(); }).observe(box);
  document.addEventListener('visibilitychange', wecken);
}
