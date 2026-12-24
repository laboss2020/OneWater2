import * as T from 'three'

const tau = Math.PI * 2
const unitSphere = new T.SphereGeometry(1, 14, 10)
const unitCyl = new T.CylinderGeometry(1, 1, 1, 8, 1)
const UP = new T.Vector3(0, 1, 0)
const tmpA = new T.Vector3()
const tmpB = new T.Vector3()
const tmpMid = new T.Vector3()
const tmpDir = new T.Vector3()
const tmpQuat = new T.Quaternion()
const tmpScale = new T.Vector3()
const tmpMat = new T.Matrix4()
const tmpColor = new T.Color()

const C = {
  cyan: '#39dfe7',
  gold: '#ffbe51',
  purple: '#b88bff',
  lime: '#72e86b',
  red: '#ff5c54',
  white: '#dff7ff',
  teal: '#1da6b8',
  orange: '#ff8e47',
  blue: '#5ca8ff',
  bond: '#9fd4e8',
  tail: '#e8b34e'
}

// 统一使用支持 instanceColor + fade 的着色器，以便高效绘制数千个分子单元并无缝缩放
function instancedMat(alpha, depthWrite, clock) {
  return new T.ShaderMaterial({
    transparent: alpha < 0.999,
    depthWrite,
    uniforms: {
      fade: { value: 1 },
      base: { value: alpha },
      time: clock
    },
    vertexShader: `varying vec3 vN; varying vec3 vC;
    void main(){
      vN = normalize(normalMatrix * normal);
      vC = vec3(1.);
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #endif
      vec4 p = vec4(position, 1.);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p;
    }`,
    fragmentShader: `varying vec3 vN; varying vec3 vC;
    uniform float fade, base;
    void main(){
      vec3 N = normalize(vN);
      float rim = 1. - abs(N.z);
      float l1 = max(0., dot(N, normalize(vec3(-.45, .72, .52))));
      float l2 = max(0., dot(N, normalize(vec3(.55, -.4, .65))));
      float spec = pow(l1, 24.) * .55;
      vec3 col = vC * (.32 + l1 * .58 + l2 * .2 + rim * .38) + vec3(.8, .96, 1.) * (spec + pow(rim, 4.) * .22);
      gl_FragColor = vec4(col, fade * min(1., base + rim * rim * .22));
      #include <colorspace_fragment>
    }`
  })
}

class MolBuilder {
  constructor(clock) {
    this.clock = clock
    this.atoms = []
    this.bonds = []
  }
  atom(p, r, color) {
    this.atoms.push({ x: p[0], y: p[1], z: p[2], r, color })
  }
  bond(a, b, r, color = C.bond) {
    this.bonds.push({ a, b, r, color })
  }
  chain(pts, r, color, atomR = 0, atomColor = color) {
    for (let i = 0; i < pts.length; i++) {
      if (atomR > 0) this.atom(pts[i], atomR, typeof atomColor === 'function' ? atomColor(i) : atomColor)
      if (i > 0) this.bond(pts[i - 1], pts[i], r, typeof color === 'function' ? color(i) : color)
    }
  }
  ring(cx, cy, cz, r, n, color, atomR = 0.04, bondR = 0.025, plane = 'xy', atomColor = color) {
    const pts = []
    for (let i = 0; i < n; i++) {
      const a = i * tau / n
      if (plane === 'xy') pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), cz])
      else if (plane === 'xz') pts.push([cx + r * Math.cos(a), cy, cz + r * Math.sin(a)])
      else pts.push([cx, cy + r * Math.cos(a), cz + r * Math.sin(a)])
    }
    for (let i = 0; i < n; i++) {
      this.atom(pts[i], atomR, typeof atomColor === 'function' ? atomColor(i) : atomColor)
      this.bond(pts[i], pts[(i + 1) % n], bondR, color)
    }
    return pts
  }
  // 将一个局部构造结果按位置、旋转和缩放合并到当前 builder
  stamp(fn, pos = [0, 0, 0], scale = 1, rot = [0, 0, 0]) {
    const sub = new MolBuilder(this.clock)
    fn(sub)
    const m = new T.Matrix4()
    const q = new T.Quaternion().setFromEuler(new T.Euler(rot[0], rot[1], rot[2]))
    m.compose(new T.Vector3(...pos), q, new T.Vector3(scale, scale, scale))
    const v = new T.Vector3()
    for (const a of sub.atoms) {
      v.set(a.x, a.y, a.z).applyMatrix4(m)
      this.atoms.push({ x: v.x, y: v.y, z: v.z, r: a.r * scale, color: a.color })
    }
    const vb = new T.Vector3()
    for (const b of sub.bonds) {
      v.set(b.a[0], b.a[1], b.a[2]).applyMatrix4(m)
      vb.set(b.b[0], b.b[1], b.b[2]).applyMatrix4(m)
      this.bonds.push({ a: [v.x, v.y, v.z], b: [vb.x, vb.y, vb.z], r: b.r * scale, color: b.color })
    }
  }
  // 按朝向向量将局部 +Y 轴对齐到指定方向
  stampOriented(fn, pos, dir, scale = 1) {
    const sub = new MolBuilder(this.clock)
    fn(sub)
    const q = new T.Quaternion().setFromUnitVectors(UP, new T.Vector3(...dir).normalize())
    const m = new T.Matrix4().compose(new T.Vector3(...pos), q, new T.Vector3(scale, scale, scale))
    const v = new T.Vector3()
    for (const a of sub.atoms) {
      v.set(a.x, a.y, a.z).applyMatrix4(m)
      this.atoms.push({ x: v.x, y: v.y, z: v.z, r: a.r * scale, color: a.color })
    }
    const vb = new T.Vector3()
    for (const b of sub.bonds) {
      v.set(b.a[0], b.a[1], b.a[2]).applyMatrix4(m)
      vb.set(b.b[0], b.b[1], b.b[2]).applyMatrix4(m)
      this.bonds.push({ a: [v.x, v.y, v.z], b: [vb.x, vb.y, vb.z], r: b.r * scale, color: b.color })
    }
  }
  build(alpha = 0.96, depthWrite = true) {
    const g = new T.Group()
    if (this.atoms.length) {
      const mat = instancedMat(alpha, depthWrite, this.clock)
      const mesh = new T.InstancedMesh(unitSphere, mat, this.atoms.length)
      this.atoms.forEach((a, i) => {
        tmpMat.makeScale(a.r, a.r, a.r).setPosition(a.x, a.y, a.z)
        mesh.setMatrixAt(i, tmpMat)
        mesh.setColorAt(i, tmpColor.set(a.color))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      g.add(mesh)
    }
    if (this.bonds.length) {
      const mat = instancedMat(Math.min(1, alpha * 0.95), depthWrite, this.clock)
      const mesh = new T.InstancedMesh(unitCyl, mat, this.bonds.length)
      this.bonds.forEach((b, i) => {
        tmpA.set(b.a[0], b.a[1], b.a[2])
        tmpB.set(b.b[0], b.b[1], b.b[2])
        tmpMid.addVectors(tmpA, tmpB).multiplyScalar(0.5)
        tmpDir.subVectors(tmpB, tmpA)
        const len = Math.max(0.0001, tmpDir.length())
        tmpQuat.setFromUnitVectors(UP, tmpDir.divideScalar(len))
        tmpScale.set(b.r, len, b.r)
        tmpMat.compose(tmpMid, tmpQuat, tmpScale)
        mesh.setMatrixAt(i, tmpMat)
        mesh.setColorAt(i, tmpColor.set(b.color))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      g.add(mesh)
    }
    return g
  }
}

// ===== 单分子/分子复合体精确构造 =====

function addLipid(b, headColor = C.cyan, tailLen = 0.62, kink = false, tails = 2) {
  // 亲水磷酸胆碱/头基
  b.atom([0, 0.08, 0], 0.115, headColor)
  // 甘油骨架
  b.atom([0, -0.05, 0], 0.058, C.white)
  b.bond([0, 0.08, 0], [0, -0.05, 0], 0.028, C.bond)
  for (let t = 0; t < tails; t++) {
    const ox = tails === 1 ? 0 : (t - (tails - 1) / 2) * 0.14
    const pts = [[ox, -0.08, 0]]
    b.bond([0, -0.05, 0], pts[0], 0.022, C.bond)
    const segs = 5
    for (let s = 1; s <= segs; s++) {
      const u = s / segs
      const bend = (kink && t === 1 && s >= 3) ? (s - 2) * 0.08 : 0
      pts.push([ox + (s % 2 ? 0.028 : -0.028) + bend, -0.08 - u * tailLen, 0])
    }
    b.chain(pts, 0.024, C.tail, 0.028, C.tail)
  }
}

function addGalactoLipid(b) {
  // 六元半乳糖环头基
  b.ring(0, 0.19, 0, 0.12, 6, C.lime, 0.036, 0.024, 'xy', C.lime)
  b.bond([0, 0.07, 0], [0, -0.04, 0], 0.026, C.bond)
  b.atom([0, -0.04, 0], 0.056, C.white)
  for (let t = 0; t < 2; t++) {
    const ox = (t - 0.5) * 0.15
    const pts = [[ox, -0.08, 0]]
    b.bond([0, -0.04, 0], pts[0], 0.022, C.bond)
    for (let s = 1; s <= 5; s++) {
      pts.push([ox + (s % 2 ? 0.026 : -0.026), -0.08 - s * 0.12, 0])
    }
    b.chain(pts, 0.024, C.tail, 0.026, C.tail)
  }
}

function addCardiolipin(b) {
  // 中央甘油桥连接两个磷酸头基，共 4 条疏水尾
  b.atom([0, 0.14, 0], 0.06, C.white)
  for (const s of [-1, 1]) {
    b.atom([s * 0.24, 0.14, 0], 0.105, C.cyan)
    b.bond([0, 0.14, 0], [s * 0.24, 0.14, 0], 0.028, C.bond)
    b.atom([s * 0.24, 0.0, 0], 0.055, C.white)
    b.bond([s * 0.24, 0.14, 0], [s * 0.24, 0.0, 0], 0.026, C.bond)
    for (const dx of [-0.08, 0.08]) {
      const pts = [[s * 0.24 + dx, -0.05, 0]]
      b.bond([s * 0.24, 0.0, 0], pts[0], 0.022, C.bond)
      for (let k = 1; k <= 5; k++) {
        pts.push([s * 0.24 + dx + (k % 2 ? 0.025 : -0.025), -0.05 - k * 0.12, 0])
      }
      b.chain(pts, 0.022, C.tail, 0.025, C.tail)
    }
  }
}

function addTriglyceride(b) {
  // 甘油骨架酯化连接 3 条脂肪酸链，其中一条带顺式弯折
  b.chain([[-0.2, 0.2, 0], [0, 0.2, 0], [0.2, 0.2, 0]], 0.028, C.bond, 0.06, C.white)
  for (let i = -1; i <= 1; i++) {
    const ox = i * 0.2
    const pts = [[ox, 0.12, 0]]
    b.bond([ox, 0.2, 0], pts[0], 0.024, C.red)
    for (let s = 1; s <= 5; s++) {
      const kink = (i === 1 && s >= 3) ? (s - 2) * 0.09 : 0
      pts.push([ox + (s % 2 ? 0.026 : -0.026) + kink, 0.12 - s * 0.13, 0])
    }
    b.chain(pts, 0.025, C.tail, 0.028, C.tail)
  }
}

function addSterol(b) {
  // 三六元环 + 一五元环稠合甾核 + 一端羟基 + 另一端支链
  b.ring(-0.56, -0.04, 0, 0.18, 6, C.gold, 0.042, 0.028)
  b.ring(-0.26, 0.02, 0, 0.18, 6, C.gold, 0.042, 0.028)
  b.ring(0.04, 0.16, 0, 0.18, 6, C.gold, 0.042, 0.028)
  b.ring(0.32, 0.16, 0, 0.15, 5, C.gold, 0.04, 0.026)
  // 极性羟基 -OH
  b.bond([-0.74, -0.04, 0], [-0.94, -0.04, 0], 0.028, C.red)
  b.atom([-0.94, -0.04, 0], 0.075, C.red)
  b.atom([-1.06, -0.04, 0], 0.042, C.white)
  // 疏水支链尾
  b.chain([[0.46, 0.18, 0], [0.64, 0.28, 0], [0.82, 0.2, 0.06], [0.98, 0.3, 0]], 0.026, C.gold, 0.036, C.gold)
  b.bond([0.64, 0.28, 0], [0.64, 0.44, 0], 0.022, C.gold)
  b.atom([0.64, 0.44, 0], 0.035, C.gold)
}

function addATP(b) {
  // 腺嘌呤（六元+五元稠合双环）
  b.ring(-0.78, 0.12, 0, 0.18, 6, C.blue, 0.044, 0.026)
  b.ring(-0.5, 0.12, 0, 0.15, 5, C.blue, 0.042, 0.026)
  // 糖苷键连五碳核糖
  b.bond([-0.36, 0.06, 0], [-0.18, -0.08, 0], 0.026, C.bond)
  b.ring(-0.04, -0.1, 0, 0.15, 5, C.purple, 0.042, 0.026)
  // 三个磷酸基团 α, β, γ
  const px = [0.28, 0.56, 0.84]
  b.bond([0.1, -0.08, 0], [px[0], -0.04, 0], 0.028, C.red)
  for (let i = 0; i < 3; i++) {
    const p = [px[i], -0.04, 0]
    b.atom(p, 0.095, C.gold)
    b.atom([p[0], p[1] + 0.15, 0], 0.052, C.red)
    b.bond(p, [p[0], p[1] + 0.15, 0], 0.022, C.red)
    b.atom([p[0], p[1] - 0.15, 0], 0.052, C.red)
    b.bond(p, [p[0], p[1] - 0.15, 0], 0.022, C.red)
    if (i < 2) b.bond(p, [px[i + 1], -0.04, 0], 0.028, C.red)
  }
}

function addChlorophyll(b) {
  // 中心 Mg²⁺ 与四个配位氮原子
  b.atom([0, 0.16, 0], 0.1, C.gold)
  const corners = [[0.28, 0.44, 0], [-0.28, 0.44, 0], [-0.28, -0.12, 0], [0.28, -0.12, 0]]
  corners.forEach(([x, y, z]) => {
    b.ring(x, y, z, 0.16, 5, C.lime, 0.036, 0.025)
    b.bond([0, 0.16, 0], [x * 0.55, 0.16 + (y - 0.16) * 0.55, 0], 0.022, C.blue)
    b.atom([x * 0.55, 0.16 + (y - 0.16) * 0.55, 0], 0.048, C.blue)
  })
  // 外围共轭甲川桥
  b.bond([0.14, 0.5, 0], [-0.14, 0.5, 0], 0.028, C.lime)
  b.bond([-0.34, 0.3, 0], [-0.34, 0.02, 0], 0.028, C.lime)
  b.bond([-0.14, -0.18, 0], [0.14, -0.18, 0], 0.028, C.lime)
  b.bond([0.34, 0.02, 0], [0.34, 0.3, 0], 0.028, C.lime)
  // 疏水植醇长尾
  const tail = [[0.38, -0.22, 0], [0.54, -0.38, 0.04], [0.42, -0.58, -0.02], [0.6, -0.76, 0.05], [0.78, -0.88, 0]]
  b.chain(tail, 0.028, C.lime, 0.04, C.lime)
}

function addCarotene(b) {
  // 两端 β-紫罗兰酮六元环 + 中间共轭多烯链 + 甲基侧支
  b.ring(-0.84, 0, 0, 0.18, 6, C.orange, 0.044, 0.028)
  b.ring(0.84, 0, 0, 0.18, 6, C.orange, 0.044, 0.028)
  const pts = []
  for (let i = 0; i <= 10; i++) {
    const x = -0.66 + i * 0.132
    pts.push([x, i % 2 ? 0.075 : -0.075, 0])
  }
  b.chain(pts, 0.032, C.orange, 0.045, C.orange)
  for (const idx of [2, 4, 6, 8]) {
    const p = pts[idx]
    const dir = idx % 4 === 2 ? 1 : -1
    b.bond(p, [p[0], p[1] + dir * 0.16, 0], 0.022, C.gold)
    b.atom([p[0], p[1] + dir * 0.16, 0], 0.042, C.gold)
  }
}

function addDNA(b, len = 1.8, turns = 1.65, rad = 0.28, pairs = 14) {
  const s1 = [], s2 = []
  const steps = pairs * 2
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const a = u * turns * tau
    const x = (u - 0.5) * len
    s1.push([x, rad * Math.cos(a), rad * Math.sin(a)])
    s2.push([x, rad * Math.cos(a + Math.PI), rad * Math.sin(a + Math.PI)])
  }
  b.chain(s1, 0.034, C.cyan, 0.052, C.cyan)
  b.chain(s2, 0.034, C.purple, 0.052, C.purple)
  // A-T (金/青) 与 G-C (紫/绿) 碱基对
  for (let i = 1; i < steps; i += 2) {
    const a = s1[i], c = s2[i]
    const mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]
    const isAT = ((i - 1) / 2) % 2 === 0
    b.bond(a, mid, 0.026, isAT ? C.gold : C.purple)
    b.bond(mid, c, 0.026, isAT ? C.cyan : C.lime)
    b.atom(mid, 0.034, C.white)
  }
}

function addRNA(b) {
  const pts = []
  for (let i = 0; i <= 24; i++) {
    const u = i / 24
    const a = u * 1.8 * tau
    pts.push([(u - 0.5) * 1.7, 0.24 * Math.cos(a), 0.24 * Math.sin(a)])
  }
  b.chain(pts, 0.034, C.purple, 0.052, C.purple)
  for (let i = 1; i < 24; i += 2) {
    const p = pts[i]
    const tip = [p[0], p[1] * 0.2, p[2] * 0.2]
    const col = [C.gold, C.cyan, C.lime, C.red][(i >> 1) % 4]
    b.bond(p, tip, 0.026, col)
    b.atom(tip, 0.044, col)
  }
}

function addHistoneOctamer(b) {
  // H2A, H2B, H3, H4 各两分子组成八聚体核心
  const cols = [C.purple, C.blue, C.cyan, C.lime]
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4
    b.atom([0.22 * Math.cos(a), 0.14, 0.22 * Math.sin(a)], 0.21, cols[i])
    b.atom([0.22 * Math.cos(a + 0.4), -0.14, 0.22 * Math.sin(a + 0.4)], 0.21, cols[i])
  }
}

function addRuBisCO(b) {
  // L8S8 十六聚体：8 个大亚基双层桶芯 + 上下各 4 个小亚基盖环
  for (const y of [-0.14, 0.14]) {
    for (let i = 0; i < 4; i++) {
      const a = i * tau / 4 + (y > 0 ? 0.35 : 0)
      b.atom([0.28 * Math.cos(a), y, 0.28 * Math.sin(a)], 0.2, C.cyan)
    }
  }
  for (const y of [-0.39, 0.39]) {
    for (let i = 0; i < 4; i++) {
      const a = i * tau / 4 + 0.2
      b.atom([0.24 * Math.cos(a), y, 0.24 * Math.sin(a)], 0.125, C.gold)
    }
  }
}

function addWater(b) {
  // O 与两个 H 呈约 104.5° 键角
  const ang = (104.5 / 2) * Math.PI / 180
  const len = 0.46
  const h1 = [len * Math.sin(ang), len * Math.cos(ang), 0]
  const h2 = [-len * Math.sin(ang), len * Math.cos(ang), 0]
  b.atom([0, 0, 0], 0.26, C.red)
  b.atom(h1, 0.16, C.white)
  b.atom(h2, 0.16, C.white)
  b.bond([0, 0, 0], h1, 0.055, C.bond)
  b.bond([0, 0, 0], h2, 0.055, C.bond)
}

function addProtofilamentTube(b, protoCount = 13, rings = 7, rad = 0.34, incomplete = false) {
  const stepA = tau / 13
  const count = incomplete ? 10 : protoCount
  for (let i = 0; i < count; i++) {
    const a = i * stepA
    for (let j = 0; j < rings; j++) {
      const y = (j - (rings - 1) / 2) * 0.18
      const col = j % 2 === 0 ? C.cyan : C.gold
      b.atom([rad * Math.cos(a), y, rad * Math.sin(a)], 0.092, col)
    }
  }
}

function addHelixBundle(b, count = 6, height = 1.0, rad = 0.28) {
  for (let i = 0; i < count; i++) {
    const a = i * tau / count
    const cx = rad * Math.cos(a), cz = rad * Math.sin(a)
    const pts = []
    for (let k = 0; k <= 20; k++) {
      const u = k / 20
      pts.push([cx + 0.06 * Math.cos(u * 18), (u - 0.5) * height, cz + 0.06 * Math.sin(u * 18)])
    }
    b.chain(pts, 0.042, i % 2 ? C.cyan : C.purple)
  }
}

function addPump(b) {
  // 跨膜 V0/F0 转子环
  addHelixBundle(b, 10, 0.52, 0.26)
  b.bond([0, -0.25, 0], [0, 0.5, 0], 0.065, C.gold)
  // 伸入水相的六聚体催化头 V1/F1
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6
    b.atom([0.26 * Math.cos(a), 0.52, 0.26 * Math.sin(a)], 0.16, i % 2 ? C.gold : C.lime)
  }
  // 外侧定子臂
  b.chain([[0.32, -0.2, 0], [0.46, 0.15, 0], [0.38, 0.52, 0]], 0.036, C.purple, 0.04, C.purple)
}

function addNuclearPore(b) {
  // 八重对称核孔复合体：胞质环 + 跨膜支架 + 核质环 + 中央纤维通道
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    const r = 0.44
    b.atom([r * Math.cos(a), 0.22, r * Math.sin(a)], 0.13, C.cyan)
    b.atom([r * Math.cos(a), -0.22, r * Math.sin(a)], 0.13, C.purple)
    b.bond([r * Math.cos(a), 0.22, r * Math.sin(a)], [r * Math.cos(a), -0.22, r * Math.sin(a)], 0.042, C.gold)
    b.bond([r * Math.cos(a), 0, r * Math.sin(a)], [0.16 * Math.cos(a), 0, 0.16 * Math.sin(a)], 0.022, C.lime)
  }
}

function addActinFilament(b, len = 1.6, pairs = 9) {
  for (let i = 0; i < pairs; i++) {
    const u = i / (pairs - 1)
    const x = (u - 0.5) * len
    const a = u * 2.2 * tau
    b.atom([x, 0.12 * Math.cos(a), 0.12 * Math.sin(a)], 0.135, C.cyan)
    b.atom([x + 0.04, 0.12 * Math.cos(a + Math.PI), 0.12 * Math.sin(a + Math.PI)], 0.135, C.purple)
  }
}

function addMyosin(b) {
  // 卷曲螺旋尾 + 双颈部 + 双球状马达头（带金色 ATP 口袋）
  b.chain([[0, -0.7, 0], [0.02, -0.35, 0.04], [0, 0.02, 0]], 0.048, C.purple)
  for (const s of [-1, 1]) {
    b.chain([[0, 0.02, 0], [s * 0.2, 0.28, 0.04], [s * 0.34, 0.48, 0]], 0.042, C.gold)
    b.atom([s * 0.36, 0.52, 0], 0.19, C.cyan)
    b.atom([s * 0.36, 0.58, 0.15], 0.075, C.gold)
  }
}

function addArp23(b) {
  // 七亚基楔形复合体（Arp2 + Arp3 + 5 个支撑亚基）
  b.atom([-0.14, 0.18, 0.04], 0.16, C.lime)
  b.atom([0.14, 0.2, -0.04], 0.16, C.cyan)
  b.atom([0, -0.04, 0.1], 0.13, C.purple)
  b.atom([-0.22, -0.08, -0.05], 0.12, C.gold)
  b.atom([0.22, -0.06, -0.04], 0.12, C.orange)
  b.atom([-0.1, -0.22, 0], 0.11, C.blue)
  b.atom([0.12, -0.22, 0.05], 0.11, C.teal)
}

function addSugarChain(b, len = 6, branch = false, alphaHelix = false, acetyl = false) {
  for (let i = 0; i < len; i++) {
    const x = (i - (len - 1) / 2) * 0.34
    const y = alphaHelix ? 0.12 * Math.sin(i * 1.1) : (i % 2 ? 0.04 : -0.04)
    const z = alphaHelix ? 0.12 * Math.cos(i * 1.1) : 0
    b.ring(x, y, z, 0.13, 6, alphaHelix ? C.gold : C.lime, 0.032, 0.022)
    if (i > 0) {
      const px = (i - 1 - (len - 1) / 2) * 0.34
      const py = alphaHelix ? 0.12 * Math.sin((i - 1) * 1.1) : ((i - 1) % 2 ? 0.04 : -0.04)
      const pz = alphaHelix ? 0.12 * Math.cos((i - 1) * 1.1) : 0
      b.bond([px + 0.12, py, pz], [x - 0.12, y, z], 0.026, C.red)
    }
    if (branch && i % 2 === 1) {
      b.bond([x, y + 0.13, z], [x, y + 0.34, z], 0.024, C.red)
      b.ring(x, y + 0.44, z, 0.1, 6, C.cyan, 0.026, 0.018)
    }
    if (acetyl) {
      b.bond([x, y - 0.13, z], [x, y - 0.28, z], 0.022, C.blue)
      b.atom([x, y - 0.28, z], 0.048, C.blue)
    }
  }
}

function addPolyP(b) {
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.28
    const y = i % 2 ? 0.08 : -0.08
    b.atom([x, y, 0], 0.095, C.gold)
    b.atom([x, y + 0.14, 0.08], 0.052, C.red)
    b.bond([x, y, 0], [x, y + 0.14, 0.08], 0.022, C.red)
    if (i < 3) {
      const nx = (i + 1) * 0.28
      const ny = (i + 1) % 2 ? 0.08 : -0.08
      b.bond([x, y, 0], [nx, ny, 0], 0.028, C.red)
    }
    if (i % 2 === 0) b.atom([x, y - 0.22, 0.08], 0.068, C.lime) // Mg2+/Ca2+ 阳离子
  }
}

function addEnzyme(b, zinc = false) {
  // 球状蛋白两瓣夹出活性口袋
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    const notch = (i === 0 || i === 7) ? 0.14 : 0
    b.atom([(0.28 - notch * 0.4) * Math.cos(a), 0.24 * Math.sin(a), 0.14 * Math.cos(a * 2)], 0.16, i % 2 ? C.cyan : C.teal)
  }
  if (zinc) {
    // 碳酸酐酶活性中心 Zn2+
    b.atom([0.12, 0, 0.08], 0.1, C.purple)
  } else {
    // 水解底物颗粒位于口袋内
    b.atom([0.18, 0, 0.05], 0.085, C.gold)
  }
}

function addFusionSNARE(b) {
  // 四螺旋卷曲束
  const cols = [C.cyan, C.purple, C.lime, C.gold]
  for (let i = 0; i < 4; i++) {
    const a0 = i * tau / 4
    const pts = []
    for (let k = 0; k <= 18; k++) {
      const u = k / 18
      const a = a0 + u * 2.4
      pts.push([0.18 * Math.cos(a), (u - 0.5) * 1.1, 0.18 * Math.sin(a)])
    }
    b.chain(pts, 0.048, cols[i])
  }
}

function addDyneinArm(b) {
  // 锚定端 -> 杆 -> 马达头 + 微管结合柄
  b.chain([[-0.35, -0.1, 0], [-0.08, 0.06, 0], [0.16, 0.1, 0]], 0.042, C.purple)
  b.atom([0.2, 0.12, 0], 0.16, C.cyan)
  b.atom([0.22, 0.18, 0.12], 0.065, C.gold)
  b.bond([0.2, 0.12, 0], [0.46, 0.24, 0], 0.028, C.lime)
  b.atom([0.46, 0.24, 0], 0.055, C.lime)
}

function addRadialSpoke(b) {
  b.chain([[0, -0.45, 0], [0, 0.15, 0]], 0.036, C.gold)
  b.atom([0, 0.24, 0], 0.13, C.cyan)
  b.atom([-0.1, 0.18, 0], 0.09, C.lime)
  b.atom([0.1, 0.18, 0], 0.09, C.lime)
}

function addRodLattice(b) {
  for (let i = -2; i <= 2; i++) {
    b.chain([[i * 0.18, -0.65, 0], [i * 0.18, 0.65, 0]], 0.03, C.purple)
    for (let j = -2; j <= 2; j++) {
      b.bond([i * 0.18, j * 0.24, 0], [Math.min(2, i + 1) * 0.18, j * 0.24, 0], 0.02, C.cyan)
    }
  }
}

function addGlyphProtein(b) {
  // 跨膜螺旋 + 胞外分支寡糖链
  addHelixBundle(b, 2, 0.72, 0.1)
  b.stamp(s => addSugarChain(s, 3, true, false, false), [0, 0.56, 0], 0.56, [0, 0, Math.PI / 2])
}

function addIons(b) {
  const cols = [C.cyan, C.gold, C.lime, C.purple, C.red]
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6
    b.atom([0.38 * Math.cos(a), 0.28 * Math.sin(a), 0.15 * Math.cos(a * 2)], 0.09 + (i % 3) * 0.03, cols[i % 5])
  }
}

function addSmallCargo(b) {
  const cols = [C.gold, C.lime, C.cyan, C.orange]
  for (let i = 0; i < 5; i++) {
    const a = i * tau / 5
    b.atom([0.32 * Math.cos(a), 0.24 * Math.sin(a), 0.12 * Math.sin(i * 2)], 0.085, cols[i % 4])
    b.atom([0.32 * Math.cos(a) + 0.11, 0.24 * Math.sin(a) + 0.05, 0.12 * Math.sin(i * 2)], 0.055, C.white)
    b.bond([0.32 * Math.cos(a), 0.24 * Math.sin(a), 0.12 * Math.sin(i * 2)], [0.32 * Math.cos(a) + 0.11, 0.24 * Math.sin(a) + 0.05, 0.12 * Math.sin(i * 2)], 0.022, C.bond)
  }
}

function addFlexLinker(b) {
  const pts = []
  for (let i = 0; i <= 20; i++) {
    const u = i / 20
    pts.push([(u - 0.5) * 1.4, 0.16 * Math.sin(u * 9), 0.14 * Math.cos(u * 7)])
  }
  b.chain(pts, 0.03, C.purple, 0, C.purple)
  for (let i = 2; i <= 18; i += 4) b.atom(pts[i], 0.075, C.gold)
}

function paintShape(b, shape, key) {
  switch (shape) {
    case 'dna': addDNA(b); break
    case 'histone': addHistoneOctamer(b); break
    case 'rna': addRNA(b); break
    case 'ring': addNuclearPore(b); break
    case 'lipid': addLipid(b, key === 'sphingo' ? C.purple : C.cyan, key === 'sphingo' ? 0.72 : 0.62, key !== 'sphingo'); break
    case 'galacto': addGalactoLipid(b); break
    case 'cardio': addCardiolipin(b); break
    case 'fat': addTriglyceride(b); break
    case 'sterol': addSterol(b); break
    case 'atp': addATP(b); break
    case 'pigment': addChlorophyll(b); break
    case 'polyene': addCarotene(b); break
    case 'tube': addProtofilamentTube(b, 13, 7, 0.34, false); break
    case 'dynein': addDyneinArm(b); break
    case 'spoke': addRadialSpoke(b); break
    case 'actin': addActinFilament(b); break
    case 'motor': addMyosin(b); break
    case 'arp': addArp23(b); break
    case 'rubisco': addRuBisCO(b); break
    case 'water': addWater(b); break
    case 'channel': addHelixBundle(b, 6, 0.92, 0.24); break
    case 'photo': addHelixBundle(b, 8, 0.88, 0.3); break
    case 'pump': addPump(b); break
    case 'fusion': addFusionSNARE(b); break
    case 'enzyme': addEnzyme(b, false); break
    case 'ca': addEnzyme(b, true); break
    case 'chain': addPolyP(b); break
    case 'sugar': addSugarChain(b, 5, true, false, false); break
    case 'starch': addSugarChain(b, 5, false, true, false); break
    case 'chitin': addSugarChain(b, 5, false, false, true); break
    case 'mannose': addSugarChain(b, 4, true, false, false); break
    case 'glyco': addGlyphProtein(b); break
    case 'rod': addRodLattice(b); break
    case 'flex': addFlexLinker(b); break
    case 'ions': addIons(b); break
    case 'small': addSmallCargo(b); break
    default: addEnzyme(b, false)
  }
}

// ===== 高密度球壳双分子层辅助函数 =====
function fibonacciPoints(count, r) {
  const out = []
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / count)
    const theta = Math.PI * (1 + Math.sqrt(5)) * i
    out.push([
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta)
    ])
  }
  return out
}

// 用真正双层（内叶+外叶、亲水头朝外、疏水尾相对）的磷脂构建封闭膜球壳
function buildBilayerShell(b, r, count, headColor = C.cyan, scale = 0.125, skipFront = true) {
  const outer = fibonacciPoints(count, r + 0.08)
  const inner = fibonacciPoints(count, r - 0.08)
  outer.forEach(p => {
    if (skipFront && p[2] > r * 0.45 && Math.hypot(p[0], p[1]) < r * 0.72) return // 前方开窗以便观察内部真实分子
    const dir = [-p[0], -p[1], -p[2]]
    b.stampOriented(s => addLipid(s, headColor, 0.56, false, 2), p, dir, scale)
  })
  inner.forEach(p => {
    if (skipFront && p[2] > r * 0.45 && Math.hypot(p[0], p[1]) < r * 0.72) return
    const dir = [p[0], p[1], p[2]]
    b.stampOriented(s => addLipid(s, headColor, 0.56, false, 2), p, dir, scale)
  })
}

// ===== 用真实分子直接组装生物结构 =====
export function buildStructureAssembly(speciesName, partName, entries, clock) {
  const group = new T.Group()
  const items = []
  const byKey = new Map(entries.map(e => [e.key, e]))
  const builders = new Map()

  const use = (key) => {
    const entry = byKey.get(key)
    if (!entry) return null
    if (!builders.has(key)) {
      const b = new MolBuilder(clock)
      builders.set(key, { entry, b, focusPos: new T.Vector3(0, 0, 0), alpha: 0.96 })
    }
    return builders.get(key)
  }

  const has = k => byKey.has(k)

  // 1. 细胞核 / 大核：双层磷脂核膜(外膜+内膜) + 8重对称核孔复合体 + 核小体(DNA缠绕组蛋白八聚体) + RNA + 水 + 离子
  if (partName === '细胞核' || partName === '大核') {
    const lipid = use('lipid')
    if (lipid) {
      buildBilayerShell(lipid.b, 1.02, 72, C.cyan, 0.11, true)
      buildBilayerShell(lipid.b, 0.88, 56, C.teal, 0.105, true)
      lipid.alpha = 0.82
      lipid.focusPos.set(0.92, 0.28, 0.22)
    }
    const pore = use('pore')
    if (pore) {
      [[0.96, 0, 0], [-0.96, 0, 0], [0, 0.96, 0], [0, -0.96, 0], [0.68, 0.62, 0.28], [-0.68, -0.58, 0.3]].forEach((p, i) => {
        pore.b.stampOriented(s => addNuclearPore(s), p, p, 0.24)
        if (i === 0) pore.focusPos.set(...p)
      })
    }
    const histone = use('histone')
    const dna = use('dna')
    const nucleosomeSpots = [[0, 0.08, 0.05], [-0.36, -0.18, 0.16], [0.34, 0.22, -0.12]]
    if (histone) {
      nucleosomeSpots.forEach(p => histone.b.stamp(s => addHistoneOctamer(s), p, 0.34))
      histone.focusPos.set(...nucleosomeSpots[0])
    }
    if (dna) {
      // DNA 真实环绕组蛋白八聚体形成核小体并连接相邻核小体
      dna.b.stamp(s => addDNA(s, 1.9, 1.8, 0.26, 16), [0, 0.08, 0.24], 0.38, [0.2, 0.1, 0.2])
      dna.b.stamp(s => addDNA(s, 1.6, 1.5, 0.26, 14), [-0.34, -0.18, 0.3], 0.34, [-0.2, 0.6, -0.4])
      dna.b.stamp(s => addDNA(s, 1.5, 1.4, 0.26, 12), [0.32, 0.22, 0.08], 0.32, [0.4, -0.5, 0.3])
      dna.focusPos.set(0, 0.08, 0.24)
    }
    const rna = use('rna')
    if (rna) {
      rna.b.stamp(s => addRNA(s), [0.18, 0.42, 0.26], 0.32, [0.2, -0.3, 0.4])
      rna.b.stamp(s => addRNA(s), [-0.28, -0.36, -0.12], 0.28, [0.4, 0.3, -0.2])
      rna.focusPos.set(0.18, 0.42, 0.26)
    }
    const water = use('water')
    if (water) {
      [[0.52, -0.32, 0.28], [-0.52, 0.28, -0.2], [0.24, -0.46, 0.18], [-0.2, 0.48, -0.24]].forEach((p, i) => {
        water.b.stamp(s => addWater(s), p, 0.15, [i, i * 0.6, 0])
      })
      water.focusPos.set(0.52, -0.32, 0.28)
    }
    const salt = use('salt')
    if (salt) {
      [[-0.56, 0.05, 0.28], [0.48, 0.42, -0.12], [0, -0.56, 0.2]].forEach((p, i) => {
        salt.b.stamp(s => addIons(s), p, 0.18, [0, i, 0])
      })
      salt.focusPos.set(-0.56, 0.05, 0.28)
    }
  }
  // 2. 纤毛 / 鞭毛：真实 9×(13+10) 双联体 + 中央 2 根微管 + 动力蛋白臂 + 径向辐条 + ATP + 鞭毛膜鞘 (+ 眼虫旁轴杆)
  else if (partName === '纤毛' || partName === '鞭毛') {
    const tub = use('tubulin')
    if (tub) {
      for (let i = 0; i < 9; i++) {
        const a = i * tau / 9
        // A 微管 (完整 13 原丝)
        tub.b.stamp(s => addProtofilamentTube(s, 13, 8, 0.34, false), [0.64 * Math.cos(a), 0, 0.64 * Math.sin(a)], 0.36, [0, -a, 0])
        // B 微管 (不完整 10 原丝，紧密贴合 A 微管外侧)
        tub.b.stamp(s => addProtofilamentTube(s, 10, 8, 0.34, true), [0.76 * Math.cos(a + 0.17), 0, 0.76 * Math.sin(a + 0.17)], 0.34, [0, -a + Math.PI * 0.65, 0])
      }
      // 中央对 2 根完整 13 原丝微管
      tub.b.stamp(s => addProtofilamentTube(s, 13, 8, 0.34, false), [-0.14, 0, 0], 0.36)
      tub.b.stamp(s => addProtofilamentTube(s, 13, 8, 0.34, false), [0.14, 0, 0], 0.36)
      tub.focusPos.set(0.64, 0, 0)
    }
    const dyn = use('dynein')
    if (dyn) {
      for (let i = 0; i < 9; i++) {
        const a = i * tau / 9 + 0.25
        dyn.b.stamp(s => addDyneinArm(s), [0.68 * Math.cos(a), (i % 3 - 1) * 0.2, 0.68 * Math.sin(a)], 0.24, [0, -a + Math.PI / 2, 0])
      }
      dyn.focusPos.set(0.65, 0, 0.2)
    }
    const spoke = use('spoke')
    if (spoke) {
      for (let i = 0; i < 9; i++) {
        const a = i * tau / 9
        spoke.b.stampOriented(s => addRadialSpoke(s), [0.38 * Math.cos(a), 0, 0.38 * Math.sin(a)], [-Math.cos(a), 0, -Math.sin(a)], 0.42)
      }
      spoke.focusPos.set(0.38, 0, 0)
    }
    const atp = use('atp')
    if (atp) {
      for (let i = 0; i < 6; i++) {
        const a = i * tau / 6 + 0.3
        atp.b.stamp(s => addATP(s), [0.5 * Math.cos(a), (i % 2 ? 0.28 : -0.28), 0.5 * Math.sin(a)], 0.16, [i, 0.2, 0.3])
      }
      atp.focusPos.set(0.45, 0.28, 0.2)
    }
    const lipid = use('lipid')
    if (lipid) {
      // 外侧双层膜鞘（前方开窗展示 9+2 轴丝）
      for (const y of [-0.42, -0.14, 0.14, 0.42]) {
        for (let i = 0; i < 20; i++) {
          const a = i * tau / 20
          if (Math.sin(a) > 0.45) continue
          lipid.b.stampOriented(s => addLipid(s, C.cyan, 0.52, false, 2), [1.06 * Math.cos(a), y, 1.06 * Math.sin(a)], [-Math.cos(a), 0, -Math.sin(a)], 0.13)
          lipid.b.stampOriented(s => addLipid(s, C.teal, 0.52, false, 2), [0.92 * Math.cos(a), y, 0.92 * Math.sin(a)], [Math.cos(a), 0, Math.sin(a)], 0.125)
        }
      }
      lipid.alpha = 0.78
      lipid.focusPos.set(1.02, 0.14, 0)
    }
    const salt = use('salt')
    if (salt) {
      [[0.34, 0.52, -0.2], [-0.34, -0.52, 0.2], [0, 0.56, 0.2]].forEach((p, i) => salt.b.stamp(s => addIons(s), p, 0.16, [0, i, 0]))
      salt.focusPos.set(0.34, 0.52, -0.2)
    }
    const rod = use('rod')
    if (rod) {
      rod.b.stamp(s => addRodLattice(s), [1.18, 0, 0.3], 0.52, [0, -0.4, 0])
      rod.focusPos.set(1.18, 0, 0.3)
    }
  }
  // 3. 叶绿体：层叠类囊体半乳糖脂双层盘 + 光系统复合体 + 叶绿素 + 类胡萝卜素 + ATP合酶 + RuBisCO(L8S8) + DNA + 水
  else if (partName === '叶绿体') {
    const galacto = use('galacto')
    if (galacto) {
      for (const y of [-0.36, -0.04, 0.28]) {
        for (let i = 0; i < 18; i++) {
          const a = i * tau / 18
          if (Math.sin(a) > 0.55 && Math.abs(y + 0.04) < 0.1) continue
          galacto.b.stampOriented(s => addGalactoLipid(s), [0.8 * Math.cos(a), y + 0.07, 0.8 * Math.sin(a)], [0, -1, 0], 0.15)
          galacto.b.stampOriented(s => addGalactoLipid(s), [0.8 * Math.cos(a), y - 0.07, 0.8 * Math.sin(a)], [0, 1, 0], 0.15)
        }
      }
      galacto.alpha = 0.82
      galacto.focusPos.set(0.76, -0.04, 0.1)
    }
    const photo = use('photo')
    if (photo) {
      [[-0.4, 0.28, 0.42], [0.46, 0.28, -0.32], [0, -0.04, 0.68], [-0.46, -0.36, -0.28]].forEach((p, i) => {
        photo.b.stamp(s => addHelixBundle(s, 8, 0.86, 0.3), p, 0.32, [0, i, 0])
      })
      photo.focusPos.set(0, -0.04, 0.68)
    }
    const chl = use('chl')
    if (chl) {
      [[-0.48, 0.28, 0.32], [0.48, 0.28, 0.26], [0.1, 0.28, 0.62], [-0.24, -0.04, 0.54], [0.36, -0.04, -0.48], [-0.48, -0.36, 0.22]].forEach((p, i) => {
        chl.b.stamp(s => addChlorophyll(s), p, 0.24, [0.2, i * 0.7, 0.1])
      })
      chl.focusPos.set(0.1, 0.28, 0.62)
    }
    const car = use('carotene')
    if (car) {
      [[0.62, 0.28, 0.22], [-0.64, -0.04, 0.26], [0.3, -0.36, 0.52]].forEach((p, i) => {
        car.b.stamp(s => addCarotene(s), p, 0.24, [0, i * 0.6, 0.25])
      })
      car.focusPos.set(0.62, 0.28, 0.22)
    }
    const syn = use('synthase')
    if (syn) {
      [[0.78, 0.42, 0.1], [-0.74, 0.42, -0.14]].forEach((p, i) => syn.b.stamp(s => addPump(s), p, 0.34, [0, i, 0]))
      syn.focusPos.set(0.78, 0.42, 0.1)
    }
    const rub = use('rubisco')
    if (rub) {
      [[0, 0.68, 0], [-0.36, 0.62, 0.26], [0.36, 0.62, -0.22]].forEach((p, i) => rub.b.stamp(s => addRuBisCO(s), p, 0.32, [0, i * 0.6, 0]))
      rub.focusPos.set(0, 0.68, 0)
    }
    const dna = use('dna')
    if (dna) {
      dna.b.stamp(s => addDNA(s, 1.8, 1.5, 0.24, 14), [0, -0.68, 0], 0.38, [0.25, 0.4, 0])
      dna.focusPos.set(0, -0.68, 0)
    }
    const water = use('water')
    if (water) {
      [[0.46, 0.52, 0.44], [-0.46, -0.52, 0.38]].forEach((p, i) => water.b.stamp(s => addWater(s), p, 0.16, [0, i, 0]))
      water.focusPos.set(0.46, 0.52, 0.44)
    }
  }
  // 4. 细胞膜：高密度磷脂双分子层片 + 插入尾间的甾醇/麦角甾醇 + 鞘脂 + 跨膜转运蛋白 / Pma1 + 表面糖蛋白 + 皮层 F-肌动蛋白
  else if (partName === '细胞膜') {
    const lipid = use('lipid')
    if (lipid) {
      for (let ix = -4; ix <= 4; ix++) for (let iz = -2; iz <= 2; iz++) {
        if ((ix === 0 && iz === 0) || (ix === 2 && iz === 0)) continue
        const x = ix * 0.24, z = iz * 0.28, w = 0.05 * Math.sin(x * 2.4 + z * 1.4)
        lipid.b.stampOriented(s => addLipid(s, C.cyan, 0.6, true, 2), [x, w + 0.22, z], [0, -1, 0], 0.16)
        lipid.b.stampOriented(s => addLipid(s, C.teal, 0.6, true, 2), [x, w - 0.22, z], [0, 1, 0], 0.16)
      }
      lipid.alpha = 0.88
      lipid.focusPos.set(-0.24, 0.24, 0.28)
    }
    const sterolKey = has('ergo') ? 'ergo' : 'sterol'
    const sterol = use(sterolKey)
    if (sterol) {
      [[-0.36, 0.06, 0.14], [0.38, -0.06, -0.14], [0.12, 0.06, -0.42], [-0.6, -0.06, 0.12]].forEach((p, i) => {
        sterol.b.stamp(s => addSterol(s), p, 0.2, [0, i * 0.5, Math.PI / 2])
      })
      sterol.focusPos.set(-0.36, 0.06, 0.14)
    }
    const sph = use('sphingo')
    if (sph) {
      [[-0.72, 0.24, 0.28], [0.72, 0.24, -0.28]].forEach(p => {
        sph.b.stampOriented(s => addLipid(s, C.purple, 0.72, false, 2), p, [0, -1, 0], 0.18)
      })
      sph.focusPos.set(-0.72, 0.24, 0.28)
    }
    const tr = use('transport')
    if (tr) {
      tr.b.stamp(s => addHelixBundle(s, 6, 0.92, 0.26), [0, 0, 0], 0.44)
      tr.focusPos.set(0, 0, 0)
    }
    const pma = use('pma')
    if (pma) {
      pma.b.stamp(s => addPump(s), [0.5, 0.02, 0], 0.44)
      pma.focusPos.set(0.5, 0.02, 0)
    }
    const gly = use('glyco')
    if (gly) {
      [[-0.24, 0.34, 0], [0.24, 0.34, 0.28]].forEach((p, i) => gly.b.stamp(s => addGlyphProtein(s), p, 0.38, [0, i * 0.4, 0]))
      gly.focusPos.set(-0.24, 0.42, 0)
    }
    const actin = use('actin')
    if (actin) {
      actin.b.stamp(s => addActinFilament(s, 1.8, 10), [-0.1, -0.62, 0.12], 0.56)
      actin.b.stamp(s => addActinFilament(s, 1.6, 9), [0.3, -0.62, -0.24], 0.48, [0, 1.1, 0])
      actin.focusPos.set(-0.1, -0.62, 0.12)
    }
  }
  // 5. 细胞壁：交织 β-葡聚糖六元环纤维网 + 底层几丁质直链 + 外层甘露糖蛋白刷 + 水
  else if (partName === '细胞壁') {
    const glu = use('glucan')
    if (glu) {
      for (let i = -2; i <= 2; i++) {
        glu.b.stamp(s => addSugarChain(s, 6, true, false, false), [0, i * 0.22, 0.16 * Math.cos(i)], 0.52)
        glu.b.stamp(s => addSugarChain(s, 5, true, false, false), [i * 0.28, 0, -0.18], 0.46, [0, Math.PI / 2, Math.PI / 2])
      }
      glu.focusPos.set(0, 0, 0.16)
    }
    const man = use('mannose')
    if (man) {
      for (let i = -2; i <= 2; i++) {
        man.b.stamp(s => addSugarChain(s, 4, true, false, false), [i * 0.34, 0.62, 0.14 * Math.sin(i)], 0.34, [0, 0, Math.PI / 2])
      }
      man.focusPos.set(0, 0.62, 0)
    }
    const chi = use('chitin')
    if (chi) {
      chi.b.stamp(s => addSugarChain(s, 6, false, false, true), [0, -0.58, 0.1], 0.52)
      chi.b.stamp(s => addSugarChain(s, 5, false, false, true), [-0.1, -0.44, -0.2], 0.46, [0, -0.4, 0.1])
      chi.focusPos.set(0, -0.58, 0.1)
    }
    const water = use('water')
    if (water) {
      [[0.52, 0.22, 0.32], [-0.56, -0.18, 0.3], [0.24, -0.26, -0.34]].forEach((p, i) => water.b.stamp(s => addWater(s), p, 0.16, [0, i, 0]))
      water.focusPos.set(0.52, 0.22, 0.32)
    }
  }
  // 6. 伸缩泡 / 食物泡 / 液泡：封闭磷脂双层囊泡壳 + 质子泵/水通道/SNARE融合束 + 腔内分子
  else if (partName === '伸缩泡' || partName === '食物泡' || partName === '液泡') {
    const lipid = use('lipid')
    if (lipid) {
      buildBilayerShell(lipid.b, 0.96, 68, C.cyan, 0.115, true)
      lipid.alpha = 0.8
      lipid.focusPos.set(0.88, 0.34, 0)
    }
    const pump = use('pump')
    if (pump) {
      [[0.96, 0.12, 0], [-0.92, 0.24, 0.2], [0, 0.94, 0.16]].forEach((p, i) => {
        pump.b.stampOriented(s => addPump(s), p, p, 0.32)
        if (i === 0) pump.focusPos.set(...p)
      })
    }
    const ch = use('channel')
    if (ch) {
      [[0.46, 0.18, 0.82], [-0.46, -0.28, 0.78]].forEach((p, i) => {
        ch.b.stampOriented(s => addHelixBundle(s, 6, 0.88, 0.24), p, p, 0.34)
        if (i === 0) ch.focusPos.set(...p)
      })
    }
    const fus = use('fusion')
    if (fus) {
      [[0, -0.92, 0.22], [0.56, -0.74, 0.18]].forEach((p, i) => {
        fus.b.stamp(s => addFusionSNARE(s), p, 0.34, [0.3, i, 0.2])
        if (i === 0) fus.focusPos.set(...p)
      })
    }
    const enz = use('enzyme')
    if (enz) {
      [[-0.2, 0.14, 0.1], [0.28, -0.14, -0.06]].forEach((p, i) => enz.b.stamp(s => addEnzyme(s, false), p, 0.42, [0, i * 0.8, 0]))
      enz.focusPos.set(-0.2, 0.14, 0.1)
    }
    const cargo = use('cargo')
    if (cargo) {
      [[0.1, 0.34, 0.22], [-0.34, -0.22, 0.24]].forEach((p, i) => cargo.b.stamp(s => addSmallCargo(s), p, 0.28, [0, i, 0]))
      cargo.focusPos.set(0.1, 0.34, 0.22)
    }
    const poly = use('polyP')
    if (poly) {
      poly.b.stamp(s => addPolyP(s), [0, 0.16, 0], 0.42, [0.2, 0.3, 0])
      poly.focusPos.set(0, 0.16, 0)
    }
    const amino = use('amino')
    if (amino) {
      [[-0.28, -0.26, 0.16], [0.32, 0.22, -0.2]].forEach((p, i) => amino.b.stamp(s => addSmallCargo(s), p, 0.28, [i, 0, 0]))
      amino.focusPos.set(-0.28, -0.26, 0.16)
    }
    const water = use('water')
    if (water) {
      [[0.36, -0.3, 0.26], [-0.38, 0.3, -0.2], [0, 0, 0.42]].forEach((p, i) => water.b.stamp(s => addWater(s), p, 0.16, [0, i, 0]))
      water.focusPos.set(0.36, -0.3, 0.26)
    }
    const salt = use('salt')
    if (salt) {
      [[0.05, 0.5, -0.2], [-0.46, -0.02, 0.26]].forEach((p, i) => salt.b.stamp(s => addIons(s), p, 0.18, [0, i, 0]))
      salt.focusPos.set(0.05, 0.5, -0.2)
    }
  }
  // 7. 伪足：母/子 F-肌动蛋白双股微丝 + 70° 分枝 Arp2/3 复合体 + 肌球蛋白马达 + ATP + 前沿双层膜 + 离子/水
  else if (partName === '伪足') {
    const actin = use('actin')
    if (actin) {
      actin.b.stamp(s => addActinFilament(s, 1.9, 11), [-0.14, 0.04, 0], 0.54, [0, 0, 0.2])
      actin.b.stamp(s => addActinFilament(s, 1.4, 8), [0.24, 0.34, 0.14], 0.48, [0, 0, 1.22]) // ~70° 分枝
      actin.b.stamp(s => addActinFilament(s, 1.4, 8), [0.22, -0.3, -0.14], 0.48, [0, 0, -1.02])
      actin.focusPos.set(-0.14, 0.04, 0)
    }
    const arp = use('arp')
    if (arp) {
      arp.b.stamp(s => addArp23(s), [-0.02, 0.08, 0.06], 0.42)
      arp.b.stamp(s => addArp23(s), [0.06, -0.08, -0.06], 0.36, [0, 0, Math.PI])
      arp.focusPos.set(-0.02, 0.08, 0.06)
    }
    const myo = use('myosin')
    if (myo) {
      myo.b.stamp(s => addMyosin(s), [-0.36, -0.28, 0.18], 0.38, [0, 0.2, 0.2])
      myo.b.stamp(s => addMyosin(s), [0.42, -0.1, 0.2], 0.34, [0, -0.4, -0.25])
      myo.focusPos.set(-0.36, -0.28, 0.18)
    }
    const atp = use('atp')
    if (atp) {
      [[-0.2, -0.44, 0.26], [0.54, 0.04, 0.28]].forEach((p, i) => atp.b.stamp(s => addATP(s), p, 0.18, [0, i, 0]))
      atp.focusPos.set(-0.2, -0.44, 0.26)
    }
    const lipid = use('lipid')
    if (lipid) {
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.22
        lipid.b.stampOriented(s => addLipid(s, C.cyan, 0.56, true, 2), [0.96 * Math.cos(a), i * 0.18, 0.52 * Math.sin(a)], [-Math.cos(a), 0, -Math.sin(a)], 0.14)
        lipid.b.stampOriented(s => addLipid(s, C.teal, 0.56, true, 2), [0.82 * Math.cos(a), i * 0.18, 0.42 * Math.sin(a)], [Math.cos(a), 0, Math.sin(a)], 0.135)
      }
      lipid.alpha = 0.85
      lipid.focusPos.set(0.92, 0, 0)
    }
    const salt = use('salt')
    if (salt) {
      [[-0.52, 0.42, 0.22], [0.12, 0.54, -0.18]].forEach((p, i) => salt.b.stamp(s => addIons(s), p, 0.18, [0, i, 0]))
      salt.focusPos.set(-0.52, 0.42, 0.22)
    }
    const water = use('water')
    if (water) {
      [[-0.56, -0.06, -0.24], [0.36, -0.48, 0.22]].forEach((p, i) => water.b.stamp(s => addWater(s), p, 0.16, [0, i, 0]))
      water.focusPos.set(-0.56, -0.06, -0.24)
    }
  }
  // 8. 线粒体：折叠嵴膜（四尾心磷脂双层）+ 呼吸链复合体 + F0F1 ATP合酶 + DNA + RNA + ATP + 水 + 离子
  else if (partName === '线粒体') {
    const cardio = use('cardio')
    if (cardio) {
      for (let i = -5; i <= 5; i++) {
        const x = i * 0.19, y = 0.16 * Math.sin(i * 0.85)
        cardio.b.stampOriented(s => addCardiolipin(s), [x, y + 0.16, 0], [0, -1, 0], 0.17)
        cardio.b.stampOriented(s => addCardiolipin(s), [x, y - 0.16, 0], [0, 1, 0], 0.17)
      }
      cardio.alpha = 0.88
      cardio.focusPos.set(0, 0.18, 0)
    }
    const resp = use('resp')
    if (resp) {
      [[-0.5, 0.02, 0], [0, 0.12, 0], [0.5, -0.02, 0]].forEach((p, i) => resp.b.stamp(s => addHelixBundle(s, 8, 0.86, 0.3), p, 0.36, [0, i * 0.5, 0]))
      resp.focusPos.set(0, 0.12, 0)
    }
    const syn = use('synthase')
    if (syn) {
      [[0.78, 0.24, 0.1], [-0.78, 0.22, -0.08]].forEach((p, i) => syn.b.stamp(s => addPump(s), p, 0.36, [0, i, 0]))
      syn.focusPos.set(0.78, 0.24, 0.1)
    }
    const dna = use('dna')
    if (dna) {
      dna.b.stamp(s => addDNA(s, 1.8, 1.5, 0.24, 14), [-0.14, -0.54, 0.18], 0.36, [0.3, 0.2, 0])
      dna.focusPos.set(-0.14, -0.54, 0.18)
    }
    const rna = use('rna')
    if (rna) {
      rna.b.stamp(s => addRNA(s), [0.36, -0.52, -0.1], 0.28, [0.2, 0.6, 0.1])
      rna.focusPos.set(0.36, -0.52, -0.1)
    }
    const atp = use('atp')
    if (atp) {
      [[0.68, 0.58, 0.16], [-0.22, 0.58, 0.2]].forEach((p, i) => atp.b.stamp(s => addATP(s), p, 0.18, [0, i, 0]))
      atp.focusPos.set(0.68, 0.58, 0.16)
    }
    const water = use('water')
    if (water) {
      [[-0.62, 0.52, -0.2], [0.24, 0.56, -0.28]].forEach((p, i) => water.b.stamp(s => addWater(s), p, 0.16, [0, i, 0]))
      water.focusPos.set(-0.62, 0.52, -0.2)
    }
    const salt = use('salt')
    if (salt) {
      [[0.52, -0.44, 0.28], [-0.52, -0.48, -0.2]].forEach((p, i) => salt.b.stamp(s => addIons(s), p, 0.18, [0, i, 0]))
      salt.focusPos.set(0.52, -0.44, 0.28)
    }
  }
  // 9. 眼点：甘油三酯脂滴阵列 + β-胡萝卜素色素链
  else if (partName === '眼点') {
    const tag = use('tag')
    if (tag) {
      for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
        tag.b.stamp(s => addTriglyceride(s), [i * 0.34, j * 0.36, (i + j) % 2 ? 0.16 : -0.16], 0.34, [0, 0.25 * i, 0])
      }
      tag.focusPos.set(0, 0, 0)
    }
    const car = use('carotene')
    if (car) {
      for (let i = -1; i <= 1; i++) {
        car.b.stamp(s => addCarotene(s), [i * 0.44, 0, 0.38], 0.34, [0.15, 0.1, 0.15 * i])
        car.b.stamp(s => addCarotene(s), [i * 0.38, 0.22, -0.3], 0.3, [0.15, 0.4, -0.15 * i])
      }
      car.focusPos.set(0, 0, 0.38)
    }
  }
  // 10. 蛋白核：RuBisCO L8S8 核心 + EPYC1 连接蛋白 + 穿过基质的半乳糖脂类囊体管 + CAH3 碳酸酐酶 + α-1,4 淀粉鞘 + 水
  else if (partName === '蛋白核') {
    const rub = use('rubisco')
    if (rub) {
      [[0, 0, 0], [-0.36, 0.26, 0.16], [0.36, -0.2, 0.18], [0.28, 0.28, -0.2], [-0.34, -0.26, -0.16]].forEach((p, i) => {
        rub.b.stamp(s => addRuBisCO(s), p, 0.34, [0, i * 0.5, 0])
      })
      rub.focusPos.set(0, 0, 0)
    }
    const link = use('linker')
    if (link) {
      link.b.stamp(s => addFlexLinker(s), [0, 0.16, 0.1], 0.58, [0, 0, 0.55])
      link.b.stamp(s => addFlexLinker(s), [0, -0.14, -0.08], 0.54, [0.35, 0.2, -0.5])
      link.focusPos.set(0, 0.16, 0.1)
    }
    const ca = use('ca')
    if (ca) {
      ca.b.stamp(s => addEnzyme(s, true), [0.48, 0.02, 0.28], 0.36, [0.2, 0.4, 0])
      ca.focusPos.set(0.48, 0.02, 0.28)
    }
    const gal = use('galacto')
    if (gal) {
      for (let i = -3; i <= 3; i++) {
        gal.b.stampOriented(s => addGalactoLipid(s), [i * 0.24, 0.12, 0.42], [0, -1, 0], 0.15)
        gal.b.stampOriented(s => addGalactoLipid(s), [i * 0.24, -0.12, 0.42], [0, 1, 0], 0.15)
      }
      gal.alpha = 0.86
      gal.focusPos.set(0, 0, 0.42)
    }
    const st = use('starch')
    if (st) {
      for (const sgn of [-1, 1]) st.b.stamp(s => addSugarChain(s, 6, false, true, false), [0, sgn * 0.72, 0], 0.56)
      st.focusPos.set(0, 0.72, 0)
    }
    const water = use('water')
    if (water) {
      [[-0.62, 0.34, 0.22], [0.6, -0.36, -0.18]].forEach((p, i) => water.b.stamp(s => addWater(s), p, 0.16, [0, i, 0]))
      water.focusPos.set(-0.62, 0.34, 0.22)
    }
  }
  // 11. 口沟及其他结构：弯曲口沟脂膜 + 微管带 + F-肌动蛋白 + 动力蛋白臂 + 糖蛋白 + ATP
  else {
    const lipid = use('lipid')
    if (lipid) {
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.2
        lipid.b.stampOriented(s => addLipid(s, C.cyan, 0.54, true, 2), [0.9 * Math.sin(a), -0.38 + 0.28 * Math.cos(a), 0.16], [0, 1, 0], 0.15)
      }
      lipid.alpha = 0.82
      lipid.focusPos.set(0, -0.12, 0.16)
    }
    const tub = use('tubulin')
    if (tub) {
      for (let i = -1; i <= 1; i++) tub.b.stamp(s => addProtofilamentTube(s, 13, 6, 0.3, false), [i * 0.46, 0.1, -0.12], 0.36, [0, 0, Math.PI / 2])
      tub.focusPos.set(0, 0.1, -0.12)
    }
    const actin = use('actin')
    if (actin) {
      actin.b.stamp(s => addActinFilament(s, 1.7, 10), [0, -0.45, 0.1], 0.52)
      actin.focusPos.set(0, -0.45, 0.1)
    }
    const dyn = use('dynein')
    if (dyn) {
      dyn.b.stamp(s => addDyneinArm(s), [-0.36, 0.26, 0.08], 0.38)
      dyn.focusPos.set(-0.36, 0.26, 0.08)
    }
    const gly = use('glyco')
    if (gly) {
      gly.b.stamp(s => addGlyphProtein(s), [0.46, -0.02, 0.24], 0.4)
      gly.focusPos.set(0.46, 0.06, 0.24)
    }
    const atp = use('atp')
    if (atp) {
      atp.b.stamp(s => addATP(s), [0.36, 0.42, 0.22], 0.22)
      atp.focusPos.set(0.36, 0.42, 0.22)
    }
    // 兜底：若出现未单独编排的键，按真实单分子绘制
    entries.forEach((e, i) => {
      if (!builders.has(e.key)) {
        const slot = use(e.key)
        const a = i * tau / entries.length
        const p = [0.5 * Math.cos(a), 0.36 * Math.sin(a), 0.12]
        slot.b.stamp(s => paintShape(s, e.shape, e.key), p, 0.38)
        slot.focusPos.set(...p)
      }
    })
  }

  // 严格按 entries 顺序输出 items，保证与 UI 列表索引一一对应
  entries.forEach(entry => {
    const slot = builders.get(entry.key)
    const node = slot ? slot.b.build(slot.alpha, true) : new T.Group()
    node.userData.key = entry.key
    group.add(node)
    items.push({
      key: entry.key,
      entry,
      node,
      focusPos: slot ? slot.focusPos.clone() : new T.Vector3(0, 0, 0)
    })
  })

  return { group, items }
}
