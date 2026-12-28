// Jolt Physics, held to a plane. The game speaks pixels with y down; Jolt gets metres with y up.
// 16 px = 1 m. Nothing outside this file knows about Jolt.
const M = 16;
let J = null;
export async function loadPhysics(init) { if (!J) J = await init(); return J; }

const STATIC = 0, MOVING = 1;

export class Body {
  constructor(raw, id, shape, o) {
    this.raw = raw; this.id = id; this.data = o.data; this.mass = o.mass || 0; this.w = o.w; this.h = o.h; this.r = o.r; this.fixed = !!o.fixed;
    this.x = this.px = o.x; this.y = this.py = o.y; this.a = this.pa = o.a || 0; this.vx = this.vy = this.va = 0; this.awake = true; this.dead = false;
  }
}

export class World {
  constructor(gravity = 10) {
    const s = new J.JoltSettings();
    const pairs = new J.ObjectLayerPairFilterTable(2); pairs.EnableCollision(STATIC, MOVING); pairs.EnableCollision(MOVING, MOVING);
    const b0 = new J.BroadPhaseLayer(0), b1 = new J.BroadPhaseLayer(1);
    const bp = new J.BroadPhaseLayerInterfaceTable(2, 2); bp.MapObjectToBroadPhaseLayer(STATIC, b0); bp.MapObjectToBroadPhaseLayer(MOVING, b1);
    s.mObjectLayerPairFilter = pairs; s.mBroadPhaseLayerInterface = bp;
    s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pairs, 2);
    s.mMaxWorkerThreads = 0; s.mMaxBodies = 400; s.mMaxBodyPairs = 2048; s.mMaxContactConstraints = 1024;
    this.jolt = new J.JoltInterface(s); J.destroy(s); J.destroy(b0); J.destroy(b1);
    this.sys = this.jolt.GetPhysicsSystem(); this.bi = this.sys.GetBodyInterface();
    this.v = new J.Vec3(0, 0, 0); this.v2 = new J.Vec3(0, 0, 0); this.p = new J.RVec3(0, 0, 0); this.q = new J.Quat(0, 0, 0, 1);
    this.gravity = gravity; this.v.Set(0, -gravity, 0); this.sys.SetGravity(this.v);
    this.bodies = new Map(); this.next = 1;
    this.onHit = null;      // (a, b, speed, nx, ny, x, y) with speed = closing speed in px/s
    this.passes = null;     // (a, b, speed) => true to let them through this step
    const L = (this.listener = new J.ContactListenerJS());
    const get = (ptr) => this.bodies.get(J.wrapPointer(ptr, J.Body).GetUserData());
    L.OnContactValidate = (a, b) => {
      if (this.passes) { const A = get(a), B = get(b); if (A && B && (A.dead || B.dead || this.passes(A, B))) return J.ValidateResult_RejectAllContactsForThisBodyPair; }
      return J.ValidateResult_AcceptAllContactsForThisBodyPair;
    };
    L.OnContactAdded = (a, b, m) => {
      const A = get(a), B = get(b); if (!A || !B || !this.onHit) return;
      const mf = J.wrapPointer(m, J.ContactManifold), n = mf.mWorldSpaceNormal, nx = n.GetX(), ny = -n.GetY();
      const c = mf.GetWorldSpaceContactPointOn1(0), x = c.GetX() * M, y = -c.GetY() * M;
      // speed of each body at the contact point, along the normal
      const va = (A.vx - A.va * (y - A.y)) * nx + (A.vy + A.va * (x - A.x)) * ny, vb = (B.vx - B.va * (y - B.y)) * nx + (B.vy + B.va * (x - B.x)) * ny;
      const s = va - vb; if (s > 12) this.onHit(A, B, s, nx, ny, x, y);
    };
    L.OnContactPersisted = () => {}; L.OnContactRemoved = () => {};
    this.sys.SetContactListener(L);
  }
  _add(shape, o) {
    this.p.Set(o.x / M, -o.y / M, 0); const h = -(o.a || 0) / 2; this.q.Set(0, 0, Math.sin(h), Math.cos(h));
    const cs = new J.BodyCreationSettings(shape, this.p, this.q, o.fixed ? J.EMotionType_Static : J.EMotionType_Dynamic, o.fixed ? STATIC : MOVING);
    if (!o.fixed) {
      cs.mAllowedDOFs = J.EAllowedDOFs_Plane2D;
      cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; cs.mMassPropertiesOverride.mMass = o.mass;
      cs.mLinearDamping = o.damp ?? 0.02; cs.mAngularDamping = o.adamp ?? 0.25;
      if (o.fast) cs.mMotionQuality = J.EMotionQuality_LinearCast;
      cs.mMaxAngularVelocity = 30;
    }
    cs.mFriction = o.friction ?? 0.6; cs.mRestitution = o.bounce ?? 0.05; cs.mGravityFactor = o.gravity ?? 1;
    const id = this.next++; cs.mUserData = id;
    const raw = this.bi.CreateBody(cs); J.destroy(cs);
    const b = new Body(raw, id, shape, o); this.bodies.set(id, b);
    this.bi.AddBody(raw.GetID(), J.EActivation_Activate);
    return b;
  }
  box(o) { this.v2.Set(o.w / 2 / M, o.h / 2 / M, 0.4); return this._add(new J.BoxShape(this.v2, 0.02, null), o); }
  ball(o) { return this._add(new J.SphereShape(o.r / M, null), o); }
  hull(pts, o) { // a convex outline, given in px round its centre
    const s = new J.ConvexHullShapeSettings();
    for (const [x, y] of pts) for (const z of [-0.4, 0.4]) { this.v2.Set(x / M, -y / M, z); s.mPoints.push_back(this.v2); }
    s.mMaxConvexRadius = 0.03; const res = s.Create(), sh = res.Get(); sh.AddRef(); J.destroy(s);
    const b = this._add(sh, o); sh.Release(); return b;
  }
  remove(b) {
    if (!this.bodies.has(b.id)) return; b.dead = true; this.bodies.delete(b.id);
    const id = b.raw.GetID(); this.bi.RemoveBody(id); this.bi.DestroyBody(id); b.raw = null;
  }
  step(dt) {
    for (const b of this.bodies.values()) { b.px = b.x; b.py = b.y; b.pa = b.a; }
    this.jolt.Step(dt, 2);
    for (const b of this.bodies.values()) if (!b.fixed) this.pull(b);
  }
  pull(b) {
    b.awake = b.raw.IsActive(); if (!b.awake) { b.vx = b.vy = b.va = 0; return; }
    const p = b.raw.GetPosition(); b.x = p.GetX() * M; b.y = -p.GetY() * M;
    const q = b.raw.GetRotation(); let a = -2 * Math.atan2(q.GetZ(), q.GetW());
    while (a - b.pa > Math.PI) a -= 2 * Math.PI; while (a - b.pa < -Math.PI) a += 2 * Math.PI; b.a = a;
    const v = b.raw.GetLinearVelocity(); b.vx = v.GetX() * M; b.vy = -v.GetY() * M; b.va = -b.raw.GetAngularVelocity().GetZ();
  }
  vel(b, vx, vy) { b.vx = vx; b.vy = vy; this.wake(b); this.v.Set(vx / M, -vy / M, 0); b.raw.SetLinearVelocity(this.v); }
  spin(b, va) { b.va = va; this.wake(b); this.v.Set(0, 0, -va); b.raw.SetAngularVelocity(this.v); }
  wake(b) { this.bi.ActivateBody(b.raw.GetID()); }
  setGravity(b, k) { this.bi.SetGravityFactor(b.raw.GetID(), k); }
  destroy() { for (const b of [...this.bodies.values()]) this.remove(b); this.sys.SetContactListener(null); J.destroy(this.listener); J.destroy(this.jolt); for (const k of ['v', 'v2', 'p', 'q']) J.destroy(this[k]); this.bodies.clear(); }
}
