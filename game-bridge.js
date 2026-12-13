"use strict";

// ===== 基礎設定 =====

const GAME_URL = "./game/";
const TRUSTED_ORIGIN = window.location.origin;
const PAUSE_TIMEOUT_MS = 10000;
const LOAD_WARNING_MS = 180000;

const MESSAGE = Object.freeze({
    READY: "CARBON_LIFE_GAME_READY",
    RETURN: "CARBON_LIFE_RETURN_TO_WEBSITE",
    PAUSE: "CARBON_LIFE_PAUSE_GAME",
    PAUSED: "CARBON_LIFE_GAME_PAUSED",
    RESUME: "CARBON_LIFE_RESUME_GAME"
});

const STATE = Object.freeze({
    IDLE: "IDLE",
    LOADING: "LOADING",
    RUNNING: "RUNNING",
    PAUSING: "PAUSING",
    PAUSE_TIMEOUT: "PAUSE_TIMEOUT",
    PAUSED: "PAUSED"
});

// ===== DOM 元素 =====

const enterButton = document.getElementById("enter-game-button");
const gameView = document.getElementById("game-view");
const gameFrame = document.getElementById("game-frame");
const gameStatus = document.getElementById("game-status");

// ===== 執行狀態 =====

let currentState = STATE.IDLE;
let gameStarted = false;
let pauseTimer = null;
let loadTimer = null;
let websiteScrollY = 0;

// ===== iOS 網站圖片資源管理 =====

const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (
        navigator.platform === "MacIntel" &&
        navigator.maxTouchPoints > 1
    );

const suspendedImages = new Map();

// ===== 紀錄與狀態管理 =====

function log(message) {
    console.log("[ParentWebsite]", message);
}

function setState(nextState) {
    log(`STATE: ${currentState} -> ${nextState}`);
    currentState = nextState;
}

// ===== 畫面控制 =====

function showGameStatus(message) {
    gameStatus.textContent = message;
    gameStatus.hidden = false;
}

function hideGameStatus() {
    gameStatus.hidden = true;
}

function suspendWebsiteImages() {
    if (!isIOS) return;

    for (const img of document.images) {
        if (gameView.contains(img)) continue;
        if (suspendedImages.has(img)) continue;

        const src = img.getAttribute("src");
        const srcset = img.getAttribute("srcset");

        if (!src && !srcset) continue;

        suspendedImages.set(img, {
            src,
            srcset
        });

        img.removeAttribute("srcset");
        img.removeAttribute("src");
    }

    log(
        `INFO: 暫時卸載 ${suspendedImages.size} 張網站圖片。`
    );
}

function restoreWebsiteImages() {
    if (!isIOS) return;

    const count = suspendedImages.size;

    for (const [img, saved] of suspendedImages) {
        if (saved.srcset !== null) {
            img.setAttribute("srcset", saved.srcset);
        }

        if (saved.src !== null) {
            img.setAttribute("src", saved.src);
        }
    }

    suspendedImages.clear();

    log(`INFO: 已恢復 ${count} 張網站圖片。`);
}

function showGame() {
    websiteScrollY = window.scrollY;
    document.body.classList.add("unity-game-active");
    suspendWebsiteImages();
    gameView.hidden = false;
}

function showWebsite() {
    gameView.hidden = true;
    restoreWebsiteImages();
    document.body.classList.remove("unity-game-active");

    window.scrollTo({
        top: websiteScrollY,
        behavior: "instant"
    });
}

// ===== 計時器管理 =====

function clearPauseTimer() {
    if (pauseTimer !== null) {
        clearTimeout(pauseTimer);
        pauseTimer = null;
    }
}

function clearLoadTimer() {
    if (loadTimer !== null) {
        clearTimeout(loadTimer);
        loadTimer = null;
    }
}

// ===== 傳送訊息給 Unity =====

function sendToGame(type) {
    if (!gameStarted || !gameFrame.contentWindow) {
        log(`ERROR: 無法傳送 ${type}`);
        return false;
    }

    try {
        gameFrame.contentWindow.postMessage(
            { type: type },
            TRUSTED_ORIGIN
        );

        log(`SEND -> ${type}`);
        return true;

    } catch (error) {
        log(`ERROR: ${error.message}`);
        return false;
    }
}

// ===== 首次載入遊戲 =====

function startGame() {
    if (currentState !== STATE.IDLE || gameStarted) {
        return;
    }

    gameStarted = true;
    enterButton.disabled = true;

    setState(STATE.LOADING);

    showGame();
    showGameStatus("正在載入遊戲，請稍候...");

    log(`LOAD: ${GAME_URL}`);

    gameFrame.src = GAME_URL;

    loadTimer = setTimeout(() => {
        if (currentState === STATE.LOADING) {
            showGameStatus(
                "遊戲載入時間較長，請稍候。"
            );

            log("WARNING: 尚未收到 GAME_READY");
        }
    }, LOAD_WARNING_MS);
}

// ===== 要求 Unity 暫停 =====

function requestPause() {
    if (
        currentState !== STATE.RUNNING &&
        currentState !== STATE.PAUSE_TIMEOUT
    ) {
        return;
    }

    clearPauseTimer();

    setState(STATE.PAUSING);

    showGameStatus("正在返回網站，請稍候...");

    if (!sendToGame(MESSAGE.PAUSE)) {
        setState(STATE.PAUSE_TIMEOUT);

        showGameStatus(
            "暫停指令傳送失敗，請再次嘗試返回網站。"
        );

        return;
    }

    pauseTimer = setTimeout(() => {
        if (currentState === STATE.PAUSING) {
            setState(STATE.PAUSE_TIMEOUT);

            showGameStatus(
                "尚未收到暫停確認，請再次嘗試返回網站。"
            );

            log("ERROR: GAME_PAUSED timeout");
        }
    }, PAUSE_TIMEOUT_MS);
}

// ===== 確認 Unity 已暫停 =====

function confirmPause() {
    if (
        currentState !== STATE.PAUSING &&
        currentState !== STATE.PAUSE_TIMEOUT
    ) {
        return;
    }

    clearPauseTimer();

    setState(STATE.PAUSED);

    hideGameStatus();
    showWebsite();

    enterButton.textContent = "繼續遊戲";
    enterButton.disabled = false;

    log("INFO: iframe 已隱藏，遊戲實例仍保留。");
}

// ===== 恢復原本的 Unity 遊戲 =====

function resumeGame() {
    if (currentState !== STATE.PAUSED) {
        return;
    }

    enterButton.disabled = true;

    showGame();
    showGameStatus("正在恢復遊戲...");

    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            if (!sendToGame(MESSAGE.RESUME)) {
                showWebsite();
                hideGameStatus();

                enterButton.disabled = false;

                log("ERROR: 恢復指令傳送失敗");
                return;
            }

            setState(STATE.RUNNING);
            hideGameStatus();

            log("INFO: 恢復遊戲，未重新載入 iframe。");
        });
    });
}

// ===== 接收 Unity 訊息 =====

window.addEventListener("message", (event) => {
    if (event.origin !== TRUSTED_ORIGIN) {
        return;
    }

    if (event.source !== gameFrame.contentWindow) {
        return;
    }

    if (!event.data || typeof event.data !== "object") {
        return;
    }

    const type = event.data.type;

    if (
        type !== MESSAGE.READY &&
        type !== MESSAGE.RETURN &&
        type !== MESSAGE.PAUSED
    ) {
        return;
    }

    log(`RECV <- ${type}`);

    switch (type) {
        case MESSAGE.READY:
            if (currentState !== STATE.LOADING) {
                return;
            }

            clearLoadTimer();
            setState(STATE.RUNNING);
            hideGameStatus();
            break;

        case MESSAGE.RETURN:
            requestPause();
            break;

        case MESSAGE.PAUSED:
            confirmPause();
            break;
    }
});

// ===== iframe 載入事件 =====

gameFrame.addEventListener("load", () => {
    if (gameStarted) {
        log("IFRAME LOAD");
    }
});

// ===== 遊戲入口 =====

enterButton.addEventListener("click", () => {
    if (currentState === STATE.IDLE) {
        startGame();
    } else if (currentState === STATE.PAUSED) {
        resumeGame();
    }
});

// ===== 初始化 =====

log("INFO: 正式網站遊戲串接初始化完成。");
log(`INFO: Trusted origin = ${TRUSTED_ORIGIN}`);
