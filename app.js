'use strict';

const $ = (id) => document.getElementById(id);
const DURATION = 3;

const lessons = {
    1: {
        label: 'ИНЕРЦИЯ',
        title: 'Первый закон Ньютона',
        definition: 'В инерциальной системе отсчёта тело сохраняет состояние покоя или равномерного прямолинейного движения, если равнодействующая сил равна нулю.',
        formula: 'ΣF = 0 ⇒ v = const',
        explanation: 'Шайба на гладкой поверхности продолжает движение с постоянной скоростью. Масса не меняет скорость при нулевой результирующей силе.',
        limits: 'Трение отсутствует, вертикальные силы компенсированы.',
        hint: 'Начальная скорость — 1 м/с. Зелёная стрелка обозначает скорость.'
    },
    2: {
        label: 'ДИНАМИКА',
        title: 'Второй закон Ньютона',
        definition: 'В инерциальной системе отсчёта ускорение тела постоянной массы прямо пропорционально равнодействующей сил и обратно пропорционально массе.',
        formula: 'ΣF = m·a',
        explanation: 'При одинаковой силе лёгкая тележка ускоряется сильнее тяжёлой. Направление ускорения совпадает с направлением равнодействующей.',
        limits: 'Тело начинает движение из покоя; сила постоянна, трение отсутствует.',
        hint: 'Красная стрелка обозначает результирующую силу.'
    },
    3: {
        label: 'ВЗАИМОДЕЙСТВИЕ',
        title: 'Третий закон Ньютона',
        definition: 'Два тела действуют друг на друга с силами, равными по модулю и противоположными по направлению.',
        formula: 'F⃗ AB = −F⃗ BA',
        explanation: 'Две тележки разъезжаются под действием взаимных сил. Эти силы приложены к разным телам, поэтому не компенсируют друг друга на одном теле.',
        limits: 'Идеализированное отталкивание постоянной силой; внешняя результирующая сила системы равна нулю.',
        hint: 'Красные стрелки равны по длине; ускорения могут различаться.'
    }
};

let law = 1;
let time = 0;
let state = 'ready';
let lastFrame = null;
let xr = null;
let startingAR = false;
let previewFrame = null;
let lastMetrics = -Infinity;
let arModule = null;

// Один форматтер вместо создания форматтера для каждого числа.
const numberFormat = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});


function format(value) {
    return numberFormat.format(value);
}

function status(message) {
    $('status').textContent = message;
}

function buttons() {
    $('run').disabled = state === 'running' || startingAR;
    $('pause').disabled = state !== 'running';
    $('run').textContent = state === 'paused' ? '▶ Продолжить'
        : state === 'done' ? '▶ Повторить' : '▶ Запустить';
}

function reset() {
    stopPreview();
    time = 0;
    lastFrame = null;
    state = 'ready';
    status('Готово к запуску');
    buttons();
    render();
}

function pause(message = 'Опыт приостановлен') {
    if (state === 'running') {
        state = 'paused';
        lastFrame = null;
    }
    stopPreview();
    status(message);
    buttons();
    render();
}

function selectLaw(number) {
    law = number;
    const lesson = lessons[law];

    for (const button of document.querySelectorAll('[data-law]')) {
        button.setAttribute('aria-pressed', String(Number(button.dataset.law) === law));
    }
    for (const id of ['title', 'definition', 'formula', 'explanation', 'limits', 'hint']) {
        $(id).textContent = lesson[id];
    }
    $('sceneLabel').textContent = `0${law} / ${lesson.label}`;
    $('theoryNum').textContent = `0${law}`;
    $('forceRow').hidden = law === 1;
    $('mass2Row').hidden = law !== 3;
    reset();
}

function outputs() {
    for (const id of ['mass', 'force', 'mass2']) {
        const unit = id === 'force' ? ' Н' : ' кг';
        $(id + 'Out').textContent = $(id).value.replace('.', ',') + unit;
    }
}

// Одна математическая модель используется в обычном режиме и WebXR.
function getModel() {
    const mass = Number($('mass').value);
    const force = Number($('force').value);
    const mass2 = Number($('mass2').value);
    const values = sample(law, mass, force, time, mass2);
    const scale = projection(law, mass, force, mass2, DURATION);

    return {
        law, force, values,
        a: (law === 3 ? -0.15 : -0.65) + values.x * scale,
        b: 0.15 + values.x2 * scale,
        arrowLength: law === 1 ? 0.23 : 0.11 + force * 0.014,
        arrowColor: law === 1 ? '#69e4cd' : '#ff7777'
    };
}

function updateMetrics(model) {
    const { values, force } = model;
    $('time').textContent = format(time) + ' с';
    $('acc').textContent = format(values.a) + ' м/с²';
    $('vel').textContent = format(values.v) + ' м/с';
    $('dist').textContent = format(values.x) + ' м';
    $('progress').value = time;
    $('extra').hidden = law !== 3;
    $('extra').textContent = `Тело B: a = ${format(values.a2)} м/с²; ` +
        `v = ${format(values.v2)} м/с; Δx = ${format(values.x2)} м. ` +
        `|F_AB| = |F_BA| = ${format(force)} Н`;
}

function drawPreview(model) {
    const canvas = $('preview');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#08121f';
    ctx.fillRect(0, 0, width, height);
    const unit = Math.min(width * 0.42, 290);
    const cx = width / 2;
    const cy = height * 0.46;

    ctx.strokeStyle = '#1b3043';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = cx % 32; x < width; x += 32) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += 32) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
    }
    ctx.stroke();

    const size = Math.max(24, 0.18 * unit);
    const floor = cy + size / 2;
    ctx.fillStyle = '#334a61';
    ctx.fillRect(cx - 0.9 * unit, floor, 1.8 * unit, 12);
    ctx.fillStyle = '#8296ac';
    ctx.fillRect(cx - 0.9 * unit, floor, 1.8 * unit, 3);

    function body(position, color, label) {
        const x = cx + position * unit;
        ctx.fillStyle = color;
        ctx.fillRect(x - size / 2, cy - size / 2, size, size);
        ctx.fillStyle = '#091522';
        ctx.font = 'bold 14px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(label, x, cy + 5);
    }

    function arrow(position, direction) {
        const x = cx + position * unit;
        const y = cy - size / 2 - 20;
        const end = x + direction * model.arrowLength * unit;
        ctx.strokeStyle = model.arrowColor;
        ctx.fillStyle = model.arrowColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(end, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(end, y);
        ctx.lineTo(end - direction * 8, y - 5);
        ctx.lineTo(end - direction * 8, y + 5);
        ctx.closePath();
        ctx.fill();
        ctx.font = '12px system-ui';
        ctx.textAlign = 'center';
        const label = law === 1 ? 'v = 1 м/с' : `F = ${model.force} Н`;
        ctx.fillText(label, (x + end) / 2, y - 10);
    }

    body(model.a, '#38bdf8', 'A');
    if (law === 3) body(model.b, '#fbbf24', 'B');
    if (law === 1 || model.force > 0) {
        arrow(model.a, law === 3 ? -1 : 1);
        if (law === 3) arrow(model.b, 1);
    }
    ctx.fillStyle = '#a9b9ce';
    ctx.font = '12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Модель движения · масштаб адаптивный', cx, floor + 30);
}

function render() {
    const model = getModel();
    const now = performance.now();
    // Показания обновляются 10 раз в секунду, но движение — каждый кадр.
    if (state !== 'running' || now - lastMetrics >= 100) {
        updateMetrics(model);
        lastMetrics = now;
    }
    if (xr) xr.update(model);
    else if (!startingAR) drawPreview(model);
}

function tick(now) {
    if (state !== 'running') return;

    if (lastFrame !== null) {
        time = Math.min(
            DURATION,
            time + Math.max(0, (now - lastFrame) / 1000)
        );
    }
    lastFrame = now;
    if (time >= DURATION) {
        state = 'done';
        lastFrame = null;
        status('Опыт завершён');
        buttons();
    }
    render();
}

function frame(now) {
    previewFrame = null;
    if (xr || startingAR || state !== 'running') return;
    tick(now);
    schedulePreview();
}

function schedulePreview() {
    if (!xr && !startingAR && state === 'running' && previewFrame === null) {
        previewFrame = requestAnimationFrame(frame);
    }
}

function stopPreview() {
    if (previewFrame !== null) {
        cancelAnimationFrame(previewFrame);
        previewFrame = null;
    }
}

// Предварительная загрузка не требует разрешения на камеру.
async function prepareAR() {
    if (!window.isSecureContext || !navigator.xr) return;
    $('ar').disabled = true;
    $('ar').textContent = 'Загрузка AR…';
    try {
        arModule = await import('./ar.mjs');
    } catch (error) {
        notify('Не удалось загрузить Three.js. Проверьте подключение к интернету.');
    } finally {
        $('ar').disabled = false;
        $('ar').textContent = 'Открыть AR';
    }
}

// WebXR не использует изображения, маркеры и компилятор MindAR.
function notify(message) {
    $('arNotice').textContent = message;
    $('arNotice').hidden = !message;
}

async function openAR() {
    if (xr || startingAR) return;
    if (!window.isSecureContext || !navigator.xr) {
        notify('AR недоступен. Требуется совместимое устройство и HTTPS. Обычная модель работает без камеры.');
        return;
    }

    if (!arModule) {
        await prepareAR();
        if (arModule) notify('AR готов. Нажмите «Открыть AR» ещё раз.');
        return;
    }
    startingAR = true;
    stopPreview();
    $('ar').disabled = true;
    if (state === 'running') pause();
    buttons();
    notify('');
    let session;
    $('stage').classList.add('xr-active');
    $('preview').hidden = true;
    try {
        // Вызов выполняется непосредственно по нажатию пользователя.
        session = await navigator.xr.requestSession('immersive-ar', {
            requiredFeatures: ['local', 'dom-overlay'],
            domOverlay: { root: $('stage') }
        });
        const quality = Number($('arQuality').value);
        xr = await arModule.createXR(session, tick, closeAR, quality);
        xr.update(getModel());
        $('exitAR').hidden = false;
        $('ar').setAttribute('aria-pressed', 'true');
        $('modeLabel').textContent = 'Дополненная реальность';
        status('Модель перед вами. Нажмите «Запустить».');
    } catch (error) {
        if (session) await session.end().catch(() => {});
        closeAR();
        notify('Не удалось открыть AR: ' + error.message);
    } finally {
        startingAR = false;
        $('ar').disabled = false;
        buttons();
        if (!xr) render();
    }
}

function closeAR() {
    xr = null;
    lastFrame = null;
    $('stage').classList.remove('xr-active');
    $('preview').hidden = false;
    $('exitAR').hidden = true;
    $('ar').setAttribute('aria-pressed', 'false');
    $('modeLabel').textContent = 'Виртуальная лаборатория';
    if (state === 'running') pause();
    else status('Обычная визуализация');
    render();
}

$('run').addEventListener('click', () => {
    if (state === 'done') time = 0;
    state = 'running';
    lastFrame = null;
    status('Эксперимент выполняется');
    buttons();
    schedulePreview();
});
$('pause').addEventListener('click', () => pause());
$('reset').addEventListener('click', reset);
$('ar').addEventListener('click', openAR);
$('exitAR').addEventListener('click', () => xr?.end());

for (const button of document.querySelectorAll('[data-law]')) {
    button.addEventListener('click', () => selectLaw(Number(button.dataset.law)));
}
for (const id of ['mass', 'force', 'mass2']) {
    $(id).addEventListener('input', () => {
        outputs();
        reset();
    });
}

document.addEventListener('visibilitychange', () => {
    if (document.hidden && !xr && state === 'running') {
        pause('Опыт приостановлен при переключении вкладки');
    }
});
window.addEventListener('pagehide', () => xr?.end());

outputs();
selectLaw(1);
// Перерисовка статичной модели нужна только при изменении размеров.
window.addEventListener('resize', () => {
    if (!xr && !startingAR) render();
});
if (window.ResizeObserver) {
    new ResizeObserver(() => {
        if (!xr && !startingAR) render();
    }).observe($('preview'));
}
prepareAR();
