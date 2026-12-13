
(() => {
    "use strict";

    const header = document.querySelector("header");

    if (!header) {
        console.warn("[WebsiteLayout] 找不到 header");
        return;
    }

    function updateHeaderHeight() {
        const height = header.getBoundingClientRect().height;

        document.documentElement.style.setProperty(
            "--header-height",
            `${height}px`
        );
    }

    updateHeaderHeight();

    window.addEventListener("resize", updateHeaderHeight);
    window.addEventListener("load", updateHeaderHeight);

    if ("ResizeObserver" in window) {
        const observer = new ResizeObserver(updateHeaderHeight);
        observer.observe(header);
    }
})();

/* ===== 返回頂部按鈕 ===== */

(() => {
    function initBackToTop() {
        if (document.getElementById("backToTop")) return;

        const button = document.createElement("button");

        button.id = "backToTop";
        button.type = "button";
        button.setAttribute("aria-label", "返回頂端");
        button.title = "返回頂端";

        button.innerHTML = `
            <svg viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true">
                <path d="M5 15L12 8L19 15"/>
            </svg>
            <span>返回<br>頂端</span>
        `;

        document.body.appendChild(button);

        function updateVisibility() {
            button.classList.toggle(
                "is-visible",
                window.scrollY > 400
            );
        }

        window.addEventListener(
            "scroll",
            updateVisibility,
            { passive: true }
        );

        button.addEventListener("click", () => {
            const reducedMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;

            window.scrollTo({
                top: 0,
                behavior: reducedMotion ? "instant" : "smooth"
            });
        });

        updateVisibility();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initBackToTop,
            { once: true }
        );
    } else {
        initBackToTop();
    }
})();