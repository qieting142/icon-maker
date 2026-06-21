/**
 * Canvas Engine - 画布绘制引擎
 * 封装所有绘图操作，提供工具切换、撤销等功能
 */

class CanvasEngine {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;   // 256
        this.height = canvas.height; // 256

        // 工具状态
        this.currentTool = 'pen';
        this.color = '#000000';
        this.brushSize = 4;
        this.isDrawing = false;

        // 形状绘制起点
        this.startX = 0;
        this.startY = 0;
        this._lastX = 0;
        this._lastY = 0;

        // 撤销栈
        this.undoStack = [];
        this.maxUndo = 30;

        // 反橡皮擦（恢复）快照
        this._restoreSnapshot = null;
        this._transparentFill = false;

        // 回调
        this._onChange = () => {};
        this._cursorPosCallback = () => {};
        this._onColorPick = null;

        // 绑定事件处理器
        this._handleMouseDown = this._handleMouseDown.bind(this);
        this._handleMouseMove = this._handleMouseMove.bind(this);
        this._handleMouseUp = this._handleMouseUp.bind(this);
        this._handleMouseLeave = this._handleMouseUp.bind(this);

        // 初始化画布为透明
        this.clear();
        this._saveState();
    }

    // ===== 事件绑定 =====

    attachEvents() {
        this.canvas.addEventListener('mousedown', this._handleMouseDown);
        this.canvas.addEventListener('mousemove', this._handleMouseMove);
        this.canvas.addEventListener('mouseup', this._handleMouseUp);
        this.canvas.addEventListener('mouseleave', this._handleMouseLeave);
    }

    detachEvents() {
        this.canvas.removeEventListener('mousedown', this._handleMouseDown);
        this.canvas.removeEventListener('mousemove', this._handleMouseMove);
        this.canvas.removeEventListener('mouseup', this._handleMouseUp);
        this.canvas.removeEventListener('mouseleave', this._handleMouseLeave);
    }

    // ===== 工具与设置 =====

    setTool(tool) {
        this.currentTool = tool;
    }

    setColor(color) {
        this.color = color;
    }

    setBrushSize(size) {
        this.brushSize = Math.max(1, Math.min(50, size));
    }

    setTransparentFill(enabled) {
        this._transparentFill = enabled;
    }

    // ===== 画布操作 =====

    clear() {
        this.ctx.clearRect(0, 0, this.width, this.height);
    }

    clearWithUndo() {
        this._saveState();
        this.clear();
        this._onChange();
    }

    undo() {
        if (this.undoStack.length <= 1) return;
        this.undoStack.pop();
        const prev = this.undoStack[this.undoStack.length - 1];
        this._restoreState(prev);
        this._onChange();
    }

    getImageData() {
        return this.ctx.getImageData(0, 0, this.width, this.height);
    }

    putImageData(imageData) {
        this.ctx.putImageData(imageData, 0, 0);
    }

    hasContent() {
        const data = this.ctx.getImageData(0, 0, this.width, this.height).data;
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] !== 0) return true;
        }
        return false;
    }

    // ===== 鼠标事件 =====

    _getCanvasPos(e) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        return {
            x: Math.min(this.width - 1, Math.max(0, Math.floor((e.clientX - rect.left) * scaleX))),
            y: Math.min(this.height - 1, Math.max(0, Math.floor((e.clientY - rect.top) * scaleY)))
        };
    }

    _handleMouseDown(e) {
        if (e.button !== 0) return;
        const pos = this._getCanvasPos(e);
        this.isDrawing = true;
        this.startX = pos.x;
        this.startY = pos.y;
        this._lastX = pos.x;
        this._lastY = pos.y;

        // 取色器：读取像素颜色后立即返回
        if (this.currentTool === 'eyedropper') {
            this.isDrawing = false;
            const pixel = this.ctx.getImageData(pos.x, pos.y, 1, 1).data;
            const hex = '#' + [pixel[0], pixel[1], pixel[2]].map(v =>
                v.toString(16).padStart(2, '0')
            ).join('');
            if (this._onColorPick) this._onColorPick(hex, pixel[3]);
            return;
        }

        // 橡皮擦开始时保存恢复快照（反橡皮使用此快照恢复）
        if (this.currentTool === 'eraser') {
            this._saveRestoreSnapshot();
        }
        // 非橡皮/反橡皮的绘制操作会清除快照，使反橡皮只能恢复上次擦除前的状态
        if (!['eraser', 'restore'].includes(this.currentTool)) {
            this._restoreSnapshot = null;
        }

        this._saveState();

        switch (this.currentTool) {
            case 'pen':
                this._drawDot(pos.x, pos.y);
                break;
            case 'eraser':
                this._eraseDot(pos.x, pos.y);
                break;
            case 'restore':
                this._restoreDot(pos.x, pos.y);
                break;
            case 'fill':
                this._floodFill(pos.x, pos.y, this._transparentFill);
                this.isDrawing = false;
                this._onChange();
                break;
        }
    }

    _handleMouseMove(e) {
        const pos = this._getCanvasPos(e);
        this._cursorPosCallback(pos.x, pos.y);

        if (!this.isDrawing) return;

        switch (this.currentTool) {
            case 'pen':
                this._drawLineTo(pos.x, pos.y);
                this._lastX = pos.x;
                this._lastY = pos.y;
                break;
            case 'eraser':
                this._eraseDot(pos.x, pos.y);
                break;
            case 'restore':
                this._restoreDot(pos.x, pos.y);
                break;
            case 'rect':
            case 'circle':
            case 'line':
                this._restoreState(this.undoStack[this.undoStack.length - 1]);
                this._drawShape(this.currentTool, this.startX, this.startY, pos.x, pos.y);
                break;
        }
    }

    _handleMouseUp(e) {
        if (!this.isDrawing) return;
        this.isDrawing = false;

        const pos = this._getCanvasPos(e);
        if (['rect', 'circle', 'line'].includes(this.currentTool)) {
            this._drawShape(this.currentTool, this.startX, this.startY, pos.x, pos.y);
        }

        this._onChange();
    }

    // ===== 绘制原语 =====

    _drawDot(x, y) {
        this.ctx.fillStyle = this.color;
        this.ctx.beginPath();
        this.ctx.arc(x, y, this.brushSize / 2, 0, Math.PI * 2);
        this.ctx.fill();
    }

    _drawLineTo(toX, toY) {
        this.ctx.strokeStyle = this.color;
        this.ctx.lineWidth = this.brushSize;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.beginPath();
        this.ctx.moveTo(this._lastX, this._lastY);
        this.ctx.lineTo(toX, toY);
        this.ctx.stroke();
    }

    _eraseDot(x, y) {
        this.ctx.globalCompositeOperation = 'destination-out';
        this.ctx.beginPath();
        this.ctx.arc(x, y, this.brushSize / 2, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.globalCompositeOperation = 'source-over';
    }

    _drawShape(tool, x1, y1, x2, y2) {
        this.ctx.strokeStyle = this.color;
        this.ctx.lineWidth = this.brushSize;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';

        const left = Math.min(x1, x2);
        const top = Math.min(y1, y2);
        const w = Math.abs(x2 - x1);
        const h = Math.abs(y2 - y1);

        this.ctx.beginPath();
        switch (tool) {
            case 'rect':
                this.ctx.rect(left, top, w, h);
                break;
            case 'circle':
                this.ctx.ellipse(
                    (x1 + x2) / 2, (y1 + y2) / 2,
                    w / 2, h / 2,
                    0, 0, Math.PI * 2
                );
                break;
            case 'line':
                this.ctx.moveTo(x1, y1);
                this.ctx.lineTo(x2, y2);
                break;
        }
        this.ctx.stroke();
    }

    // ===== 填充 (扫描线 Flood Fill) =====

    _floodFill(startX, startY, transparent) {
        const imageData = this.ctx.getImageData(0, 0, this.width, this.height);
        const data = imageData.data;
        const w = this.width;

        const targetIdx = (startY * w + startX) * 4;
        const targetR = data[targetIdx];
        const targetG = data[targetIdx + 1];
        const targetB = data[targetIdx + 2];
        const targetA = data[targetIdx + 3];

        const fillColor = transparent ? [0, 0, 0, 0] : this._hexToRgba(this.color);

        if (targetR === fillColor[0] && targetG === fillColor[1] &&
            targetB === fillColor[2] && targetA === fillColor[3]) {
            return;
        }

        const h = this.height;
        const visited = new Uint8Array(w * h);
        const stack = [startX, startY];

        while (stack.length > 0) {
            const y = stack.pop();
            const x = stack.pop();

            const idx = y * w + x;
            if (visited[idx]) continue;
            visited[idx] = 1;

            const pi = idx * 4;
            if (Math.abs(data[pi] - targetR) > 3 || Math.abs(data[pi + 1] - targetG) > 3 ||
                Math.abs(data[pi + 2] - targetB) > 3 || Math.abs(data[pi + 3] - targetA) > 3) {
                continue;
            }

            // 向左扫描
            let leftX = x;
            while (leftX >= 0) {
                const li = (y * w + leftX) * 4;
                if (Math.abs(data[li] - targetR) > 3 || Math.abs(data[li + 1] - targetG) > 3 ||
                    Math.abs(data[li + 2] - targetB) > 3 || Math.abs(data[li + 3] - targetA) > 3) {
                    break;
                }
                data[li] = fillColor[0];
                data[li + 1] = fillColor[1];
                data[li + 2] = fillColor[2];
                data[li + 3] = fillColor[3];
                visited[y * w + leftX] = 1;
                leftX--;
            }
            const fillLeft = leftX + 1;

            // 向右扫描
            let rightX = x + 1;
            while (rightX < w) {
                const ri = (y * w + rightX) * 4;
                if (Math.abs(data[ri] - targetR) > 3 || Math.abs(data[ri + 1] - targetG) > 3 ||
                    Math.abs(data[ri + 2] - targetB) > 3 || Math.abs(data[ri + 3] - targetA) > 3) {
                    break;
                }
                data[ri] = fillColor[0];
                data[ri + 1] = fillColor[1];
                data[ri + 2] = fillColor[2];
                data[ri + 3] = fillColor[3];
                visited[y * w + rightX] = 1;
                rightX++;
            }
            const fillRight = rightX - 1;

            // 检查上下行
            for (const ny of [y - 1, y + 1]) {
                if (ny < 0 || ny >= h) continue;
                let nx = fillLeft;
                while (nx <= fillRight) {
                    const ni = ny * w + nx;
                    if (!visited[ni]) {
                        const pi2 = ni * 4;
                        if (Math.abs(data[pi2] - targetR) <= 3 && Math.abs(data[pi2 + 1] - targetG) <= 3 &&
                            Math.abs(data[pi2 + 2] - targetB) <= 3 && Math.abs(data[pi2 + 3] - targetA) <= 3) {
                            stack.push(nx, ny);
                        }
                    }
                    nx++;
                }
            }
        }

        this.ctx.putImageData(imageData, 0, 0);
    }

    _hexToRgba(hex) {
        return [
            parseInt(hex.slice(1, 3), 16),
            parseInt(hex.slice(3, 5), 16),
            parseInt(hex.slice(5, 7), 16),
            255
        ];
    }

    // ===== 反橡皮擦（恢复） =====

    _saveRestoreSnapshot() {
        this._restoreSnapshot = this.ctx.getImageData(0, 0, this.width, this.height);
    }

    _restoreDot(x, y) {
        if (!this._restoreSnapshot) return;
        const radius = this.brushSize / 2;
        const imageData = this.ctx.getImageData(0, 0, this.width, this.height);
        const snapData = this._restoreSnapshot.data;
        const data = imageData.data;
        const w = this.width;

        const minX = Math.max(0, Math.floor(x - radius));
        const maxX = Math.min(w - 1, Math.ceil(x + radius));
        const minY = Math.max(0, Math.floor(y - radius));
        const maxY = Math.min(this.height - 1, Math.ceil(y + radius));

        for (let py = minY; py <= maxY; py++) {
            for (let px = minX; px <= maxX; px++) {
                const dx = px - x;
                const dy = py - y;
                if (dx * dx + dy * dy <= radius * radius) {
                    const idx = (py * w + px) * 4;
                    data[idx] = snapData[idx];
                    data[idx + 1] = snapData[idx + 1];
                    data[idx + 2] = snapData[idx + 2];
                    data[idx + 3] = snapData[idx + 3];
                }
            }
        }

        this.ctx.putImageData(imageData, 0, 0);
    }

    // ===== 撤销 =====

    _saveState() {
        const data = this.ctx.getImageData(0, 0, this.width, this.height);
        this.undoStack.push(data);
        if (this.undoStack.length > this.maxUndo) {
            this.undoStack.shift();
        }
    }

    _restoreState(imageData) {
        this.ctx.putImageData(imageData, 0, 0);
    }
}