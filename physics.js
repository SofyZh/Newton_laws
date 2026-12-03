'use strict';

// Аналитические решения для прямолинейного движения (единицы СИ).
function sample(law, mass, force, time, mass2 = 2) {
    if (
        ![1, 2, 3].includes(law) ||
        ![mass, force, time, mass2].every(Number.isFinite) ||
        mass <= 0 || mass2 <= 0 || force < 0 || time < 0
    ) {
        throw new RangeError('Некорректные параметры эксперимента');
    }

    const a = law === 1 ? 0 : (law === 2 ? force / mass : -force / mass);
    const a2 = law === 3 ? force / mass2 : 0;

    return {
        x: law === 1 ? time : a * time ** 2 / 2,
        v: law === 1 ? 1 : a * time,
        a,
        x2: a2 * time ** 2 / 2,
        v2: a2 * time,
        a2,
        f: law === 1 ? 0 : force
    };
}

// Общий масштаб для обоих тел сохраняет отношение перемещений.
function projection(law, mass, force, mass2, duration = 3) {
    const end = sample(law, mass, force, duration, mass2);
    const distance = Math.max(Math.abs(end.x), Math.abs(end.x2), 0.001);
    const travel = law === 3 ? 0.48 : 1.15;

    return Math.min(0.25, travel / distance);
}

if (typeof module !== 'undefined') {
    module.exports = { sample, projection };
}
