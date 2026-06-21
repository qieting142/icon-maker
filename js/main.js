/**
 * Main Controller - 主控逻辑
 * 串联所有模块，绑定 UI 事件
 */

(function () {
    'use strict';

    // ===== DOM 引用 =====
    const canvas = document.getElementById('mainCanvas');
    const canvasWrapper = document.getElementById('canvasWrapper');
    const statusText = document.getElementById('statusText');
    const canvasCursorPos = document.getElementById('canvasCursorPos');
    const brushSizeSlider = document.getElementById('brushSize');
    const brushSizeDisplay = document.getElementById('brushSizeDisplay');
    const brushPreview = document.getElementById('brushPreview');
    const brushPresets = document.querySelectorAll('.brush-preset');
    const currentColorInput = document.getElementById('currentColor');
    const colorHexInput = document.getElementById('colorHex');
    const colorPresets = document.getElementById('colorPresets');
    const toolBtns = document.querySelectorAll('.tool-btn');
    const importBtn = document.getElementById('importBtn');
    const fileInput = document.getElementById('fileInput');
    const exportBtn = document.getElementById('exportBtn');
    const clearBtn = document.getElementById('clearBtn');
    const undoBtn = document.getElementById('undoBtn');
    const sizeOptions = document.getElementById('sizeOptions');
    const cornerSlider = document.getElementById('cornerSlider');
    const cornerValue = document.getElementById('cornerValue');
    const transparentFill = document.getElementById('transparentFill');
    const overlay = document.getElementById('overlay');
    const overlayText = document.getElementById('overlayText');

    // ===== 初始化引擎 =====
    const engine = new CanvasEngine(canvas);
    const cropper = new ImageCropper();
    const importer = new ImageImporter(canvas, engine.ctx, cropper);
    const exporter = new IcoExporter(engine);

    engine.attachEvents();

    // ===== 状态更新 =====
    function setStatus(msg) {
        statusText.innerHTML = msg;
    }

    function setCursorPos(x, y) {
        canvasCursorPos.textContent = `坐标: (${x}, ${y})`;
    }

    function showOverlay(msg) {
        overlayText.textContent = msg;
        overlay.classList.remove('hidden');
    }

    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    function updateBrushPreview() {
        const size = parseInt(brushSizeSlider.value);
        const previewSize = Math.min(32, Math.max(2, size));
        brushPreview.style.width = previewSize + 'px';
        brushPreview.style.height = previewSize + 'px';
    }

    function setBrushSize(size) {
        // 更新引擎
        engine.setBrushSize(size);
        // 更新滑块
        brushSizeSlider.value = size;
        brushSizeDisplay.textContent = size + 'px';
        // 更新预设按钮状态
        brushPresets.forEach(btn => {
            btn.classList.toggle('active', parseInt(btn.dataset.size) === size);
        });
        updateBrushPreview();
    }

    // ===== 工具切换 =====
    toolBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            toolBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            engine.setTool(btn.dataset.tool);
            setStatus(`当前工具: ${btn.querySelector('span').textContent}`);
        });
    });

    // ===== 颜色选择 =====
    function setColor(color) {
        engine.setColor(color);
        currentColorInput.value = color;
        colorHexInput.value = color;
        colorPresets.querySelectorAll('.color-swatch').forEach(el => {
            el.classList.toggle('active', el.dataset.color === color);
        });
    }

    colorPresets.addEventListener('click', (e) => {
        const swatch = e.target.closest('.color-swatch');
        if (!swatch) return;
        setColor(swatch.dataset.color);
    });

    currentColorInput.addEventListener('input', (e) => {
        setColor(e.target.value);
    });

    colorHexInput.addEventListener('change', (e) => {
        let val = e.target.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(val)) {
            setColor(val);
        } else {
            e.target.value = engine.color;
        }
    });

    colorHexInput.addEventListener('blur', (e) => {
        const val = e.target.value.trim();
        if (!/^#[0-9a-f]{6}$/i.test(val)) {
            e.target.value = engine.color;
        }
    });

    // ===== 画笔大小 =====
    brushSizeSlider.addEventListener('input', () => {
        setBrushSize(parseInt(brushSizeSlider.value));
    });

    brushPresets.forEach(btn => {
        btn.addEventListener('click', () => {
            setBrushSize(parseInt(btn.dataset.size));
        });
    });

    // ===== 撤销 =====
    undoBtn.addEventListener('click', () => {
        engine.undo();
        setStatus('已撤销');
    });

    // ===== 清空画布 =====
    clearBtn.addEventListener('click', () => {
        if (!engine.hasContent()) return;
        if (!confirm('确定要清空画布吗？')) return;
        engine.clearWithUndo();
        setStatus('画布已清空');
    });

    // ===== 图片导入 =====
    importer.bindFileInput(fileInput, importBtn);
    importer.bindDropZone(canvasWrapper);

    importer.onImport = () => {
        engine.undoStack = [];
        engine._saveState();
        setStatus('图片已导入到画布，可继续编辑');
    };

    document.addEventListener('importer-error', (e) => {
        setStatus('错误: ' + e.detail);
    });

    // ===== ICO 导出 =====
    exportBtn.addEventListener('click', async () => {
        if (!engine.hasContent()) {
            setStatus('画布为空，请先绘制或导入图片');
            return;
        }

        const selected = sizeOptions.querySelector('input[type="radio"]:checked');
        if (!selected) {
            setStatus('请选择一个导出尺寸');
            return;
        }

        const size = parseInt(selected.value);
        const sizes = [size];

        showOverlay('正在生成 ICO 文件...');

        exporter.onProgress = (msg) => {
            overlayText.textContent = msg;
        };

        exporter.onComplete = (msg) => {
            hideOverlay();
            setStatus(msg);
        };

        exporter.onError = (msg) => {
            hideOverlay();
            setStatus('错误: ' + msg);
        };

        await exporter.exportICO(sizes);
    });

    // ===== 圆角滑块 =====
    function updateCorner(value) {
        const ratio = value / 100;
        setCornerRatio(ratio);
        cornerValue.textContent = value + '%';
        // 画布实时预览圆角
        const displayRadius = Math.round(ratio * 512);
        canvasWrapper.style.borderRadius = displayRadius + 'px';
        canvasWrapper.style.setProperty('--corner-radius', displayRadius + 'px');
    }

    cornerSlider.addEventListener('input', () => {
        updateCorner(parseInt(cornerSlider.value));
    });

    // ===== 透明填充 =====
    transparentFill.addEventListener('change', () => {
        engine.setTransparentFill(transparentFill.checked);
        if (transparentFill.checked) {
            setStatus('透明填充已开启，点击封闭区域将擦除为透明');
        }
    });

    // ===== 尺寸单选变更 =====
    sizeOptions.addEventListener('change', () => {
        const selected = sizeOptions.querySelector('input[type="radio"]:checked');
        if (selected) {
            setStatus(`已选择导出尺寸: ${selected.value}×${selected.value}`);
        }
    });

    // ===== 画布状态变更 =====
    engine._onChange = () => {
        if (!engine.hasContent()) {
            setStatus('画布为空');
        } else {
            setStatus('就绪');
        }
    };

    engine._cursorPosCallback = (x, y) => {
        setCursorPos(x, y);
    };

    engine._onColorPick = (hex, alpha) => {
        setColor(hex);
        if (alpha === 0) {
            setStatus(`取色: ${hex} (透明)`);
        } else {
            setStatus(`取色: ${hex}`);
        }
    };

    // ===== 键盘快捷键 =====
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.key === 'z') {
            e.preventDefault();
            engine.undo();
            setStatus('已撤销');
        }
    });

    // ===== 初始化 =====
    setColor('#000000');
    setBrushSize(4);
    updateCorner(parseInt(cornerSlider.value));
    setStatus('就绪 &mdash; 绘制您的图标');

    console.log('Icon Maker 已启动!');
    console.log(`画布尺寸: ${canvas.width}×${canvas.height}`);
    console.log('支持的图标尺寸:', ICO_SIZES);

})();