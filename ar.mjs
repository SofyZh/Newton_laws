// Three.js предварительно загружается на устройствах с WebXR.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';

export async function createXR(session, tick, onEnd, quality = 0.6) {
    const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'high-performance'
    });
    renderer.xr.enabled = true;
    // Масштаб задаётся до подключения XR.
    renderer.xr.setFramebufferScaleFactor(quality);
    renderer.xr.setReferenceSpaceType('local');
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 30);
    const group = new THREE.Group();
    group.visible = false;
    group.scale.setScalar(0.55);
    scene.add(group);

    function box(width, height, depth, color) {
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(width, height, depth),
            new THREE.MeshBasicMaterial({ color })
        );
        group.add(mesh);
        return mesh;
    }

    const platform = box(1.8, 0.05, 0.35, 0x64748b);
    platform.position.y = -0.025;
    const bodyA = box(0.18, 0.18, 0.18, 0x38bdf8);
    const bodyB = box(0.18, 0.18, 0.18, 0xfbbf24);
    const right = new THREE.Vector3(1, 0, 0);
    const left = new THREE.Vector3(-1, 0, 0);
    const velocityColor = new THREE.Color(0x69e4cd);
    const forceColor = new THREE.Color(0xff7777);
    const arrows = [0, 1].map(() => {
        const arrow = new THREE.ArrowHelper(right, new THREE.Vector3(), 0.2, 0xff7777);
        group.add(arrow);
        return arrow;
    });

    let previousLaw;
    let previousForce;

    function update(model) {
        bodyA.position.set(model.a, 0.09, 0);
        bodyB.position.set(model.b, 0.09, 0);
        bodyB.visible = model.law === 3;
        arrows.forEach((arrow, index) => {
            arrow.visible = (index === 0 || model.law === 3) &&
                (model.law === 1 || model.force > 0);
            arrow.position.set(index === 0 ? model.a : model.b, 0.27, 0);
            if (previousLaw !== model.law || previousForce !== model.force) {
                arrow.setDirection(index === 0 && model.law === 3 ? left : right);
                arrow.setLength(model.arrowLength, 0.045, 0.035);
                arrow.setColor(model.law === 1 ? velocityColor : forceColor);
            }
        });
        previousLaw = model.law;
        previousForce = model.force;
    }

    let ended = false;
    function dispose() {
        if (ended) return;
        ended = true;
        renderer.setAnimationLoop(null);
        scene.traverse((object) => {
            object.geometry?.dispose();
            object.material?.dispose();
        });
        renderer.dispose();
        onEnd();
    }

    try {
        await renderer.xr.setSession(session);
        session.addEventListener('end', dispose, { once: true });
        if (ended) throw new Error('Сеанс AR завершён');
        const referenceSpace = renderer.xr.getReferenceSpace();
        let placed = false;
        renderer.setAnimationLoop((now, frame) => {
            const pose = !placed ? frame?.getViewerPose(referenceSpace) : null;
            if (!placed && pose) {
                // Помещаем модель один раз перед пользователем в локальной системе.
                // Не выполняем поиск поверхности или распознавание изображения.
                const p = pose.transform.position;
                const q = pose.transform.orientation;
                const forward = new THREE.Vector3(0, 0, -1)
                    .applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
                forward.y = 0;
                if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
                forward.normalize();
                group.position.set(p.x + forward.x * 1.2, p.y - 0.12, p.z + forward.z * 1.2);
                group.rotation.y = Math.atan2(-forward.x, -forward.z);
                group.visible = true;
                placed = true;
            }
            // XR продолжает рендерить каждый кадр для плавного трекинга.
            tick(now);
            renderer.render(scene, camera);
        });
    } catch (error) {
        dispose();
        throw error;
    }

    return { update, end: () => session.end().catch(() => dispose()) };
}
