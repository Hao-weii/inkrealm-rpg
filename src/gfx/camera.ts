// 第三人稱跟隨相機。
import { m4, v3, clamp, type Mat4, type Vec3 } from '../core/math';

export class Camera {
  target: Vec3 = [0, 0, 0];
  yaw = -Math.PI / 2;
  pitch = 0.6;
  distance = 20;
  fovy = 0.85;
  aspect = 16 / 9;
  near = 0.1;
  far = 260;

  eye: Vec3 = [0, 0, 0];
  view: Mat4 = m4.identity();
  proj: Mat4 = m4.identity();
  viewProj: Mat4 = m4.identity();
  invViewProj: Mat4 = m4.identity();
  right: Vec3 = [1, 0, 0];
  up: Vec3 = [0, 1, 0];
  forward: Vec3 = [0, 0, -1];

  /** 相機不可低於地面：由外部提供地面高度。 */
  update(groundAt?: (x: number, z: number) => number): void {
    this.pitch = clamp(this.pitch, 0.25, 1.35);
    const cp = Math.cos(this.pitch);
    let eye: Vec3 = [
      this.target[0] - Math.cos(this.yaw) * cp * this.distance,
      this.target[1] + Math.sin(this.pitch) * this.distance,
      this.target[2] - Math.sin(this.yaw) * cp * this.distance,
    ];
    if (groundAt) {
      const g = groundAt(eye[0], eye[2]) + 1.5;
      if (eye[1] < g) eye = [eye[0], g, eye[2]];
    }
    this.eye = eye;
    this.view = m4.lookAt(eye, this.target, [0, 1, 0]);
    this.proj = m4.perspective(this.fovy, this.aspect, this.near, this.far);
    this.viewProj = m4.multiply(this.proj, this.view);
    this.invViewProj = m4.invert(this.viewProj) ?? m4.identity();
    this.forward = v3.norm(v3.sub(this.target, eye));
    this.right = v3.norm(v3.cross(this.forward, [0, 1, 0]));
    this.up = v3.cross(this.right, this.forward);
  }

  /** 世界座標 → 螢幕像素（左上為原點）；在相機後方回傳 null。 */
  project(p: Vec3, width: number, height: number): [number, number] | null {
    const c = m4.transformPoint(this.viewProj, p);
    if (c[3] <= 0.01) return null;
    const x = c[0] / c[3];
    const y = c[1] / c[3];
    return [(x * 0.5 + 0.5) * width, (1 - (y * 0.5 + 0.5)) * height];
  }

  /** 螢幕像素 → 世界射線。 */
  ray(px: number, py: number, width: number, height: number): { origin: Vec3; dir: Vec3 } {
    const x = (px / width) * 2 - 1;
    const y = 1 - (py / height) * 2;
    const far = m4.transformPoint(this.invViewProj, [x, y, 1]);
    const p: Vec3 = [far[0] / far[3], far[1] / far[3], far[2] / far[3]];
    return { origin: this.eye, dir: v3.norm(v3.sub(p, this.eye)) };
  }

  /** 平面移動用：相機在 XZ 平面的前方與右方。 */
  planarBasis(): { fwd: [number, number]; right: [number, number] } {
    const f: [number, number] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    return { fwd: f, right: [-f[1], f[0]] };
  }
}
