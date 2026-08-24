/**
 * Avatar Cropper - SillyTavern 头像自由裁剪插件
 * 可拖动边框的自由裁剪框，输出 512x768 头像
 */

const MODULE_NAME = 'avatar-cropper';
const AVATAR_WIDTH = 512;
const AVATAR_HEIGHT = 768;

let eventSource = null;
let event_types = null;

// ============================================================
//  裁剪模态框（可拖动边框的自由裁剪）
// ============================================================

class AvatarCropperModal {
    constructor(imageFile, onConfirm, title = '裁剪头像') {
        this.imageFile = imageFile;
        this.onConfirm = onConfirm;
        this.title = title;
        this.imgNaturalWidth = 0;
        this.imgNaturalHeight = 0;
        this.imgDisplayX = 0;
        this.imgDisplayY = 0;
        this.imgDisplayW = 0;
        this.imgDisplayH = 0;
        this.selX = 0;
        this.selY = 0;
        this.selW = 0;
        this.selH = 0;
        this.dragMode = null;
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.dragStartSel = null;
        this._build();
        this._loadImage();
    }

    _build() {
        this.overlay = document.createElement('div');
        this.overlay.className = 'ac-overlay';
        this.overlay.innerHTML = `
            <div class="ac-modal" role="dialog" aria-label="${this.title}">
                <div class="ac-header">
                    <span class="ac-title">${this.title}</span>
                    <button class="ac-close-btn" title="关闭">&times;</button>
                </div>
                <div class="ac-crop-area">
                    <div class="ac-crop-container">
                        <div class="ac-crop-box">
                            <img class="ac-crop-image" alt="" draggable="false" />
                            <div class="ac-crop-mask ac-mask-top"></div>
                            <div class="ac-crop-mask ac-mask-bottom"></div>
                            <div class="ac-crop-mask ac-mask-left"></div>
                            <div class="ac-crop-mask ac-mask-right"></div>
                            <div class="ac-crop-selection">
                                <div class="ac-selection-grid"></div>
                                <div class="ac-handle ac-handle-nw" data-dir="nw"></div>
                                <div class="ac-handle ac-handle-n" data-dir="n"></div>
                                <div class="ac-handle ac-handle-ne" data-dir="ne"></div>
                                <div class="ac-handle ac-handle-e" data-dir="e"></div>
                                <div class="ac-handle ac-handle-se" data-dir="se"></div>
                                <div class="ac-handle ac-handle-s" data-dir="s"></div>
                                <div class="ac-handle ac-handle-sw" data-dir="sw"></div>
                                <div class="ac-handle ac-handle-w" data-dir="w"></div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="ac-controls">
                    <div class="ac-tip-row">
                        <span class="ac-tip">拖动边框调整大小，拖动中间移动位置</span>
                    </div>
                    <div class="ac-btn-row">
                        <button class="ac-btn ac-btn-reset" title="重置裁剪框">重置</button>
                        <button class="ac-btn ac-btn-cancel">取消</button>
                        <button class="ac-btn ac-btn-confirm">确认裁剪</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(this.overlay);

        this.container = this.overlay.querySelector('.ac-crop-container');
        this.cropBox = this.overlay.querySelector('.ac-crop-box');
        this.imageEl = this.overlay.querySelector('.ac-crop-image');
        this.selection = this.overlay.querySelector('.ac-crop-selection');
        this.maskTop = this.overlay.querySelector('.ac-mask-top');
        this.maskBottom = this.overlay.querySelector('.ac-mask-bottom');
        this.maskLeft = this.overlay.querySelector('.ac-mask-left');
        this.maskRight = this.overlay.querySelector('.ac-mask-right');

        this.overlay.querySelector('.ac-close-btn').addEventListener('click', () => this.destroy());
        this.overlay.querySelector('.ac-btn-cancel').addEventListener('click', () => this.destroy());
        this.overlay.querySelector('.ac-btn-confirm').addEventListener('click', () => this._confirm());
        this.overlay.querySelector('.ac-btn-reset').addEventListener('click', () => this._resetSelection());

        this.overlay.addEventListener('click', (e) => {
            if (e.target === this.overlay) this.destroy();
        });

        // 裁剪框整体拖动
        this.selection.addEventListener('mousedown', (e) => {
            if (e.target.classList.contains('ac-handle')) return;
            this._onDragStart(e, 'move');
        });
        this.selection.addEventListener('touchstart', (e) => {
            if (e.target.classList.contains('ac-handle')) return;
            this._onTouchStart(e, 'move');
        }, { passive: false });

        // 把手拖动
        this.selection.querySelectorAll('.ac-handle').forEach((handle) => {
            handle.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                this._onDragStart(e, handle.dataset.dir);
            });
            handle.addEventListener('touchstart', (e) => {
                e.stopPropagation();
                this._onTouchStart(e, handle.dataset.dir);
            }, { passive: false });
        });

        this._escHandler = (e) => {
            if (e.key === 'Escape') this.destroy();
        };
        document.addEventListener('keydown', this._escHandler);
    }

    _loadImage() {
        const reader = new FileReader();
        reader.onload = (e) => {
            const preload = new Image();
            preload.onload = () => {
                this.imgNaturalWidth = preload.naturalWidth;
                this.imgNaturalHeight = preload.naturalHeight;
                this.imageEl.src = e.target.result;
                console.log(`[${MODULE_NAME}] Image loaded: ${this.imgNaturalWidth}x${this.imgNaturalHeight}`);
                requestAnimationFrame(() => this._initLayout());
            };
            preload.onerror = () => { alert('图片加载失败'); this.destroy(); };
            preload.src = e.target.result;
        };
        reader.readAsDataURL(this.imageFile);
    }

    _initLayout() {
        const containerW = this.container.clientWidth;
        const containerH = this.container.clientHeight;
        if (containerW <= 0 || containerH <= 0) {
            setTimeout(() => this._initLayout(), 100);
            return;
        }

        this.cropBox.style.width = containerW + 'px';
        this.cropBox.style.height = containerH + 'px';

        // 图片 contain 显示，居中
        const imgRatio = this.imgNaturalWidth / this.imgNaturalHeight;
        const containerRatio = containerW / containerH;
        if (imgRatio > containerRatio) {
            this.imgDisplayW = containerW;
            this.imgDisplayH = containerW / imgRatio;
            this.imgDisplayX = 0;
            this.imgDisplayY = (containerH - this.imgDisplayH) / 2;
        } else {
            this.imgDisplayH = containerH;
            this.imgDisplayW = containerH * imgRatio;
            this.imgDisplayY = 0;
            this.imgDisplayX = (containerW - this.imgDisplayW) / 2;
        }

        this.imageEl.style.width = this.imgDisplayW + 'px';
        this.imageEl.style.height = this.imgDisplayH + 'px';
        this.imageEl.style.left = this.imgDisplayX + 'px';
        this.imageEl.style.top = this.imgDisplayY + 'px';

        // 裁剪框初始：图片区域的 80%，居中
        this.selW = this.imgDisplayW * 0.8;
        this.selH = this.imgDisplayH * 0.8;
        this.selX = this.imgDisplayX + (this.imgDisplayW - this.selW) / 2;
        this.selY = this.imgDisplayY + (this.imgDisplayH - this.selH) / 2;

        this._updateSelection();
        this._updateMasks();
        console.log(`[${MODULE_NAME}] Layout ready`);
    }

    _updateSelection() {
        this.selection.style.left = this.selX + 'px';
        this.selection.style.top = this.selY + 'px';
        this.selection.style.width = this.selW + 'px';
        this.selection.style.height = this.selH + 'px';
    }

    _updateMasks() {
        const boxW = this.cropBox.clientWidth;
        const boxH = this.cropBox.clientHeight;
        this.maskTop.style.height = Math.max(0, this.selY) + 'px';
        this.maskBottom.style.top = (this.selY + this.selH) + 'px';
        this.maskBottom.style.height = Math.max(0, boxH - this.selY - this.selH) + 'px';
        this.maskLeft.style.top = this.selY + 'px';
        this.maskLeft.style.width = Math.max(0, this.selX) + 'px';
        this.maskLeft.style.height = this.selH + 'px';
        this.maskRight.style.left = (this.selX + this.selW) + 'px';
        this.maskRight.style.top = this.selY + 'px';
        this.maskRight.style.width = Math.max(0, boxW - this.selX - this.selW) + 'px';
        this.maskRight.style.height = this.selH + 'px';
    }

    _resetSelection() {
        this.selW = this.imgDisplayW * 0.8;
        this.selH = this.imgDisplayH * 0.8;
        this.selX = this.imgDisplayX + (this.imgDisplayW - this.selW) / 2;
        this.selY = this.imgDisplayY + (this.imgDisplayH - this.selH) / 2;
        this._updateSelection();
        this._updateMasks();
    }

    _onDragStart(e, mode) {
        e.preventDefault();
        e.stopPropagation();
        this.dragMode = mode;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.dragStartSel = { x: this.selX, y: this.selY, w: this.selW, h: this.selH };
        document.addEventListener('mousemove', this._onMouseMove);
        document.addEventListener('mouseup', this._onMouseUp);
    }

    _onMouseMove = (e) => {
        if (!this.dragMode) return;
        this._applyDrag(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
    };

    _onMouseUp = () => {
        this.dragMode = null;
        this.dragStartSel = null;
        document.removeEventListener('mousemove', this._onMouseMove);
        document.removeEventListener('mouseup', this._onMouseUp);
    };

    _onTouchStart(e, mode) {
        if (e.touches.length !== 1) return;
        e.preventDefault();
        e.stopPropagation();
        const t = e.touches[0];
        this.dragMode = mode;
        this.dragStartX = t.clientX;
        this.dragStartY = t.clientY;
        this.dragStartSel = { x: this.selX, y: this.selY, w: this.selW, h: this.selH };
        document.addEventListener('touchmove', this._onTouchMove, { passive: false });
        document.addEventListener('touchend', this._onTouchEnd);
    }

    _onTouchMove = (e) => {
        if (!this.dragMode || e.touches.length !== 1) return;
        e.preventDefault();
        const t = e.touches[0];
        this._applyDrag(t.clientX - this.dragStartX, t.clientY - this.dragStartY);
    };

    _onTouchEnd = () => {
        this.dragMode = null;
        this.dragStartSel = null;
        document.removeEventListener('touchmove', this._onTouchMove);
        document.removeEventListener('touchend', this._onTouchEnd);
    };

    _applyDrag(dx, dy) {
        const s = this.dragStartSel;
        const minSize = 20;
        const minX = this.imgDisplayX;
        const minY = this.imgDisplayY;
        const maxX = this.imgDisplayX + this.imgDisplayW;
        const maxY = this.imgDisplayY + this.imgDisplayH;

        if (this.dragMode === 'move') {
            this.selX = Math.max(minX, Math.min(maxX - s.w, s.x + dx));
            this.selY = Math.max(minY, Math.min(maxY - s.h, s.y + dy));
        } else {
            let nx = s.x, ny = s.y, nw = s.w, nh = s.h;
            if (this.dragMode.includes('w')) {
                nx = Math.max(minX, Math.min(s.x + s.w - minSize, s.x + dx));
                nw = s.w + (s.x - nx);
            }
            if (this.dragMode.includes('e')) {
                nw = Math.max(minSize, Math.min(maxX - s.x, s.w + dx));
            }
            if (this.dragMode.includes('n')) {
                ny = Math.max(minY, Math.min(s.y + s.h - minSize, s.y + dy));
                nh = s.h + (s.y - ny);
            }
            if (this.dragMode.includes('s')) {
                nh = Math.max(minSize, Math.min(maxY - s.y, s.h + dy));
            }
            this.selX = nx; this.selY = ny; this.selW = nw; this.selH = nh;
        }
        this._updateSelection();
        this._updateMasks();
    }

    _confirm() {
        const scaleX = this.imgNaturalWidth / this.imgDisplayW;
        const scaleY = this.imgNaturalHeight / this.imgDisplayH;
        const srcX = Math.max(0, (this.selX - this.imgDisplayX) * scaleX);
        const srcY = Math.max(0, (this.selY - this.imgDisplayY) * scaleY);
        const srcW = Math.min(this.imgNaturalWidth - srcX, this.selW * scaleX);
        const srcH = Math.min(this.imgNaturalHeight - srcY, this.selH * scaleY);

        const canvas = document.createElement('canvas');
        canvas.width = AVATAR_WIDTH;
        canvas.height = AVATAR_HEIGHT;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, AVATAR_WIDTH, AVATAR_HEIGHT);

        const cropRatio = srcW / srcH;
        const targetRatio = AVATAR_WIDTH / AVATAR_HEIGHT;
        let dw, dh, dx, dy;
        if (cropRatio > targetRatio) {
            dw = AVATAR_WIDTH; dh = AVATAR_WIDTH / cropRatio;
            dx = 0; dy = (AVATAR_HEIGHT - dh) / 2;
        } else {
            dh = AVATAR_HEIGHT; dw = AVATAR_HEIGHT * cropRatio;
            dy = 0; dx = (AVATAR_WIDTH - dw) / 2;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(this.imageEl, srcX, srcY, srcW, srcH, dx, dy, dw, dh);

        canvas.toBlob((blob) => {
            if (blob) this.onConfirm(blob);
            else alert('裁剪失败');
            this.destroy();
        }, 'image/png');
    }

    destroy() {
        document.removeEventListener('keydown', this._escHandler);
        document.removeEventListener('mousemove', this._onMouseMove);
        document.removeEventListener('mouseup', this._onMouseUp);
        document.removeEventListener('touchmove', this._onTouchMove);
        document.removeEventListener('touchend', this._onTouchEnd);
        if (this.overlay && this.overlay.parentNode) {
            this.overlay.parentNode.removeChild(this.overlay);
        }
    }
}

// ============================================================
//  头像设置工具
// ============================================================

function setCharacterAvatar(blob) {
    let fileInput = document.getElementById('avatar_upload') ||
                    document.getElementById('add_avatar_button');
    if (!fileInput) {
        const popup = document.getElementById('character_popup');
        if (popup) {
            fileInput = popup.querySelector('input[type="file"]') ||
                        popup.querySelector('#avatar_file') ||
                        popup.querySelector('[id*="avatar"][type="file"]');
        }
    }
    if (!fileInput) {
        fileInput = document.querySelector('input[type="file"][id*="avatar" i]') ||
                    document.querySelector('#avatar_div input[type="file"]');
    }
    if (!fileInput) {
        console.warn(`[${MODULE_NAME}] No character avatar input found`);
        return false;
    }
    console.log(`[${MODULE_NAME}] Character input:`, fileInput.id || fileInput.className);
    return _triggerFileInput(fileInput, blob);
}

function setUserAvatar(blob, avatarBtn) {
    // 从图片按钮找关联的 input（修改当前 persona 头像）
    if (avatarBtn) {
        const input = findAvatarInputFromButton(avatarBtn);
        if (input) {
            console.log(`[${MODULE_NAME}] User input from button:`, input.id || input.className);
            return _triggerFileInput(input, blob);
        }
    }

    // 不再回退到 avatar_upload_file（那是新建 persona 用的）
    console.warn(`[${MODULE_NAME}] Could not find user avatar upload input`);
    console.warn(`[${MODULE_NAME}] avatarBtn:`, avatarBtn ? avatarBtn.outerHTML.substring(0, 200) : 'null');
    alert('用户头像替换失败：找不到正确的头像上传入口。请在控制台查看调试信息。');
    return false;
}

/**
 * 从图片按钮找到关联的 file input
 */
function findAvatarInputFromButton(btn) {
    // 已知的不相关 input（排除列表）
    const EXCLUDE_IDS = [
        'personas_restore_input', 'avatar_upload_file', 'add_avatar_button',
        'group_avatar_button', 'character_import_file', 'character_replace_file',
        'expression_upload', 'expression_upload_file', 'world_import_file',
        'openai_preset_import', 'af_master_import_file', 'ui_preset_import_file',
        'import_tasks_file', 'import_regex_file', 'qr--set-importFile',
        'rebuild--set-import', 'font-import-file', 'add_bg_button'
    ];
    const isExcluded = (input) => {
        if (!input) return true;
        const id = (input.id || '').toLowerCase();
        if (EXCLUDE_IDS.includes(input.id)) return true;
        if (id.includes('import') || id.includes('restore') || id.includes('replace')) return true;
        return false;
    };

    // 方式1：查看 onclick 属性
    const onclick = btn.getAttribute('onclick');
    if (onclick) {
        const idMatch = onclick.match(/getElementById\(['"]([^'"]+)['"]\)/);
        if (idMatch) {
            const input = document.getElementById(idMatch[1]);
            if (input && input.type === 'file' && !isExcluded(input)) return input;
        }
        const qMatch = onclick.match(/querySelector\(['"]([^'"]+)['"]\)/);
        if (qMatch) {
            const input = document.querySelector(qMatch[1]);
            if (input && input.type === 'file' && !isExcluded(input)) return input;
        }
    }

    // 方式2：在按钮的直接父元素中找 avatar 相关的 input
    let parent = btn.parentElement;
    for (let depth = 0; depth < 3 && parent; depth++) {
        // 优先找 id/class 包含 avatar 的
        const avatarInputs = parent.querySelectorAll('input[type="file"][id*="avatar" i], input[type="file"][class*="avatar" i]');
        for (const input of avatarInputs) {
            if (!isExcluded(input)) return input;
        }
        // 其次找任意 file input
        const allInputs = parent.querySelectorAll('input[type="file"]');
        for (const input of allInputs) {
            if (!isExcluded(input)) return input;
        }
        parent = parent.parentElement;
    }

    // 方式3：在整个文档中找隐藏的、id 包含 avatar 的 file input
    const allAvatarInputs = document.querySelectorAll('input[type="file"][id*="avatar" i]');
    for (const input of allAvatarInputs) {
        if (!isExcluded(input) && input.offsetParent === null) {
            return input;
        }
    }

    // 方式4：找 accept 属性包含 image 的隐藏 input
    const imageInputs = document.querySelectorAll('input[type="file"][accept*="image" i]');
    for (const input of imageInputs) {
        if (!isExcluded(input) && input.offsetParent === null) {
            return input;
        }
    }

    console.debug(`[${MODULE_NAME}] findAvatarInputFromButton: all methods failed`);
    console.debug(`[${MODULE_NAME}] Button info: title="${btn.title}" class="${btn.className}" onclick="${btn.getAttribute('onclick')}" outerHTML="${btn.outerHTML.substring(0, 300)}"`);
    // 调试：列出所有 file input
    const allInputs = document.querySelectorAll('input[type="file"]');
    console.debug(`[${MODULE_NAME}] All file inputs (${allInputs.length}):`);
    allInputs.forEach((inp, idx) => {
        console.debug(`  [${idx}] id="${inp.id}" class="${inp.className}" hidden=${inp.offsetParent === null} accept="${inp.accept}"`);
    });
    return null;
}

function _triggerFileInput(fileInput, blob) {
    try {
        const file = new File([blob], 'cropped-avatar.png', { type: 'image/png' });
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;

        console.log(`[${MODULE_NAME}] Triggering change on input:`, fileInput.id || fileInput.className);

        // 方式1：原生 change 事件
        const event = new Event('change', { bubbles: true, cancelable: true });
        fileInput.dispatchEvent(event);

        // 方式2：jQuery trigger（酒馆大量使用 jQuery）
        if (window.jQuery) {
            window.jQuery(fileInput).trigger('change');
            console.log(`[${MODULE_NAME}] Triggered via jQuery`);
        }

        // 方式3：直接调用 onchange（如果有的话）
        if (typeof fileInput.onchange === 'function') {
            fileInput.onchange({ target: fileInput, preventDefault: () => {}, stopPropagation: () => {} });
            console.log(`[${MODULE_NAME}] Triggered via onchange`);
        }

        _autoConfirmNativeCropper();
        return true;
    } catch (err) {
        console.error(`[${MODULE_NAME}] Trigger failed:`, err);
        return false;
    }
}

function _autoConfirmNativeCropper() {
    const selectors = '.modal, .popup, [role="dialog"], .cropper-container, #cropper_modal, .image-cropper, .dialog, #dialog, .ui-dialog, .bootbox, .sweet-alert, .swal-modal, .confirm-dialog';
    const existing = new Set(Array.from(document.querySelectorAll(selectors)));
    let attempts = 0;
    const interval = setInterval(() => {
        attempts++;
        const all = document.querySelectorAll(selectors);
        for (const modal of all) {
            if (existing.has(modal)) continue;
            if (modal.style.display === 'none' || modal.offsetParent === null) continue;
            const txt = modal.textContent.toLowerCase();
            const hasCrop = txt.includes('crop') || txt.includes('裁剪') ||
                           txt.includes('convert') || txt.includes('转换') ||
                           txt.includes('avatar') || txt.includes('头像') ||
                           txt.includes('image') || txt.includes('图片') ||
                           modal.querySelector('canvas') !== null;
            if (hasCrop) {
                console.log(`[${MODULE_NAME}] Native cropper detected, attempting auto-confirm`);
                const btn = _findConfirmButton(modal);
                if (btn) {
                    console.log(`[${MODULE_NAME}] Auto-confirm button found:`, btn.textContent || btn.className);
                    btn.click();
                    clearInterval(interval);
                    return;
                } else {
                    console.log(`[${MODULE_NAME}] No confirm button found in modal`);
                }
            }
        }
        if (attempts >= 40) {
            console.log(`[${MODULE_NAME}] Auto-confirm timed out after 40 attempts`);
            clearInterval(interval);
        }
    }, 200);
}

function _findConfirmButton(container) {
    const buttons = container.querySelectorAll('button, .button, [role="button"], input[type="button"], input[type="submit"], .btn, .ui-button');
    const kws = ['apply', 'confirm', 'ok', 'done', 'save', '确定', '应用', '完成', '保存', '继续', 'next', 'submit', '上传', 'upload', '设置', 'set'];
    for (const btn of buttons) {
        const t = (btn.textContent || btn.value || '').toLowerCase().trim();
        if (kws.some(k => t.includes(k)) && !t.includes('cancel') && !t.includes('取消') && !t.includes('关闭') && !t.includes('close')) {
            return btn;
        }
    }
    // 通过 class 查找
    const byClass = container.querySelector('.primary, .confirm, .apply, .ok, .save, .submit, #confirm, #apply, #ok, #save, .btn-primary, .btn-confirm');
    if (byClass) return byClass;
    // 兜底：找最后一个按钮（通常是确认按钮）
    if (buttons.length > 0) return buttons[buttons.length - 1];
    return null;
}

function openImagePickerAndCrop(onConfirm, title) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) new AvatarCropperModal(file, onConfirm, title);
        setTimeout(() => { if (input.parentNode) input.parentNode.removeChild(input); }, 100);
    });
    input.click();
}

// ============================================================
//  UI 按钮注入
// ============================================================

const BTN_ID_SIDEBAR = 'ac-crop-sidebar-btn';
const BTN_ID_POPUP = 'ac-crop-popup-btn';
const BTN_ID_PERSONA = 'ac-crop-persona-btn';

function injectSidebarButton() {
    if (document.getElementById(BTN_ID_SIDEBAR)) return;
    const avatarDiv = document.getElementById('avatar_div');
    if (!avatarDiv) return;

    const btn = document.createElement('button');
    btn.id = BTN_ID_SIDEBAR;
    btn.className = 'ac-crop-sidebar-btn';
    btn.type = 'button';
    btn.innerHTML = '&#9998; 裁剪';
    btn.title = '自由裁剪角色头像';
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openImagePickerAndCrop((blob) => {
            const ok = setCharacterAvatar(blob);
            if (!ok) alert('头像设置失败');
        }, '裁剪角色头像');
    });
    avatarDiv.appendChild(btn);
    interceptSidebarAvatarClick();
}

function interceptSidebarAvatarClick() {
    const avatarDiv = document.getElementById('avatar_div');
    if (!avatarDiv || avatarDiv._acIntercepted) return;
    avatarDiv._acIntercepted = true;
    avatarDiv.addEventListener('click', (e) => {
        if (e.target.closest('.ac-crop-sidebar-btn')) return;
        if (e.target.closest('button') && !e.target.closest('#avatar_div img')) return;
        if (e.target.closest('img')) {
            e.preventDefault();
            e.stopPropagation();
            openImagePickerAndCrop((blob) => {
                const ok = setCharacterAvatar(blob);
                if (!ok) alert('头像设置失败');
            }, '裁剪角色头像');
        }
    }, true);
}

/**
 * 找到 persona 头像图片元素（"当前人设"区域的头像）
 */
function findPersonaAvatarElement() {
    // 方式1：找包含"当前人设"文本的元素，然后在附近找 img
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
        // 只检查直接文本节点，避免匹配到父元素
        let hasDirectText = false;
        for (const node of el.childNodes) {
            if (node.nodeType === 3 && node.textContent.includes('当前人设')) {
                hasDirectText = true;
                break;
            }
        }
        if (!hasDirectText) continue;

        // 在当前元素、下一个兄弟元素、父元素中查找 img
        const searchScope = [el, el.nextElementSibling, el.parentElement];
        for (const scope of searchScope) {
            if (!scope) continue;
            const imgs = scope.querySelectorAll('img');
            for (const img of imgs) {
                if (img.clientWidth > 15 && img.clientHeight > 15 && !img.closest('.ac-crop-persona-avatar-btn')) {
                    return img;
                }
            }
        }
    }

    // 方式2：在 persona 面板中找所有 img，选最大的那个（排除列表中的小头像）
    const personaPanel = document.getElementById('persona-management-button') ||
                         document.querySelector('.drawer-content') ||
                         document.querySelector('[class*="persona"]');
    if (personaPanel) {
        const imgs = personaPanel.querySelectorAll('img');
        let largest = null;
        let largestArea = 0;
        for (const img of imgs) {
            const area = img.clientWidth * img.clientHeight;
            if (area > largestArea && img.clientWidth > 20 && img.clientHeight > 20) {
                largest = img;
                largestArea = area;
            }
        }
        if (largest) return largest;
    }

    // 方式3：全局找包含 "persona" 或 "user" 类名的 img
    const personaImgs = document.querySelectorAll('img[class*="persona" i], img[class*="user_avatar" i], img[id*="persona_avatar" i]');
    if (personaImgs.length > 0) return personaImgs[0];

    console.debug(`[${MODULE_NAME}] findPersonaAvatarElement: all methods failed`);
    return null;
}

/**
 * 找到 persona 工具栏中的图片按钮（用于获取正确的上传 input）
 */
function findPersonaToolbarButton() {
    const container = findPersonaToolbarContainer();
    if (!container) return null;
    return findPersonaAvatarButton(container);
}

/**
 * 在 persona 头像上添加裁剪按钮（和角色头像一样的方式）
 */
function injectPersonaAvatarButton() {
    // 直接找设置头像的按钮（酒馆原生 ID）
    const setImageBtn = document.getElementById('persona_set_image_button');
    if (!setImageBtn) return;

    // 1. 在图片按钮旁边添加裁剪按钮（✎）
    if (!document.getElementById(BTN_ID_PERSONA)) {
        const btn = document.createElement('button');
        btn.id = BTN_ID_PERSONA;
        btn.className = 'ac-crop-toolbar-btn';
        btn.type = 'button';
        btn.innerHTML = '&#9998;';
        btn.title = '自由裁剪用户头像';
        btn.style.cssText = 'margin-left:2px;padding:2px 6px;background:#1a1a1a;color:#fff;border:1px solid #555;border-radius:3px;cursor:pointer;font-size:12px;line-height:1;';
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            _openPersonaCropper();
        });
        setImageBtn.parentNode.insertBefore(btn, setImageBtn.nextSibling);
    }

    // 2. 同时拦截图片按钮的点击，直接弹裁剪面板
    if (!setImageBtn._acIntercepted) {
        setImageBtn._acIntercepted = true;
        setImageBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            _openPersonaCropper();
        }, true);
    }

    console.log(`[${MODULE_NAME}] Persona crop button + interception ready`);
}

// 公共的 persona 裁剪流程
function _openPersonaCropper() {
    openImagePickerAndCrop((blob) => {
        // 获取当前选中的 persona ID
        const selected = document.querySelector('#user_avatar_block .avatar-container.selected');
        const personaId = selected ? selected.getAttribute('data-avatar-id') : '';
        if (!personaId) {
            alert('未选中用户人设，请先选择一个人设');
            return;
        }
        // 设置覆盖名称（酒馆原生逻辑）
        const overwriteInput = document.getElementById('avatar_upload_overwrite');
        if (overwriteInput) overwriteInput.value = personaId;
        // 触发上传 input 的 change 事件
        const fileInput = document.getElementById('avatar_upload_file');
        if (fileInput) {
            const ok = _triggerFileInput(fileInput, blob);
            if (!ok) alert('用户头像设置失败');
        } else {
            alert('用户头像设置失败：找不到上传入口');
        }
    }, '裁剪用户头像');
}

/**
 * 找到 persona 工具栏中的图片按钮（修改头像的按钮）
 */
function findPersonaAvatarButton(container) {
    // 优先找"当前人设"区域的按钮组
    let btnGroup = null;
    const headings = container.querySelectorAll('h3, .title, .heading, [class*="current"]');
    for (const h of headings) {
        if (h.textContent.includes('当前人设') || h.textContent.toLowerCase().includes('current persona')) {
            let next = h.nextElementSibling;
            while (next) {
                if (next.querySelector('button')) { btnGroup = next; break; }
                next = next.nextElementSibling;
            }
            break;
        }
    }

    const buttons = btnGroup ? btnGroup.querySelectorAll('button') : container.querySelectorAll('button');
    const btnArray = Array.from(buttons);

    // 方式1：通过 title/aria-label 查找
    for (const btn of btnArray) {
        const label = (btn.title || btn.getAttribute('aria-label') || '').toLowerCase();
        if (label.includes('avatar') || label.includes('头像') ||
            label.includes('image') || label.includes('图片') ||
            label.includes('photo') || label.includes('change avatar')) {
            return btn;
        }
    }

    // 方式2：通过 class 查找
    for (const btn of btnArray) {
        const cls = (btn.className || '').toLowerCase();
        if ((cls.includes('avatar') || cls.includes('image') || cls.includes('photo')) && !cls.includes('crop')) {
            return btn;
        }
    }

    // 方式3：通过内部 SVG/图标查找（图片图标通常有特定的 SVG path）
    for (const btn of btnArray) {
        const svg = btn.querySelector('svg');
        if (svg) {
            const svgHtml = svg.innerHTML.toLowerCase();
            // 图片图标 SVG 通常包含 rect、circle 等元素，或特定 path
            if (svgHtml.includes('rect') || svgHtml.includes('image') ||
                svg.querySelector('[href*="image"], [data-icon*="image"], [data-icon*="photo"]')) {
                return btn;
            }
        }
        // font-awesome 图片图标
        if (btn.querySelector('.fa-image, .fa-photo, .fa-picture, [class*="fa-image"], [class*="fa-photo"]')) {
            return btn;
        }
    }

    // 方式4：通过位置推断（地球按钮之后、文件夹/上传按钮之前）
    let globeIdx = -1, folderIdx = -1;
    for (let i = 0; i < btnArray.length; i++) {
        const btn = btnArray[i];
        const label = (btn.title || btn.getAttribute('aria-label') || btn.className || '').toLowerCase();
        const html = btn.innerHTML.toLowerCase();
        if (label.includes('globe') || label.includes('地球') || html.includes('globe') || btn.querySelector('.fa-globe')) {
            globeIdx = i;
        }
        if (label.includes('folder') || label.includes('上传') || label.includes('import') ||
            html.includes('folder') || btn.querySelector('.fa-folder, .fa-upload, .fa-import')) {
            if (folderIdx === -1) folderIdx = i;
        }
    }
    if (globeIdx !== -1 && folderIdx !== -1 && folderIdx - globeIdx > 1) {
        return btnArray[globeIdx + 1];
    }

    // 方式5：兜底——找按钮组中第4个（索引3），从截图看顺序固定
    if (btnArray.length >= 4) {
        return btnArray[3];
    }

    console.debug(`[${MODULE_NAME}] findPersonaAvatarButton: ${btnArray.length} buttons found, globeIdx=${globeIdx}, folderIdx=${folderIdx}`);
    return null;
}

/**
 * 检测 persona 管理面板是否真正打开
 */
function isPersonaPanelOpen() {
    // 检查 #persona-management-button 是否有 open/active 类
    const personaBtn = document.getElementById('persona-management-button');
    if (personaBtn) {
        if (personaBtn.classList.contains('open') || personaBtn.classList.contains('active') ||
            personaBtn.classList.contains('openDrawer') || personaBtn.classList.contains('show')) {
            return true;
        }
        // 检查子元素中的抽屉是否真正可见
        const drawers = personaBtn.querySelectorAll('[class*="drawer"], [class*="panel"], [class*="popup"]');
        for (const drawer of drawers) {
            const rect = drawer.getBoundingClientRect();
            const style = getComputedStyle(drawer);
            if (style.display !== 'none' && style.visibility !== 'hidden' &&
                rect.width > 100 && rect.height > 100 && drawer.offsetParent !== null) {
                return true;
            }
        }
    }
    // 检查所有可见的抽屉
    const allPanels = document.querySelectorAll('[class*="drawer"], [class*="panel"], [class*="popup"]');
    for (const panel of allPanels) {
        const rect = panel.getBoundingClientRect();
        const style = getComputedStyle(panel);
        if (style.display !== 'none' && style.visibility !== 'hidden' &&
            rect.width > 100 && rect.height > 100 && panel.offsetParent !== null) {
            if (panel.textContent.includes('当前人设') && !panel.textContent.includes('角色卡')) {
                return true;
            }
        }
    }
    return false;
}

/**
 * 找到 persona 工具栏容器（"当前人设"区域）
 * 工具栏按钮不在 #persona-management-button 内，需要在整个文档中查找
 */
function findPersonaToolbarContainer() {
    // 方式1：找包含"当前人设"文本的标题元素
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6, .title, .heading, [class*="header"], [class*="label"]');
    for (const h of headings) {
        if (h.textContent.includes('当前人设') || h.textContent.toLowerCase().includes('current persona')) {
            let parent = h.parentElement;
            let depth = 0;
            while (parent && depth < 8) {
                if (parent.querySelectorAll('button').length >= 3) return parent;
                parent = parent.parentElement;
                depth++;
            }
        }
    }

    // 方式2：找包含"当前人设"文本的任意元素的父容器
    const all = document.querySelectorAll('div, span, p, label');
    for (const el of all) {
        if (el.textContent.trim() === '当前人设' && el.children.length === 0) {
            let parent = el.parentElement;
            let depth = 0;
            while (parent && depth < 8) {
                if (parent.querySelectorAll('button').length >= 3) return parent;
                parent = parent.parentElement;
                depth++;
            }
        }
    }

    // 方式3：兜底找 .drawer-content
    return document.querySelector('#persona-management-button .drawer-content') ||
           document.querySelector('.drawer-content');
}

// ============================================================
//  依赖加载
// ============================================================

async function loadDependencies() {
    if (window.eventSource && window.event_types) {
        eventSource = window.eventSource;
        event_types = window.event_types;
        return true;
    }
    if (window.SillyTavern && window.SillyTavern.eventSource) {
        eventSource = window.SillyTavern.eventSource;
        event_types = window.SillyTavern.event_types || window.SillyTavern.eventTypes;
        return true;
    }
    for (const path of ['/script.js', '../../../script.js', '../../../../script.js']) {
        try {
            const mod = await import(path);
            if (mod.eventSource && mod.event_types) {
                eventSource = mod.eventSource;
                event_types = mod.event_types;
                return true;
            }
        } catch (e) { /* ignore */ }
    }
    return false;
}

// ============================================================
//  初始化
// ============================================================

let observer = null;
let initialized = false;

function setupObserver() {
    if (observer) return;
    observer = new MutationObserver(() => {
        injectSidebarButton();
        // 角色头像裁剪按钮在侧边栏头像上，不需要面板顶部横幅
        injectPersonaAvatarButton();
    });
    const observe = () => {
        const popup = document.getElementById('character_popup');
        if (popup) observer.observe(popup, { childList: true, attributes: true, attributeFilter: ['style'], subtree: false });
        const personaBtn = document.getElementById('persona-management-button');
        if (personaBtn) observer.observe(personaBtn, { childList: true, attributes: true, subtree: true });
        // 也监听 body，确保抽屉打开时能检测到
        observer.observe(document.body, { childList: true, subtree: false });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe);
    else observe();
}

async function init() {
    if (initialized) return;
    document.body.classList.add('avatar-cropper-loaded');
    const depsOk = await loadDependencies();
    if (!depsOk) return;
    initialized = true;
    try {
        const inject = () => {
            injectSidebarButton();
            injectPersonaAvatarButton();
        };
        setTimeout(inject, 500);
        setTimeout(inject, 1500);
        setTimeout(inject, 3000);
        setupObserver();
        if (eventSource && event_types && event_types.CHARACTER_EDITED) {
            eventSource.on(event_types.CHARACTER_EDITED, () => {
                setTimeout(() => { injectSidebarButton(); }, 100);
            });
        }
        console.log(`[${MODULE_NAME}] Avatar Cropper initialized`);
    } catch (error) {
        console.error(`[${MODULE_NAME}] Init error:`, error);
    }
}

function cleanup() {
    if (observer) { observer.disconnect(); observer = null; }
    [BTN_ID_SIDEBAR, BTN_ID_POPUP, BTN_ID_PERSONA].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.remove();
    });
    document.body.classList.remove('avatar-cropper-loaded');
    initialized = false;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

if (typeof module !== 'undefined' && module.exports) module.exports = { cleanup };
