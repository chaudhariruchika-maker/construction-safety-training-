import * as THREE from "three";

export class PlayerController {
  constructor({ domElement, camera, colliders, bounds }) {
    this.domElement = domElement;
    this.camera = camera;
    this.colliders = colliders;
    this.bounds = bounds;
    this.height = 1.68;
    this.radius = 0.42;
    this.moveSpeed = 4.4;
    this.pitch = -0.08;
    this.yaw = Math.PI;
    this.enabled = false;
    this.position = new THREE.Vector3(-6, this.height, 12.5);
    this.keys = new Set();
    this.pointerLocked = false;
    this.mouseSensitivity = 0.0023;
    this.tempMove = new THREE.Vector3();
    this.bindEvents();
    this.updateCameraTransform();
  }

  bindEvents() {
    document.addEventListener("keydown", (event) => {
      this.keys.add(event.code);
    });
    document.addEventListener("keyup", (event) => {
      this.keys.delete(event.code);
    });
    document.addEventListener("mousemove", (event) => {
      if (!this.enabled || !this.pointerLocked) return;
      this.yaw -= event.movementX * this.mouseSensitivity;
      this.pitch -= event.movementY * this.mouseSensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.05, 1.05);
      this.updateCameraTransform();
    });
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === this.domElement;
    });
  }

  setEnabled(enabled) {
    this.enabled = enabled;
  }

  requestPointerLock() {
    this.domElement.requestPointerLock?.();
  }

  exitPointerLock() {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock?.();
    }
  }

  isLocked() {
    return this.pointerLocked;
  }

  update(dt) {
    if (!this.enabled || !this.pointerLocked) {
      this.updateCameraTransform();
      return;
    }

    this.tempMove.set(0, 0, 0);
    const forward = Number(this.keys.has("KeyW")) - Number(this.keys.has("KeyS"));
    const strafe = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA"));

    if (forward || strafe) {
      const forwardVector = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const rightVector = new THREE.Vector3().crossVectors(forwardVector, new THREE.Vector3(0, 1, 0)).negate();
      this.tempMove.addScaledVector(forwardVector, forward);
      this.tempMove.addScaledVector(rightVector, strafe);
      this.tempMove.normalize().multiplyScalar(this.moveSpeed * dt);
    }

    if (this.tempMove.lengthSq() > 0) {
      const candidateX = this.position.clone();
      candidateX.x += this.tempMove.x;
      if (!this.collides(candidateX)) {
        this.position.x = candidateX.x;
      }

      const candidateZ = this.position.clone();
      candidateZ.z += this.tempMove.z;
      if (!this.collides(candidateZ)) {
        this.position.z = candidateZ.z;
      }
    }

    this.position.x = THREE.MathUtils.clamp(this.position.x, this.bounds.minX, this.bounds.maxX);
    this.position.z = THREE.MathUtils.clamp(this.position.z, this.bounds.minZ, this.bounds.maxZ);
    this.updateCameraTransform();
  }

  collides(candidate) {
    for (const collider of this.colliders) {
      if (!collider) continue;
      if (candidate.y < collider.min.y || candidate.y > collider.max.y) continue;
      if (candidate.x + this.radius < collider.min.x) continue;
      if (candidate.x - this.radius > collider.max.x) continue;
      if (candidate.z + this.radius < collider.min.z) continue;
      if (candidate.z - this.radius > collider.max.z) continue;
      return true;
    }
    return false;
  }

  updateCameraTransform() {
    this.camera.position.copy(this.position);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  getPosition() {
    return this.position.clone();
  }
}
