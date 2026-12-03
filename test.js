'use strict';

const assert = require('node:assert/strict');
const { sample, projection } = require('./physics');
let count = 0;

function equal(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
    count++;
}

for (const mass of [1, 2, 5]) {
    for (const force of [0, 4, 10]) {
        for (const time of [0, 1, 3]) {
            const first = sample(1, mass, force, time);
            equal(first.a, 0);
            equal(first.v, 1);
            equal(first.x, time);
            const second = sample(2, mass, force, time);
            equal(second.a, force / mass);
            equal(second.v, force / mass * time);
            equal(second.x, force / mass * time ** 2 / 2);
            for (const mass2 of [1, 2, 5]) {
                const third = sample(3, mass, force, time, mass2);
                equal(mass * third.v + mass2 * third.v2, 0);
                equal(mass * third.a + mass2 * third.a2, 0);
                const scale = projection(3, mass, force, mass2);
                assert.ok(Math.abs(third.x) * scale <= 0.480001);
                assert.ok(third.x2 * scale <= 0.480001);
                count += 2;
            }
        }
    }
}
for (const args of [[2, 0, 4, 1], [2, 1, -1, 1], [4, 1, 4, 1], [2, 1, 4, -1]]) {
    assert.throws(() => sample(...args), RangeError);
    count++;
}
console.log(`${count} checks passed`);
